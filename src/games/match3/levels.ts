import { LEVEL_COUNT } from '../../config/park';
import { roll, rollInt, shuffled, type Seeded } from '../random';
import { CELLS, SIZE, type GoalKind, type Match3Setup } from './logic';
import tuned from './tuned.json';

/** 每 10 关多一种新要素；说明在第一次出现的那一关开头显示 */
export const NEW_THINGS: Readonly<Record<number, string>> = {
  1: '交换相邻的两只，三只一样连成线就消掉',
  4: '四只连成线会变出直线道具，五只变彩球，拐角变炸弹',
  11: '冰块：在冰上消一次，冰就化一层',
  21: '有洞的棋盘，上面的会从旁边补下来',
  31: '木箱：在它旁边消一次就破一层',
  41: '厚冰块要消两次',
  51: '锁住的换不动，消到它一次就松开',
  61: '多了一种图案，更难连了',
  71: '双层木箱要破两次',
  81: '前面学过的混在一起',
  91: '最后十关，加油',
};

/** 洞的形状，左右对称 */
const HOLES: readonly (readonly number[])[] = [
  [0, 7, 56, 63],
  [0, 1, 6, 7, 56, 57, 62, 63],
  [27, 28, 35, 36],
  [24, 31, 32, 39],
  [3, 4, 59, 60],
  [0, 7, 27, 28, 35, 36, 56, 63],
  [18, 21, 42, 45],
  [0, 1, 6, 7, 8, 15],
];

/** 左右对称地挑 n 格，避开 taken */
function symmetric(s: Seeded, n: number, taken: ReadonlySet<number>, rows: readonly [number, number], fromCol = 0): number[] {
  const half: number[] = [];
  for (let r = rows[0]; r <= rows[1]; r++) for (let c = fromCol; c < SIZE / 2; c++) half.push(r * SIZE + c);
  const out: number[] = [];
  for (const i of shuffled(s, half)) {
    if (out.length >= n) break;
    const mirror = Math.floor(i / SIZE) * SIZE + (SIZE - 1 - (i % SIZE));
    if (!taken.has(i) && !taken.has(mirror)) out.push(i, mirror);
  }
  return out;
}

type LevelPlan = Omit<Match3Setup, 'moves'>;

/** 第 n 关的棋盘和目标，由关卡号决定；amount 是障碍和目标的多少，和步数一起由自动玩家试出来（tuned.json） */
export function planLevel(n: number, amount: number): LevelPlan {
  const pairs = (base: number): number => Math.max(4, 2 * Math.round((base * amount) / 2));
  const many = (base: number): number => Math.max(6, Math.round(base * amount));
  const s: Seeded = { rng: (n * 7919 + 20261226) >>> 0 };
  roll(s);
  const band = Math.floor((n - 1) / 10);
  const within = (n - 1) % 10;
  const grid = Array<string>(CELLS).fill('.');
  const taken = new Set<number>();
  const put = (cells: readonly number[], mark: string) => {
    for (const i of cells) {
      grid[i] = mark;
      taken.add(i);
    }
  };
  const mixed = band >= 8;
  const uses = (from: number, chance: number): boolean => band === from || (band > from && roll(s) < chance);
  const holes = uses(2, mixed ? 0.5 : 0.35);
  if (holes) put(HOLES[rollInt(s, HOLES.length)]!, '#');
  const crates = uses(3, 0.4) || band === 6;
  if (crates) put(symmetric(s, pairs(8 + within), taken, band === 3 && within < 3 ? [4, 7] : [2, 7]), 'x');
  if (band >= 6 && crates) for (const i of taken) if (grid[i] === 'x' && roll(s) < (band === 7 ? 0.75 : 0.35)) grid[i] = 'X';
  const ice = uses(1, 0.5) || band === 4;
  if (ice) put(symmetric(s, pairs(10 + within), taken, band < 4 ? [0, 7] : [1, 6], band < 4 ? 0 : 1), band >= 4 && within % 2 === 0 ? '2' : '1');
  const chains = band === 5 || (band > 5 && roll(s) < 0.45);
  if (chains) put(symmetric(s, pairs(5 + within / 2), taken, [1, 6]), 'c');

  const colors = band < 6 || (band > 6 && within % 2 === 1) ? 5 : 6;
  const goals: { kind: GoalKind; color?: number; target: number }[] = [];
  const count = (marks: string): number => grid.filter(ch => marks.includes(ch)).length;
  const collect = (kinds: number, each: number) => {
    for (const color of shuffled(s, Array.from({ length: colors }, (_, k) => k)).slice(0, kinds)) goals.push({ kind: 'collect', color, target: each });
  };
  const iceCells = count('12');
  const crateCells = count('xX');
  if (iceCells > 0) goals.push({ kind: 'ice', target: iceCells });
  if (crateCells > 0 && goals.length < 2) goals.push({ kind: 'crate', target: crateCells });
  if (goals.length === 0) {
    if (within % 3 === 0) goals.push({ kind: 'score', target: 100 * many(24 + n / 4) });
    else collect(within % 3, many(within % 3 === 1 ? 30 : 22));
  } else if (goals.length === 1 && within >= 5) collect(1, many(20));
  return { colors, goals, map: Array.from({ length: SIZE }, (_, r) => grid.slice(r * SIZE, (r + 1) * SIZE).join('')) };
}

export function match3Level(n: number): Match3Setup {
  const [moves, amount] = tuned[n - 1]!;
  return { ...planLevel(n, amount!), moves: moves! };
}

export const MATCH3_LEVELS: readonly Match3Setup[] = Array.from({ length: LEVEL_COUNT.match3 }, (_, i) => match3Level(i + 1));
