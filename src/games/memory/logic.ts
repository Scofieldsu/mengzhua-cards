import { LEVEL_COUNT } from '../../config/park';
import { roll, rollInt, shuffled, type Seeded } from '../random';

/** 翻卡对对碰：翻开两张一样的就收走。翻的次数用完还没收完算输 */
export interface MemoryLevel {
  cols: number;
  rows: number;
  /** 能偷看几次 */
  peeks: number;
  /** 每翻错几次就有两张牌换位置；0 是不换 */
  swapEvery: number;
  /** 图案最多来自几个系列：越少越像，越难记 */
  series: number;
  /** 最多翻几回（一回翻两张） */
  limit: number;
  /** 三星、两星最多几回 */
  marks: readonly [number, number];
}

const SIZES: readonly [upTo: number, cols: number, rows: number][] = [[3, 3, 4], [7, 4, 4], [13, 4, 5], [20, 4, 6], [30, 5, 6]];

export function memoryLevel(level: number): MemoryLevel {
  const [, cols, rows] = SIZES.find(([upTo]) => level <= upTo) ?? SIZES.at(-1)!;
  const pairs = (cols * rows) / 2;
  const swapEvery = level < 11 ? 0 : level < 18 ? 5 : level < 25 ? 4 : 3;
  const slack = swapEvery > 0 ? 0.1 : 0;
  return {
    cols,
    rows,
    peeks: level < 6 ? 0 : level < 22 ? 1 : 2,
    swapEvery,
    series: level < 5 ? 99 : level < 12 ? 5 : level < 21 ? 3 : 2,
    limit: Math.ceil(pairs * (2.9 + slack)),
    marks: [Math.ceil(pairs * (1.65 + slack)), Math.ceil(pairs * (2.1 + slack))],
  };
}

export const MEMORY_LEVELS: readonly MemoryLevel[] = Array.from({ length: LEVEL_COUNT.memory }, (_, i) => memoryLevel(i + 1));

export interface MemoryCard {
  id: number;
  /** 图案编号，两张一样 */
  face: number;
  up: boolean;
  gone: boolean;
}

export interface MemoryState extends Seeded {
  level: MemoryLevel;
  /** 按格子排的牌；换位置就是两个元素对调 */
  cards: MemoryCard[];
  /** 翻开还没结算的牌（格子号），最多两张 */
  open: number[];
  turns: number;
  misses: number;
  matched: number;
  peeks: number;
  ended: 'won' | 'lost' | null;
}

export function createMemory(level: number, seed: number): MemoryState {
  const spec = memoryLevel(level);
  const s: MemoryState = { rng: seed, level: spec, cards: [], open: [], turns: 0, misses: 0, matched: 0, peeks: spec.peeks, ended: null };
  const pairs = (spec.cols * spec.rows) / 2;
  const faces = shuffled(s, Array.from({ length: pairs * 2 }, (_, i) => i >> 1));
  s.cards = faces.map((face, id) => ({ id, face, up: false, gone: false }));
  return s;
}

export type FlipResult = 'ignored' | 'first' | 'match' | 'miss';

/** 翻开一张。翻错后两张还亮着，界面停一下再调 settle */
export function flip(s: MemoryState, index: number): FlipResult {
  const card = s.cards[index];
  if (s.ended || !card || card.up || card.gone || s.open.length >= 2) return 'ignored';
  card.up = true;
  s.open.push(index);
  if (s.open.length === 1) return 'first';
  s.turns += 1;
  const other = s.cards[s.open[0]!]!;
  if (other.face !== card.face) {
    s.misses += 1;
    return 'miss';
  }
  for (const c of [other, card]) {
    c.gone = true;
    c.up = false;
  }
  s.open = [];
  s.matched += 1;
  if (s.matched * 2 === s.cards.length) s.ended = 'won';
  else if (s.turns >= s.level.limit) s.ended = 'lost';
  return 'match';
}

/** 翻错之后盖回去。到了换位置的时候，返回对调的两格 */
export function settle(s: MemoryState): [number, number] | null {
  if (s.open.length < 2) return null;
  for (const i of s.open) s.cards[i]!.up = false;
  s.open = [];
  if (s.turns >= s.level.limit) {
    s.ended = 'lost';
    return null;
  }
  const { swapEvery } = s.level;
  if (swapEvery === 0 || s.misses % swapEvery !== 0) return null;
  const hidden = s.cards.flatMap((c, i) => (c.gone ? [] : [i]));
  if (hidden.length < 4) return null;
  const a = hidden[rollInt(s, hidden.length)]!;
  const rest = hidden.filter(i => i !== a);
  const b = rest[Math.floor(roll(s) * rest.length)]!;
  [s.cards[a], s.cards[b]] = [s.cards[b]!, s.cards[a]!];
  return [a, b];
}

/** 用掉一次偷看；先翻开一张再偷看也行，翻错两张还亮着时不行 */
export function usePeek(s: MemoryState): boolean {
  if (s.ended || s.peeks < 1 || s.open.length > 1) return false;
  s.peeks -= 1;
  return true;
}

export function memoryStars(s: MemoryState): number {
  if (s.ended !== 'won') return 0;
  const [three, two] = s.level.marks;
  return s.turns <= three ? 3 : s.turns <= two ? 2 : 1;
}

/** 剩下的回数越多分越高 */
export function memoryScore(s: MemoryState): number {
  return s.matched * 50 + (s.ended === 'won' ? Math.max(0, s.level.limit - s.turns) * 20 : 0);
}

/** 自动玩家：翻过的记得住（recall 是每张还记得的概率），换位置也看得见。证明每关能过 */
export function playMemoryBot(level: number, seed: number, recall = 1): MemoryState {
  const s = createMemory(level, seed);
  const dice: Seeded = { rng: seed ^ 0x5bd1e995 };
  const seen = new Map<number, number>();
  const look = (i: number) => {
    if (roll(dice) < recall) seen.set(s.cards[i]!.id, s.cards[i]!.face);
  };
  while (!s.ended) {
    const left = s.cards.flatMap((c, i) => (c.gone ? [] : [i]));
    const known = left.filter(i => seen.has(s.cards[i]!.id));
    const fresh = left.filter(i => !seen.has(s.cards[i]!.id));
    const mate = (i: number, face: number) => known.find(k => k !== i && seen.get(s.cards[k]!.id) === face);
    const pair = known.find(i => mate(i, seen.get(s.cards[i]!.id)!) !== undefined);
    const first = pair ?? fresh[0] ?? left[0]!;
    flip(s, first);
    look(first);
    const { face } = s.cards[first]!;
    const second = mate(first, face) ?? fresh.find(i => i !== first) ?? left.find(i => i !== first)!;
    const result = flip(s, second);
    if (result === 'miss') {
      look(second);
      settle(s);
    }
  }
  return s;
}
