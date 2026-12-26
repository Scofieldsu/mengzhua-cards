import { describe, expect, it } from 'vitest';
import { GAME_IDS, LEVEL_COUNT, PARK, firstClearTicket, levelGift } from '../src/config/park';
import { getSeries, SERIES } from '../src/content';
import { claimWeeklyTask, exchangeShards, finishGame, openBox, settleWall, type ActionResult } from '../src/engine/actions';
import { isSeriesOpen } from '../src/engine/collection';
import { canPlayLevel, mondayKey, parkLevel, parkMultiplier, parkProgress, shardOffers, weeklyTasks, xpForLevel, type GameResult } from '../src/engine/park';
import { mulberry32 } from '../src/engine/rng';
import type { SaveState } from '../src/engine/state';
import { validateSave } from '../src/save/schema';
import { repairSave } from '../src/save/repair';
import { T0, card, days, freshState, withWall } from './helpers';

const ctx = (now = T0) => ({ now, rng: mulberry32(3) });
function ok(r: ActionResult) {
  if (!r.ok) throw new Error(`期望成功，实际失败：${r.error}`);
  return r;
}
const win = (patch: Partial<GameResult> = {}): GameResult => ({ game: 'merge', level: 0, score: 1000, stars: 3, won: true, progress: 1, seconds: 120, ...patch });
const rewardsOf = (r: ReturnType<typeof ok>) => {
  const e = r.events.find(x => x.type === 'gameFinished');
  if (e?.type !== 'gameFinished') throw new Error('没有结算事件');
  return e.rewards;
};
const withPark = (patch: Partial<SaveState['park']>): SaveState => {
  const s = freshState();
  return { ...s, park: { ...s.park, ...patch } };
};

describe('乐园等级', () => {
  it('升级要的经验一级比一级多，等级和进度对得上', () => {
    expect([1, 2, 3, 4].map(xpForLevel)).toEqual([0, 60, 140, 240]);
    for (let n = 2; n < 40; n++) {
      expect(xpForLevel(n + 1) - xpForLevel(n)).toBeGreaterThan(xpForLevel(n) - xpForLevel(n - 1));
      expect(parkLevel(xpForLevel(n))).toBe(n);
      expect(parkLevel(xpForLevel(n) - 1)).toBe(n - 1);
    }
    expect(parkProgress(withPark({ xp: 75 }))).toEqual({ level: 2, have: 15, need: 80 });
  });

  it('一次升好几级，每一级的礼物都发，只发一次；解锁的系列写在事件里', () => {
    const before = withPark({ xp: xpForLevel(5) - 1 });
    const r = ok(finishGame(before, win(), ctx()));
    const ups = r.events.flatMap(e => (e.type === 'parkLevelUp' ? [e.up] : []));
    expect(ups.map(u => u.level)).toEqual([2, 3, 4, 5]);
    expect(ups.at(-1)).toEqual({ level: 5, ...levelGift(5), unlocked: ['other-otter'] });
    expect(levelGift(5).ticket).toBe('premium');
    expect(levelGift(10).ticket).toBe('deluxe');
    expect(r.state.tickets.premium).toBe(before.tickets.premium + 1);
    expect(r.state.coins).toBe(before.coins + rewardsOf(r).coins + ups.reduce((n, u) => n + u.coins, 0));
    expect(ok(finishGame(r.state, win(), ctx())).events.filter(e => e.type === 'parkLevelUp')).toEqual([]);
  });

  it('锁着的系列升到那一级才能开盒；没有等级要求的一直能开', () => {
    const locked = SERIES.filter(s => s.parkLevel !== undefined);
    expect(locked.map(s => s.parkLevel)).toEqual([5, 10, 15, 20]);
    for (const s of SERIES) expect(isSeriesOpen(freshState(), s), s.id).toBe(s.parkLevel === undefined);
    const otter = { seriesId: 'other-otter', tier: 'basic', useTicket: false } as const;
    expect(openBox(withPark({ xp: xpForLevel(5) - 1 }), otter, ctx())).toEqual({ ok: false, error: 'series_locked' });
    expect(openBox(withPark({ xp: xpForLevel(5) }), otter, ctx()).ok).toBe(true);
  });
});

