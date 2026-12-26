import { GAME_IDS, LEVEL_COUNT, PARK, firstClearTicket, levelGift, type GameId, type ParkCounter, type WeeklyTaskDef } from '../config/park';
import { SERIES } from '../content';
import type { BoxTier, Series, Style } from '../content/types';
import { mulberry32, pickOne, type Rng } from './rng';
import type { GameRecord, ParkState, SaveState } from './state';
import { localDateKey } from './time';
import { wallRates } from './wall';

/** 这一天所在那一周的星期一 */
export function mondayKey(now: number): string {
  const d = new Date(now);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return localDateKey(d.getTime());
}

export function emptyGames(): Record<GameId, GameRecord> {
  return Object.fromEntries(GAME_IDS.map(id => [id, { plays: 0, best: 0, stars: [] }])) as unknown as Record<GameId, GameRecord>;
}

export function emptyPark(date: string, monday: string): ParkState {
  return { xp: 0, giftedLevel: 1, shards: 0, games: emptyGames(), day: { date, counts: {}, shards: 0 }, week: { monday, counts: {}, claimed: [] } };
}

/** 跨天、跨周时清零乐园的计数。直接修改传入的 state，调用方应传入克隆 */
export function rollPark(state: SaveState, now: number): void {
  const today = localDateKey(now);
  const monday = mondayKey(now);
  if (today > state.park.day.date) state.park.day = { date: today, counts: {}, shards: 0 };
  if (monday > state.park.week.monday) state.park.week = { monday, counts: {}, claimed: [] };
}

/** 今天和这一周的计数一起加。直接修改传入的 state */
export function countPark(state: SaveState, counter: ParkCounter, amount = 1): void {
  if (amount <= 0) return;
  for (const box of [state.park.day, state.park.week]) box.counts[counter] = (box.counts[counter] ?? 0) + amount;
}

/** 升到第 level 级累计需要的经验；第 1 级是 0 */
export function xpForLevel(level: number): number {
  const n = Math.max(0, level - 1);
  return PARK.level.base * n + (PARK.level.step * n * (n + 1)) / 2;
}

export function parkLevel(xp: number): number {
  let level = 1;
  while (xp >= xpForLevel(level + 1)) level++;
  return level;
}

export interface ParkProgress {
  level: number;
  /** 这一级里已经攒了多少、升级一共要多少 */
  have: number;
  need: number;
}

export function parkProgress(state: SaveState): ParkProgress {
  const level = parkLevel(state.park.xp);
  const from = xpForLevel(level);
  return { level, have: state.park.xp - from, need: xpForLevel(level + 1) - from };
}

/** 收藏倍率：展示墙越能产币，小游戏给得越多，后期也不会玩半天开不起一盒 */
export function parkMultiplier(state: SaveState): number {
  const { wallUnit, maxMultiplier } = PARK.coins;
  return Math.min(maxMultiplier, Math.max(1, (wallRates(state).total * 8) / wallUnit));
}

export interface GameResult {
  game: GameId;
  /** 第几关；没有关卡的游戏是 0 */
  level: number;
  score: number;
  stars: number;
  won: boolean;
  /** 做到几成，0 到 1；输了按它给安慰奖 */
  progress: number;
  /** 这一局玩了几秒，不算暂停 */
  seconds: number;
}

export interface GameRewards {
  coins: number;
  xp: number;
  shards: number;
  /** 第一次过关另外给的；不是第一次就是 null */
  firstClear: { coins: number; ticket: BoxTier | null } | null;
  newBest: boolean;
  /** 今天的全额局数用完了 */
  discounted: boolean;
}

export interface ParkLevelUp {
  level: number;
  coins: number;
  ticket: BoxTier | null;
  /** 这一级解锁的系列 */
  unlocked: string[];
}

export function clearedLevel(record: GameRecord): number {
  return record.stars.length;
}

/** 能不能打这一关：没有关卡的游戏只有 0；有关卡的从 1 打到「已过的下一关」 */
export function canPlayLevel(state: SaveState, game: GameId, level: number): boolean {
  const max = LEVEL_COUNT[game];
  if (max === 0) return level === 0;
  return Number.isInteger(level) && level >= 1 && level <= max && level <= clearedLevel(state.park.games[game]) + 1;
}

const clamp = (x: number, lo: number, hi: number): number => (Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : lo);

