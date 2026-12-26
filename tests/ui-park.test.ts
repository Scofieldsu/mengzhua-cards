import { describe, expect, it } from 'vitest';
import { GAME_IDS, LEVEL_COUNT, PARK } from '../src/config/park';
import { getSeries, SERIES } from '../src/content';
import { mondayKey, xpForLevel } from '../src/engine/park';
import type { SaveState } from '../src/engine/state';
import { localDateKey } from '../src/engine/time';
import { duelLevel } from '../src/games/duel/levels';
import { memoryLevel } from '../src/games/memory/logic';
import {
  autoTeam, GAME_INFO, gameCards, levelCells, levelUpLines, memoryFaces, nextGiftText, parkAttention, rewardLines, shardShelf, skillText, startLevel, teamPool,
} from '../src/ui/model/park';
import { Store } from '../src/ui/store';
import { mulberry32 } from '../src/engine/rng';
import { T0, card, freshState } from './helpers';

const withPark = (patch: Partial<SaveState['park']>, rest: Partial<SaveState> = {}): SaveState => {
  const s = freshState(rest);
  return { ...s, park: { ...s.park, ...patch } };
};
const cleared = (game: (typeof GAME_IDS)[number], n: number): SaveState => {
  const s = freshState();
  s.park.games[game] = { plays: n, best: 10, stars: Array.from({ length: n }, () => 2) };
  return s;
};

describe('乐园里的游戏卡', () => {
  it('六个都有名字、玩法和颜色；没玩过的标「新」', () => {
    expect(Object.keys(GAME_INFO)).toEqual([...GAME_IDS]);
    for (const id of GAME_IDS) {
      expect(GAME_INFO[id].rules.length, id).toBeGreaterThanOrEqual(3);
      // 有分数线的正好是没有关卡的
      expect(GAME_INFO[id].marks !== undefined, id).toBe(LEVEL_COUNT[id] === 0);
    }
    expect(gameCards(freshState()).map(c => [c.id, c.note, c.fresh])).toEqual([
      ['merge', '还没玩过', true], ['match3', '共 100 关', true], ['catch', '还没玩过', true],
      ['memory', '共 30 关', true], ['duel', '共 40 关', true], ['defense', '共 30 关', true],
    ]);
    expect(gameCards(cleared('match3', 4))[1]).toEqual({ id: 'match3', note: '第 5 关 ★8', fresh: false });
    expect(gameCards(cleared('memory', 30))[3]!.note).toBe('全部通关 ★60');
  });

  it('选关：过了的能重玩，下一关能打，再往后锁着；打开时选中下一关', () => {
    const s = cleared('duel', 2);
    expect(levelCells(s, 'duel').slice(0, 4)).toEqual([
      { level: 1, stars: 2, state: 'cleared' }, { level: 2, stars: 2, state: 'cleared' }, { level: 3, stars: 0, state: 'next' }, { level: 4, stars: 0, state: 'locked' },
    ]);
    expect(startLevel(s, 'duel')).toBe(3);
    expect(startLevel(cleared('duel', 40), 'duel')).toBe(40);
    expect(startLevel(s, 'merge')).toBe(0);
  });

  it('等级条下面写下一个解锁的系列；都解锁后写下一张券', () => {
    expect(nextGiftText(freshState())).toBe(`5 级解锁「${getSeries('other-otter')!.name}」`);
    expect(nextGiftText(withPark({ xp: xpForLevel(5) }))).toMatch(/^10 级解锁/);
    expect(nextGiftText(withPark({ xp: xpForLevel(20) }))).toBe('25 级送精品盒免费券');
    expect(nextGiftText(withPark({ xp: xpForLevel(25) }))).toBe('30 级送豪华盒免费券');
  });

  it('结算和升级的文字', () => {
    expect(rewardLines({ coins: 1250, xp: 30, shards: 2, firstClear: { coins: 50, ticket: 'basic' }, newBest: true, discounted: false }))
      .toEqual(['+1,250 爪爪币', '+30 乐园经验', '+2 萌爪碎片', '首次过关 +50 爪爪币，普通盒免费券 ×1']);
    expect(rewardLines({ coins: 0, xp: 0, shards: 0, firstClear: null, newBest: false, discounted: false })).toEqual([]);
    expect(levelUpLines({ level: 5, coins: 180, ticket: 'premium', unlocked: ['other-otter'] })).toEqual(['+180 爪爪币', '精品盒免费券 ×1', '解锁「海獭系列」']);
  });
});