describe('一局结束发奖', () => {
  it('不修改输入；星越多给得越多；输了按做到几成给，没有碎片', () => {
    const s = freshState();
    const copy = structuredClone(s);
    const [one, two, three] = [1, 2, 3].map(stars => rewardsOf(ok(finishGame(s, win({ stars }), ctx()))));
    expect(s).toEqual(copy);
    expect([one!.coins, two!.coins, three!.coins]).toEqual([...PARK.coins.win]);
    expect([one!.shards, two!.shards, three!.shards]).toEqual([1, 1, 2]);
    const lost = (progress: number) => rewardsOf(ok(finishGame(s, win({ won: false, stars: 0, progress }), ctx())));
    expect(lost(0.5)).toMatchObject({ coins: 20, xp: 5, shards: 0, firstClear: null });
    expect(lost(0)).toMatchObject({ coins: 0, xp: 0, shards: 0 });
    expect(lost(1).coins).toBeLessThan(one!.coins);
  });

  it('玩得太短按比例给，最少四分之一：反复刷最短的关不划算', () => {
    const at = (seconds: number) => rewardsOf(ok(finishGame(freshState(), win({ seconds }), ctx()))).coins;
    expect(at(80)).toBe(120);
    expect(at(600)).toBe(120);
    expect(at(40)).toBe(60);
    expect(at(1)).toBe(30);
  });

  it('每天前 10 局全额，之后打折；经验不打折；第二天恢复', () => {
    let s = freshState();
    for (let i = 0; i < PARK.coins.fullPlays; i++) {
      const r = ok(finishGame(s, win(), ctx()));
      expect(rewardsOf(r).discounted).toBe(false);
      s = r.state;
    }
    const later = rewardsOf(ok(finishGame(s, win(), ctx())));
    expect(later).toMatchObject({ discounted: true, coins: Math.round(120 * PARK.coins.laterRate), xp: 30 });
    expect(rewardsOf(ok(finishGame(s, win(), ctx(T0 + days(1)))))).toMatchObject({ discounted: false, coins: 120 });
  });

  it('碎片一天最多 12 片，第二天重新算', () => {
    let s = freshState();
    for (let i = 0; i < 9; i++) s = ok(finishGame(s, win(), ctx())).state;
    expect(s.park.shards).toBe(12);
    expect(s.park.day.shards).toBe(12);
    expect(rewardsOf(ok(finishGame(s, win(), ctx(T0 + days(1))))).shards).toBe(2);
  });

  it('关卡：只能打到下一关；第一次过另外给币，整十关给券；重玩只留最好的星', () => {
    let s = freshState();
    expect(canPlayLevel(s, 'match3', 2)).toBe(false);
    expect(finishGame(s, win({ game: 'match3', level: 2 }), ctx())).toEqual({ ok: false, error: 'level_locked' });
    expect(finishGame(s, win({ game: 'match3', level: 0 }), ctx())).toEqual({ ok: false, error: 'level_locked' });
    expect(finishGame(s, win({ game: 'merge', level: 1 }), ctx())).toEqual({ ok: false, error: 'level_locked' });
    const first = ok(finishGame(s, win({ game: 'match3', level: 1, stars: 2 }), ctx()));
    expect(rewardsOf(first).firstClear).toEqual({ coins: PARK.firstClear.coins, ticket: null });
    s = first.state;
    const again = ok(finishGame(s, win({ game: 'match3', level: 1, stars: 1 }), ctx()));
    expect(rewardsOf(again).firstClear).toBeNull();
    expect(again.state.park.games.match3.stars).toEqual([2]);
    expect(ok(finishGame(s, win({ game: 'match3', level: 1, stars: 3 }), ctx())).state.park.games.match3.stars).toEqual([3]);
    s.park.games.match3.stars = Array(9).fill(1);
    const ten = ok(finishGame(s, win({ game: 'match3', level: 10 }), ctx()));
    expect(rewardsOf(ten).firstClear!.ticket).toBe('basic');
    expect(ten.state.tickets.basic).toBe(s.tickets.basic + 1);
    expect([10, 20, 30, 40, 60, 100].map(firstClearTicket)).toEqual(['basic', 'premium', 'deluxe', 'premium', 'deluxe', 'deluxe']);
    // 输了不算过关
    expect(ok(finishGame(s, win({ game: 'match3', level: 10, won: false, stars: 0, progress: 0.9 }), ctx())).state.park.games.match3.stars).toHaveLength(9);
  });

  it('最高分和局数记下来；界面传来的怪数字不会写坏存档', () => {
    const a = ok(finishGame(freshState(), win({ score: 800 }), ctx()));
    expect(rewardsOf(a).newBest).toBe(true);
    const b = ok(finishGame(a.state, win({ score: 700 }), ctx()));
    expect(rewardsOf(b).newBest).toBe(false);
    expect(b.state.park.games.merge).toEqual({ plays: 2, best: 800, stars: [] });
    for (const patch of [{ score: NaN }, { score: -5 }, { seconds: NaN }, { progress: Infinity }, { stars: 99 }]) {
      expect(validateSave(ok(finishGame(freshState(), win(patch), ctx())).state), JSON.stringify(patch)).toBe(true);
    }
  });

  it('展示墙产得越多，小游戏给得越多，有封顶', () => {
    expect(parkMultiplier(freshState())).toBe(1);
    const cards = Array.from({ length: 6 }, (_, i) => card(`cat-orange-0${i + 1}`, 'tr_one'));
    const rich = withWall(freshState(), cards);
    const m = parkMultiplier(rich);
    expect(m).toBeGreaterThan(1.5);
    expect(m).toBeLessThanOrEqual(PARK.coins.maxMultiplier);
    expect(rewardsOf(ok(finishGame(rich, win(), ctx()))).coins).toBe(Math.round(120 * m));
  });
});

