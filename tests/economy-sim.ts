import { ECONOMY } from '../src/config/economy';
import { GAME_IDS, LEVEL_COUNT, type GameId } from '../src/config/park';
import { getStyle, SERIES } from '../src/content';
import {
  breakDown, checkin, claimDailyAllBonus, claimDailyTask, claimWeeklyTask, collectWall, exchangeShards, finishGame, openBox, placeOnWall, removeFromWall, unlockWallSlot,
  type ActionResult, type Ctx,
} from '../src/engine/actions';
import { canBreakDown, isSeriesOpen } from '../src/engine/collection';
import { dailyTasks } from '../src/engine/daily';
import { clearedLevel, parkLevel, parkMultiplier, shardOffers, weeklyTasks } from '../src/engine/park';
import { mulberry32 } from '../src/engine/rng';
import { createNewSave, type SaveState } from '../src/engine/state';
import { cardBaseRate } from '../src/engine/wall';
import { T0, days, hours } from './helpers';

export interface SimDay {
  day: number;
  /** 这一天展示墙收了多少、小游戏给了多少（含首次过关和升级礼物）、签到任务等其他 */
  idle: number;
  games: number;
  other: number;
  boxes: number;
  cards: number;
  styles: number;
  sets: number;
  level: number;
  multiplier: number;
}

/** 一个普通玩家：早中晚各上来一次收币，晚上玩小游戏，有钱就开盒、扩展示墙，把最好的卡摆上去 */
export function simulate(p: { days: number; plays: number; seed: number }): SimDay[] {
  const rng = mulberry32(p.seed);
  let s: SaveState = createNewSave(T0);
  const out: SimDay[] = [];
  let boxes = 0;
  let turn = 0;
  const run = (r: ActionResult): boolean => {
    if (r.ok) s = r.state;
    return r.ok;
  };

  const arrange = (ctx: Ctx) => {
    const best = [...s.cards].sort((a, b) => cardBaseRate(b.styleId, b.variant) - cardBaseRate(a.styleId, a.variant)).slice(0, s.wall.unlocked).map(c => c.id);
    s.wall.slots.forEach((id, slot) => {
      if (id && !best.includes(id)) run(removeFromWall(s, { slot }, ctx));
    });
    for (const id of best) {
      if (s.wall.slots.includes(id)) continue;
      const slot = s.wall.slots.findIndex((x, i) => x === null && i < s.wall.unlocked);
      if (slot >= 0) run(placeOnWall(s, { slot, cardId: id }, ctx));
    }
  };

  const spend = (ctx: Ctx) => {
    const cost = ECONOMY.wall.unlockCost[s.wall.unlocked - ECONOMY.wall.initialSlots];
    if (cost !== undefined && s.coins >= cost * 1.3) run(unlockWallSlot(s, ctx));
    for (let guard = 0; guard < 200; guard++) {
      const open = SERIES.filter(x => isSeriesOpen(s, x));
      // 盯着最接近集齐的系列开
      const owned = new Set(s.cards.map(c => c.styleId));
      const missing = (x: (typeof open)[number]) => x.styles.filter(st => !owned.has(st.id)).length;
      const target = open.filter(x => missing(x) > 0).sort((a, b) => missing(a) - missing(b))[0] ?? open[0]!;
      const ticket = (['deluxe', 'premium', 'basic'] as const).find(t => s.tickets[t] > 0);
      const tier = ticket ?? (s.coins >= 3000 && rng() < 0.3 ? 'deluxe' : s.coins >= 1200 && rng() < 0.4 ? 'premium' : 'basic');
      if (!run(openBox(s, { seriesId: target.id, tier, useTicket: ticket !== undefined }, ctx))) break;
      boxes++;
    }
    for (const c of [...s.cards]) if (canBreakDown(s, c) && s.cards.filter(x => x.styleId === c.styleId && x.variant === c.variant).length > 1) run(breakDown(s, { cardId: c.id }, ctx));
  };

  for (let day = 1; day <= p.days; day++) {
    const base = T0 + days(day - 1);
    let idle = 0;
    let games = 0;
    const start = s.coins;
    let spent = 0;
    boxes = 0;
    const spendAll = (ctx: Ctx) => {
      const before = s.coins;
      spend(ctx);
      spent += before - s.coins;
      arrange(ctx);
    };
    for (const at of [0, 4, 11]) {
      const ctx = { now: base + hours(at), rng };
      if (at === 0) run(checkin(s, ctx));
      const before = s.coins;
      run(collectWall(s, ctx));
      idle += s.coins - before;
      if (at === 11) {
        for (let i = 0; i < p.plays; i++) {
          const game: GameId = GAME_IDS[turn++ % GAME_IDS.length]!;
          const max = LEVEL_COUNT[game];
          const level = max === 0 ? 0 : Math.min(max, clearedLevel(s.park.games[game]) + 1);
          const won = rng() < 0.8;
          const stars = won ? (rng() < 0.35 ? 3 : rng() < 0.6 ? 2 : 1) : 0;
          const had = s.coins;
          run(finishGame(s, { game, level, score: 500 + Math.floor(rng() * 1500), stars, won, progress: won ? 1 : rng(), seconds: 60 + rng() * 120 }, ctx));
          games += s.coins - had;
        }
        while (true) {
          const offers = shardOffers(s, x => isSeriesOpen(s, x));
          if (!offers[0] || !run(exchangeShards(s, { styleId: offers[0].styles[0]!.id }, ctx))) break;
        }
      }
      spendAll(ctx);
      for (const t of dailyTasks(s, ctx.now)) if (t.done && !t.claimed) run(claimDailyTask(s, { taskId: t.id }, ctx));
      run(claimDailyAllBonus(s, ctx));
      for (const t of weeklyTasks(s, ctx.now)) if (t.done && !t.claimed) run(claimWeeklyTask(s, { taskId: t.id }, ctx));
    }
    const styles = new Set(s.cards.map(c => c.styleId));
    for (const id of styles) if (!getStyle(id)) throw new Error(id);
    out.push({
      day, idle, games, other: s.coins - start + spent - idle - games, boxes, cards: s.cards.length, styles: styles.size,
      sets: s.rewards.dailySet.length, level: parkLevel(s.park.xp), multiplier: parkMultiplier(s),
    });
  }
  return out;
}