describe('入口的红点和碎片', () => {
  const calm = (patch: Partial<SaveState['park']> = {}) => withPark(patch, { checkin: { lastDate: localDateKey(T0), dayIndex: 1 } });

  it('签到过、没有能领的：不亮；每周挑战做完没领、碎片够换：亮', () => {
    expect(parkAttention(freshState(), T0)).toBe(true);
    expect(parkAttention(calm(), T0)).toBe(false);
    const counts = { plays: 99, wins: 99, stars: 99 };
    expect(parkAttention(calm({ week: { monday: mondayKey(T0), counts, claimed: [] } }), T0)).toBe(true);
    expect(parkAttention(calm({ week: { monday: mondayKey(T0), counts, claimed: ['w-play20', 'w-win12', 'w-stars30'] } }), T0)).toBe(false);
    expect(parkAttention(calm({ shards: PARK.shards.exchange - 1 }), T0)).toBe(false);
    expect(parkAttention(calm({ shards: PARK.shards.exchange }), T0)).toBe(true);
  });

  it('换卡货架没有锁着的系列；全都有了就空了，碎片再多也不亮', () => {
    expect(shardShelf(freshState()).some(x => x.series.parkLevel !== undefined)).toBe(false);
    const all = SERIES.flatMap(s => s.styles.map(x => card(x.id)));
    const s = { ...calm({ shards: 400 }), cards: all };
    expect(shardShelf(s)).toEqual([]);
    expect(parkAttention(s, T0)).toBe(false);
  });
});

describe('萌宠小队的队员', () => {
  it('一张卡都没有也能凑齐三只，三种属性各一只', () => {
    const pool = teamPool(freshState());
    expect(pool.map(m => m.name).every(n => n.startsWith('借来的'))).toBe(true);
    expect(new Set(pool.map(m => m.element)).size).toBe(3);
    expect(autoTeam(pool, duelLevel(1).foes)).toHaveLength(3);
  });

  it('同一款只上最好的那张，强的在前；有三款以后不再借', () => {
    const s = freshState({ cards: [card('cat-orange-01'), card('cat-orange-01', 'tr_one'), card('cat-orange-sp'), card('dog-shiba-01')] });
    const pool = teamPool(s);
    expect(pool).toHaveLength(3);
    expect(pool.find(m => m.key === 'cat-orange-01')!.power).toBeCloseTo(1.25);
    expect(pool.map(m => m.power)).toEqual([...pool.map(m => m.power)].sort((a, b) => b - a));
    expect(pool.every(m => m.image)).toBe(true);
  });

  it('自动组队不重复，会挑克制对手的属性', () => {
    const cards = SERIES.filter(s => s.parkLevel === undefined).flatMap(s => s.styles.slice(0, 2).map(x => card(x.id)));
    const pool = teamPool(freshState({ cards }));
    for (const n of [1, 7, 15, 20, 33, 40]) {
      const { foes } = duelLevel(n);
      const team = autoTeam(pool, foes);
      expect(new Set(team.map(m => m.key)).size, String(n)).toBe(3);
      expect(new Set(team.map(m => m.skill)).size, String(n)).toBe(3);
    }
    const lively = autoTeam(pool, [{ id: 'cucumber', boss: false }, { id: 'yarnball', boss: false }]);
    expect(lively.filter(m => m.element === 'soft').length).toBeGreaterThanOrEqual(2);
    expect(skillText({ skill: 'claw' })).toBe('连环爪（2 点）：打一个，伤害是普通攻击的 2.5 倍');
  });
});

describe('翻卡用哪些图', () => {
  it('图案正好够、不重复；自己的卡优先，不够用宠物头像补；同一局固定', () => {
    for (const n of [1, 9, 20, 30]) {
      const level = memoryLevel(n);
      const pairs = (level.cols * level.rows) / 2;
      for (const s of [freshState(), freshState({ cards: [card('cat-orange-01'), card('dog-shiba-01')] }), freshState({ cards: SERIES.flatMap(x => x.styles.map(y => card(y.id))) })]) {
        const faces = memoryFaces(s, level, 77);
        expect(faces).toHaveLength(pairs);
        expect(new Set(faces.map(f => f.id)).size).toBe(pairs);
        expect(faces.filter(f => f.kind === 'card')).toHaveLength(Math.min(pairs, new Set(s.cards.map(c => c.styleId)).size));
        expect(memoryFaces(s, level, 77)).toEqual(faces);
      }
    }
  });
});

describe('小游戏和 store', () => {
  const store = (game = freshState()) => new Store(game, { now: () => T0, rng: mulberry32(4), save: async () => true });

  it('发奖只走 finishGame；升级时排一个庆祝', async () => {
    const s = store(withPark({ xp: xpForLevel(2) - 1 }));
    const r = await s.dispatch({ type: 'finishGame', result: { game: 'merge', level: 0, score: 900, stars: 1, won: true, progress: 1, seconds: 90 } });
    expect(r.ok).toBe(true);
    expect(s.snapshot.celebrations).toMatchObject([{ kind: 'park', up: { level: 2 } }]);
    expect(s.snapshot.toasts).toEqual([]);
  });

  it('玩着的时候按返回是暂停，不会退出沉浸；没有游戏在听时照旧', () => {
    const s = store();
    s.setImmersive(true);
    let asked = 0;
    const off = s.onLeaveImmersive(() => asked++);
    s.leaveImmersive();
    expect(asked).toBe(1);
    expect(s.snapshot.immersive).toBe(true);
    off();
    s.leaveImmersive();
    expect(asked).toBe(1);
    expect(s.snapshot.immersive).toBe(false);
  });

  it('每一局的种子都不一样', () => {
    const s = store();
    expect(new Set(Array.from({ length: 50 }, () => s.newSeed())).size).toBe(50);
  });
});