describe('每周挑战', () => {
  it('星期一换新；同一周里每次打开都一样，三组各抽一个', () => {
    expect(mondayKey(T0)).toBe('2026-11-30');
    expect(mondayKey(T0 + days(6))).toBe('2026-11-30');
    expect(mondayKey(T0 + days(7))).toBe('2026-12-07');
    expect(mondayKey(T0 - days(1))).toBe('2026-11-23');
    const ids = (d: number) => weeklyTasks(freshState(), T0 + days(d)).map(t => t.id);
    expect(ids(6)).toEqual(ids(0));
    ids(0).forEach((id, i) => expect(PARK.weeklyTasks[i]!.some(t => t.id === id)).toBe(true));
    const all = new Set(Array.from({ length: 40 }, (_, w) => ids(w * 7)).flat());
    expect(all.size).toBe(PARK.weeklyTasks.flat().length);
  });

  it('做完领券和碎片，只能领一次；下周清零', () => {
    let s = freshState();
    const [first] = weeklyTasks(s, T0);
    expect(claimWeeklyTask(s, { taskId: 'nope' }, ctx())).toEqual({ ok: false, error: 'unknown_task' });
    expect(claimWeeklyTask(s, { taskId: first!.id }, ctx())).toEqual({ ok: false, error: 'task_not_done' });
    for (let d = 0; d < 5; d++) for (let i = 0; i < 4; i++) s = ok(finishGame(s, win(), ctx(T0 + days(d)))).state;
    const at = T0 + days(4);
    const before = s.park.shards;
    const r = ok(claimWeeklyTask(s, { taskId: first!.id }, ctx(at)));
    expect(r.state.park.shards).toBe(before + first!.shards);
    expect(r.state.tickets[first!.ticket]).toBe(s.tickets[first!.ticket] + 1);
    expect(claimWeeklyTask(r.state, { taskId: first!.id }, ctx(at))).toEqual({ ok: false, error: 'already_claimed' });
    expect(weeklyTasks(r.state, T0 + days(7)).every(t => t.progress === 0 && !t.claimed)).toBe(true);
    const next = ok(settleWall(r.state, ctx(T0 + days(7)))).state.park.week;
    expect(next).toEqual({ monday: '2026-12-07', counts: {}, claimed: [] });
  });

  it('开盒也算进每周挑战', () => {
    const s = ok(openBox(freshState(), { seriesId: 'cat-orange', tier: 'basic', useTicket: true }, ctx())).state;
    expect(s.park.week.counts.opened).toBe(1);
  });
});