/** 一局结束发奖。直接修改传入的 state，调用方应传入克隆、并且已经用 canPlayLevel 查过 */
export function settleGame(state: SaveState, r: GameResult): { rewards: GameRewards; levelUps: ParkLevelUp[] } {
  const { park } = state;
  const record = park.games[r.game];
  const stars = r.won ? Math.round(clamp(r.stars, 1, 3)) : 0;
  const score = Math.floor(clamp(r.score, 0, 1e9));
  const mult = parkMultiplier(state);
  const pace = clamp(r.seconds / PARK.time.fullSeconds, PARK.time.minFactor, 1);
  const discounted = (park.day.counts.plays ?? 0) >= PARK.coins.fullPlays;
  const progress = clamp(r.progress, 0, 1);

  const base = r.won ? PARK.coins.win[stars - 1]! : PARK.coins.loss * progress;
  const coins = Math.round(base * pace * mult * (discounted ? PARK.coins.laterRate : 1));
  const xp = Math.round((r.won ? PARK.xp.win[stars - 1]! : PARK.xp.loss * progress) * pace);
  const wanted = r.won ? (stars === 3 ? PARK.shards.threeStars : PARK.shards.win) : 0;
  const shards = Math.min(wanted, Math.max(0, PARK.shards.perDay - park.day.shards));

  let firstClear: GameRewards['firstClear'] = null;
  if (r.won && r.level > 0) {
    if (r.level > clearedLevel(record)) {
      firstClear = { coins: Math.round(PARK.firstClear.coins * mult), ticket: firstClearTicket(r.level) };
      record.stars.push(stars);
    } else record.stars[r.level - 1] = Math.max(record.stars[r.level - 1]!, stars);
  }
  const newBest = score > record.best;
  if (newBest) record.best = score;
  record.plays += 1;

  countPark(state, 'plays');
  countPark(state, `play:${r.game}`);
  if (r.won) {
    countPark(state, 'wins');
    countPark(state, `win:${r.game}`);
    countPark(state, 'stars', stars);
  }
  park.day.shards += shards;
  park.shards += shards;
  park.xp += xp;
  state.coins += coins + (firstClear?.coins ?? 0);
  if (firstClear?.ticket) state.tickets[firstClear.ticket] += 1;
  return { rewards: { coins, xp, shards, firstClear, newBest, discounted }, levelUps: grantParkLevels(state) };
}

/** 发还没发过的升级礼物。直接修改传入的 state */
export function grantParkLevels(state: SaveState): ParkLevelUp[] {
  const out: ParkLevelUp[] = [];
  const level = parkLevel(state.park.xp);
  while (state.park.giftedLevel < level) {
    const next = state.park.giftedLevel + 1;
    const gift = levelGift(next);
    state.park.giftedLevel = next;
    state.coins += gift.coins;
    if (gift.ticket) state.tickets[gift.ticket] += 1;
    out.push({ level: next, ...gift, unlocked: SERIES.filter(s => s.parkLevel === next).map(s => s.id) });
  }
  return out;
}

/** 日期字符串 → 固定的随机数：同一天、同一周每次打开都一样 */
export function dateRng(key: string, salt = 0): Rng {
  let h = 2166136261 ^ salt;
  for (const ch of key) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return mulberry32(h >>> 0);
}

export interface WeeklyStatus extends WeeklyTaskDef {
  progress: number;
  done: boolean;
  claimed: boolean;
}

/** 这一周的 3 个挑战，按星期一的日期固定；不修改 state */
export function weeklyTasks(state: SaveState, now: number): WeeklyStatus[] {
  const monday = mondayKey(now);
  const week = monday > state.park.week.monday ? { monday, counts: {}, claimed: [] } : state.park.week;
  const rng = dateRng(week.monday, 7);
  return PARK.weeklyTasks.map(group => {
    const t: WeeklyTaskDef = pickOne<WeeklyTaskDef>(rng, group);
    const progress = Math.min((week.counts as Partial<Record<ParkCounter, number>>)[t.counter] ?? 0, t.target);
    return { ...t, progress, done: progress >= t.target, claimed: (week.claimed as string[]).includes(t.id) };
  });
}

/** 碎片能换的卡：开放系列里还没有日常版的普通款和稀有款 */
export function shardOffers(state: SaveState, isOpen: (series: Series) => boolean): { series: Series; styles: Style[] }[] {
  const owned = new Set(state.cards.filter(c => c.variant === 'daily').map(c => c.styleId));
  return SERIES.filter(isOpen)
    .map(series => ({ series, styles: series.styles.filter(s => s.rarity !== 'sp' && !owned.has(s.id)) }))
    .filter(x => x.styles.length > 0);
}