describe('碎片换卡', () => {
  it('40 片换一张没有的普通或稀有日常版；隐藏款、已经有的、锁着的系列不行', () => {
    const s = { ...withPark({ shards: 45 }), cards: [card('cat-orange-01')] };
    expect(exchangeShards(s, { styleId: 'cat-orange-01' }, ctx())).toEqual({ ok: false, error: 'not_exchangeable' });
    expect(exchangeShards(s, { styleId: 'cat-orange-sp' }, ctx())).toEqual({ ok: false, error: 'not_exchangeable' });
    expect(exchangeShards(s, { styleId: 'nope' }, ctx())).toEqual({ ok: false, error: 'not_exchangeable' });
    expect(exchangeShards(s, { styleId: getSeries('other-seal')!.styles[0]!.id }, ctx())).toEqual({ ok: false, error: 'series_locked' });
    const r = ok(exchangeShards(s, { styleId: 'cat-orange-02' }, ctx()));
    expect(r.state.park.shards).toBe(5);
    expect(r.state.cards.at(-1)).toEqual({ id: 'c1', styleId: 'cat-orange-02', variant: 'daily', obtainedAt: T0 });
    expect(exchangeShards(r.state, { styleId: 'cat-orange-03' }, ctx())).toEqual({ ok: false, error: 'not_enough_shards' });
    const offers = shardOffers(r.state, x => x.id === 'cat-orange');
    expect(offers[0]!.styles.map(x => x.id)).not.toContain('cat-orange-02');
    expect(offers[0]!.styles.some(x => x.rarity === 'sp')).toBe(false);
  });

  it('换来的是最后一款时照样发集齐奖励', () => {
    const orange = getSeries('cat-orange')!;
    const s = { ...withPark({ shards: 40 }), cards: orange.styles.filter(x => x.id !== 'cat-orange-07').map(x => card(x.id)) };
    const r = ok(exchangeShards(s, { styleId: 'cat-orange-07' }, ctx()));
    expect(r.events).toContainEqual({ type: 'setCompleted', seriesId: 'cat-orange', kind: 'daily', coins: 500 });
  });
});

describe('乐园的存档', () => {
  it('校验拦住坏数据', () => {
    const park = freshState().park;
    const bad: Partial<SaveState['park']>[] = [
      { xp: -1 }, { giftedLevel: 0 }, { shards: 0.5 },
      { games: { ...park.games, merge: { plays: 0, best: -1, stars: [] } } },
      { games: { ...park.games, duel: { plays: 1, best: 0, stars: [4] } } },
      { day: { ...park.day, date: '昨天' } }, { week: { ...park.week, claimed: [3 as never] } },
    ];
    for (const b of bad) expect(validateSave(withPark(b)), JSON.stringify(b)).toBe(false);
    expect(validateSave({ ...freshState(), park: undefined })).toBe(false);
  });

  it('以后加了新游戏，旧存档里没有它的记录也读得出来', () => {
    const s = structuredClone(freshState()) as unknown as { park: { games: Record<string, unknown> } };
    delete s.park.games.defense;
    expect(validateSave(s)).toBe(false);
    const fixed = repairSave(s as never) as unknown as SaveState;
    expect(validateSave(fixed)).toBe(true);
    expect(fixed.park.games.defense).toEqual({ plays: 0, best: 0, stars: [] });
  });

  it('六个游戏的关卡数', () => {
    expect(Object.keys(freshState().park.games)).toEqual([...GAME_IDS]);
    expect(LEVEL_COUNT).toEqual({ merge: 0, match3: 100, catch: 0, memory: 30, duel: 40, defense: 30 });
  });
});
