import { rollInt, rollOne, type Seeded } from '../random';

/** 爪爪消消乐的规则。一次交换得到一串步骤，界面照着放动画；规则本身不管动画 */
export const SIZE = 8;
export const CELLS = SIZE * SIZE;

/** 0 普通；1 消一行；2 消一列；3 炸 3×3；4 彩球（没有颜色） */
export type Special = 0 | 1 | 2 | 3 | 4;

export interface Piece {
  id: number;
  /** 图案；彩球是 -1 */
  c: number;
  s: Special;
}

export interface Cell {
  hole: boolean;
  /** 冰的层数：在这一格消一次少一层 */
  ice: number;
  /** 木箱的层数：旁边消一次少一层，没了才能放图案 */
  crate: number;
  /** 被链子锁住：换不动、不下落，消到一次链子断开 */
  chain: boolean;
  p: Piece | null;
}

export type GoalKind = 'score' | 'collect' | 'ice' | 'crate';

export interface Goal {
  kind: GoalKind;
  /** 收集哪种图案 */
  color?: number;
  target: number;
  have: number;
}

export interface Match3State extends Seeded {
  cells: Cell[];
  colors: number;
  moves: number;
  score: number;
  goals: Goal[];
  nextId: number;
  ended: 'won' | 'lost' | null;
}

export interface Board {
  pieces: (Piece | null)[];
  cells: { hole: boolean; ice: number; crate: number; chain: boolean }[];
}

export type Beam = { kind: 'row' | 'col' | 'bomb' | 'big' | 'rainbow'; at: number; color?: number };

export type Step =
  | { t: 'swap'; a: number; b: number; ok: boolean; board: Board }
  | { t: 'clear'; at: number[]; beams: Beam[]; born: number[]; points: number; chain: number; board: Board }
  | { t: 'fall'; fresh: number[]; board: Board }
  | { t: 'shuffle'; board: Board };

const rowOf = (i: number): number => Math.floor(i / SIZE);
const colOf = (i: number): number => i % SIZE;
const at = (r: number, c: number): number => r * SIZE + c;
const inside = (r: number, c: number): boolean => r >= 0 && r < SIZE && c >= 0 && c < SIZE;

export function neighbours(i: number): number[] {
  const r = rowOf(i);
  const c = colOf(i);
  return ([[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]] as const).filter(([y, x]) => inside(y, x)).map(([y, x]) => at(y, x));
}

export function boardOf(s: Match3State): Board {
  return {
    pieces: s.cells.map(c => (c.p ? { ...c.p } : null)),
    cells: s.cells.map(({ hole, ice, crate, chain }) => ({ hole, ice, crate, chain })),
  };
}

export function cloneMatch3(s: Match3State): Match3State {
  return { ...s, goals: s.goals.map(g => ({ ...g })), cells: s.cells.map(c => ({ ...c, p: c.p ? { ...c.p } : null })) };
}

interface Run {
  cells: number[];
  dir: 'h' | 'v';
}

function runs(cells: readonly Cell[]): Run[] {
  const out: Run[] = [];
  const colorAt = (i: number): number => cells[i]!.p?.c ?? -1;
  for (const dir of ['h', 'v'] as const) {
    for (let a = 0; a < SIZE; a++) {
      let run: number[] = [];
      for (let b = 0; b <= SIZE; b++) {
        const i = b < SIZE ? (dir === 'h' ? at(a, b) : at(b, a)) : -1;
        const c = i >= 0 ? colorAt(i) : -1;
        if (run.length > 0 && c >= 0 && c === colorAt(run[0]!)) run.push(i);
        else {
          if (run.length >= 3) out.push({ cells: run, dir });
          run = c >= 0 ? [i] : [];
        }
      }
    }
  }
  return out;
}

/** 换了 i、j 之后，经过这两格的地方有没有三连（只看这两格，比扫全盘快很多） */
function makesRun(cells: readonly Cell[], i: number): boolean {
  const c = cells[i]!.p?.c ?? -1;
  if (c < 0) return false;
  const count = (dr: number, dc: number): number => {
    let n = 0;
    let r = rowOf(i) + dr;
    let k = colOf(i) + dc;
    while (inside(r, k) && cells[at(r, k)]!.p?.c === c) {
      n++;
      r += dr;
      k += dc;
    }
    return n;
  };
  return count(0, -1) + count(0, 1) >= 2 || count(-1, 0) + count(1, 0) >= 2;
}

const movable = (c: Cell): boolean => c.p !== null && !c.chain;

function swapPieces(cells: Cell[], a: number, b: number): void {
  [cells[a]!.p, cells[b]!.p] = [cells[b]!.p, cells[a]!.p];
}

function isCombo(a: Piece, b: Piece): boolean {
  return a.s === 4 || b.s === 4 || (a.s > 0 && b.s > 0);
}

export function canSwap(s: Match3State, a: number, b: number): boolean {
  const ca = s.cells[a];
  const cb = s.cells[b];
  if (!ca || !cb || !movable(ca) || !movable(cb) || !neighbours(a).includes(b)) return false;
  if (isCombo(ca.p!, cb.p!)) return true;
  swapPieces(s.cells, a, b);
  const ok = makesRun(s.cells, a) || makesRun(s.cells, b);
  swapPieces(s.cells, a, b);
  return ok;
}

export function findMoves(s: Match3State): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < CELLS; i++) {
    if (colOf(i) < SIZE - 1 && canSwap(s, i, i + 1)) out.push([i, i + 1]);
    if (rowOf(i) < SIZE - 1 && canSwap(s, i, i + SIZE)) out.push([i, i + SIZE]);
  }
  return out;
}

/** 一次消除：先圈出要消的格子，再从特殊图案往外扩，最后统一结算 */
class Clearing {
  readonly hit = new Set<number>();
  readonly beams: Beam[] = [];
  private readonly queue: number[] = [];
  private readonly fired = new Set<number>();

  constructor(private readonly s: Match3State) {}

  add(i: number): void {
    const cell = this.s.cells[i];
    if (!cell || cell.hole || this.hit.has(i)) return;
    this.hit.add(i);
    if (cell.p && cell.p.s > 0 && !cell.chain) this.queue.push(i);
  }

  row(r: number): void {
    for (let c = 0; c < SIZE; c++) this.add(at(r, c));
  }

  col(c: number): void {
    for (let r = 0; r < SIZE; r++) this.add(at(r, c));
  }

  square(i: number, radius: number): void {
    for (let r = rowOf(i) - radius; r <= rowOf(i) + radius; r++) {
      for (let c = colOf(i) - radius; c <= colOf(i) + radius; c++) if (inside(r, c)) this.add(at(r, c));
    }
  }

  color(c: number): void {
    this.s.cells.forEach((cell, i) => {
      if (cell.p?.c === c) this.add(i);
    });
  }

  /** 这一格的特殊图案已经由组合技放过了，不再单独放 */
  spend(i: number): void {
    this.fired.add(i);
  }

  run(): void {
    while (this.queue.length > 0) {
      const i = this.queue.shift()!;
      if (this.fired.has(i)) continue;
      this.fired.add(i);
      const { s: kind } = this.s.cells[i]!.p!;
      if (kind === 1) {
        this.beams.push({ kind: 'row', at: i });
        this.row(rowOf(i));
      } else if (kind === 2) {
        this.beams.push({ kind: 'col', at: i });
        this.col(colOf(i));
      } else if (kind === 3) {
        this.beams.push({ kind: 'bomb', at: i });
        this.square(i, 1);
      } else if (kind === 4) {
        const c = commonColor(this.s);
        this.beams.push({ kind: 'rainbow', at: i, color: c });
        this.color(c);
      }
    }
  }
}

/** 场上最多的图案 */
function commonColor(s: Match3State): number {
  const count = new Map<number, number>();
  for (const { p } of s.cells) if (p && p.c >= 0) count.set(p.c, (count.get(p.c) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? 0;
}

const goalDone = (g: Goal): boolean => g.have >= g.target;

function progress(s: Match3State, kind: GoalKind, n: number, color?: number): void {
  for (const g of s.goals) if (g.kind === kind && (kind !== 'collect' || g.color === color)) g.have = Math.min(g.target, g.have + n);
}

interface Birth {
  at: number;
  piece: Piece;
}

/** 把圈好的格子结算掉：链子断、冰和箱子掉一层、图案消失、长出特殊图案 */
function applyClear(s: Match3State, z: Clearing, births: readonly Birth[], chain: number, matched: readonly number[]): Step {
  z.run();
  const crates = new Set<number>();
  for (const i of matched) for (const n of neighbours(i)) if (s.cells[n]!.crate > 0) crates.add(n);
  const gone: number[] = [];
  let points = 0;
  for (const i of z.hit) {
    const cell = s.cells[i]!;
    if (cell.crate > 0) {
      crates.add(i);
      continue;
    }
    if (!cell.p) continue;
    if (cell.ice > 0) {
      cell.ice -= 1;
      points += 20;
      if (cell.ice === 0) progress(s, 'ice', 1);
    }
    if (cell.chain) {
      cell.chain = false;
      points += 20;
      continue;
    }
    if (cell.p.c >= 0) progress(s, 'collect', 1, cell.p.c);
    points += 10;
    cell.p = null;
    gone.push(i);
  }
  for (const i of crates) {
    const cell = s.cells[i]!;
    cell.crate -= 1;
    points += 20;
    if (cell.crate === 0) progress(s, 'crate', 1);
  }
  const born: number[] = [];
  for (const b of births) {
    const cell = s.cells[b.at]!;
    if (cell.p || cell.crate > 0) continue;
    cell.p = b.piece;
    born.push(b.at);
    points += [0, 20, 20, 40, 60][b.piece.s]!;
  }
  points *= Math.min(5, chain);
  s.score += points;
  progress(s, 'score', points);
  return { t: 'clear', at: gone, beams: z.beams, born, points, chain, board: boardOf(s) };
}

/** 看三连、四连、五连和交叉，决定消哪些、长出什么特殊图案 */
function matchClear(s: Match3State, chain: number, prefer: readonly number[]): Step | null {
  const found = runs(s.cells);
  if (found.length === 0) return null;
  const z = new Clearing(s);
  const births: Birth[] = [];
  const used = new Set<Run>();
  const taken = new Set<number>();
  const birth = (i: number, special: Special) => {
    if (taken.has(i) || s.cells[i]!.chain) return;
    taken.add(i);
    births.push({ at: i, piece: { id: s.nextId++, c: special === 4 ? -1 : s.cells[i]!.p!.c, s: special } });
  };
  const spot = (cells: readonly number[]): number => cells.find(i => prefer.includes(i)) ?? cells[Math.floor(cells.length / 2)]!;
  for (const r of found) {
    if (r.cells.length < 5) continue;
    used.add(r);
    birth(spot(r.cells), 4);
  }
  for (const h of found) {
    if (h.dir !== 'h' || used.has(h)) continue;
    const cross = found.find(v => v.dir === 'v' && !used.has(v) && v.cells.some(i => h.cells.includes(i)));
    if (!cross) continue;
    used.add(h).add(cross);
    birth(cross.cells.find(i => h.cells.includes(i))!, 3);
  }
  for (const r of found) {
    if (used.has(r) || r.cells.length !== 4) continue;
    birth(spot(r.cells), r.dir === 'h' ? 1 : 2);
  }
  const matched = [...new Set(found.flatMap(r => r.cells))];
  for (const i of matched) z.add(i);
  return applyClear(s, z, births, chain, matched);
}

/** 两个特殊图案换到一起，或者彩球换任何图案 */
function comboClear(s: Match3State, a: number, b: number): Step {
  const pa = s.cells[a]!.p!;
  const pb = s.cells[b]!.p!;
  const z = new Clearing(s);
  z.spend(a);
  z.spend(b);
  if (pa.s === 4 && pb.s === 4) {
    z.beams.push({ kind: 'big', at: b });
    for (let i = 0; i < CELLS; i++) z.add(i);
  } else if (pa.s === 4 || pb.s === 4) {
    const other = pa.s === 4 ? pb : pa;
    const ball = pa.s === 4 ? a : b;
    z.beams.push({ kind: 'rainbow', at: ball, color: other.c });
    if (other.s > 0) {
      // 这种图案全变成那个特殊图案，一起放
      s.cells.forEach((cell, i) => {
        if (cell.p?.c === other.c && cell.p.s === 0 && !cell.chain) cell.p.s = other.s === 3 ? 3 : i % 2 === 0 ? 1 : 2;
      });
    }
    z.add(ball);
    z.color(other.c);
  } else if (pa.s === 3 && pb.s === 3) {
    z.beams.push({ kind: 'big', at: b });
    z.square(b, 2);
  } else if (pa.s === 3 || pb.s === 3) {
    for (let d = -1; d <= 1; d++) {
      const r = rowOf(b) + d;
      const c = colOf(b) + d;
      if (r >= 0 && r < SIZE) {
        z.beams.push({ kind: 'row', at: at(r, colOf(b)) });
        z.row(r);
      }
      if (c >= 0 && c < SIZE) {
        z.beams.push({ kind: 'col', at: at(rowOf(b), c) });
        z.col(c);
      }
    }
  } else {
    z.beams.push({ kind: 'row', at: b }, { kind: 'col', at: b });
    z.row(rowOf(b));
    z.col(colOf(b));
  }
  z.add(a);
  z.add(b);
  return applyClear(s, z, [], 1, [a, b]);
}

/** 往下掉、从上面补。洞、箱子和锁住的图案不动，别的从它们旁边滑过去 */
function fall(s: Match3State): Step {
  const fresh: number[] = [];
  for (let c = 0; c < SIZE; c++) {
    const open: number[] = [];
    for (let r = SIZE - 1; r >= 0; r--) {
      const cell = s.cells[at(r, c)]!;
      if (!cell.hole && cell.crate === 0 && !(cell.chain && cell.p)) open.push(at(r, c));
    }
    const pieces = open.flatMap(i => (s.cells[i]!.p ? [s.cells[i]!.p!] : []));
    open.forEach((i, k) => {
      const p = pieces[k];
      s.cells[i]!.p = p ?? { id: s.nextId++, c: rollInt(s, s.colors), s: 0 };
      if (!p) fresh.push(i);
    });
  }
  return { t: 'fall', fresh, board: boardOf(s) };
}

/** 打乱到没有现成的三连、而且有步可走 */
function shuffleUntilPlayable(s: Match3State): void {
  const free = s.cells.flatMap((c, i) => (movable(c) ? [i] : []));
  for (let round = 0; round < 200; round++) {
    for (let k = free.length - 1; k > 0; k--) swapPieces(s.cells, free[k]!, free[rollInt(s, k + 1)]!);
    if (runs(s.cells).length === 0 && findMoves(s).length > 0) return;
    // 打乱很多次都不行（图案太偏），换掉几个的颜色
    if (round % 20 === 19) for (const i of free) if (s.cells[i]!.p!.s === 0) s.cells[i]!.p!.c = rollInt(s, s.colors);
  }
}

export interface Match3Setup {
  colors: number;
  moves: number;
  goals: readonly { kind: GoalKind; color?: number; target: number }[];
  /** 8 行，每行 8 个字：. 普通，# 洞，1/2 冰，x/X 一层、两层木箱，c 锁住，o 冰上又锁住 */
  map: readonly string[];
}

export function createMatch3(setup: Match3Setup, seed: number): Match3State {
  const s: Match3State = {
    rng: seed, cells: [], colors: setup.colors, moves: setup.moves, score: 0, goals: setup.goals.map(g => ({ ...g, have: 0 })), nextId: 1, ended: null,
  };
  for (const ch of setup.map.join('')) {
    s.cells.push({ hole: ch === '#', ice: ch === '1' || ch === 'o' ? 1 : ch === '2' ? 2 : 0, crate: ch === 'x' ? 1 : ch === 'X' ? 2 : 0, chain: ch === 'c' || ch === 'o', p: null });
  }
  s.cells.forEach((cell, i) => {
    if (cell.hole || cell.crate > 0) return;
    const banned = new Set<number>();
    const [r, c] = [rowOf(i), colOf(i)];
    if (c >= 2 && s.cells[i - 1]!.p?.c === s.cells[i - 2]!.p?.c) banned.add(s.cells[i - 1]!.p?.c ?? -1);
    if (r >= 2 && s.cells[i - SIZE]!.p?.c === s.cells[i - 2 * SIZE]!.p?.c) banned.add(s.cells[i - SIZE]!.p?.c ?? -1);
    const options = Array.from({ length: s.colors }, (_, k) => k).filter(k => !banned.has(k));
    cell.p = { id: s.nextId++, c: rollOne(s, options), s: 0 };
  });
  if (findMoves(s).length === 0) shuffleUntilPlayable(s);
  return s;
}

/** 走一步。换不成的只返回一个弹回去的动画，不扣步数 */
export function playMove(s: Match3State, a: number, b: number): Step[] {
  if (s.ended) return [];
  const ca = s.cells[a];
  const cb = s.cells[b];
  if (!ca || !cb || !movable(ca) || !movable(cb) || !neighbours(a).includes(b)) return [];
  if (!canSwap(s, a, b)) return [{ t: 'swap', a, b, ok: false, board: boardOf(s) }];
  const combo = isCombo(ca.p!, cb.p!);
  swapPieces(s.cells, a, b);
  s.moves -= 1;
  const steps: Step[] = [{ t: 'swap', a, b, ok: true, board: boardOf(s) }];
  let chain = 1;
  let clear = combo ? comboClear(s, a, b) : matchClear(s, chain, [b, a]);
  while (clear) {
    steps.push(clear, fall(s));
    chain += 1;
    clear = matchClear(s, chain, []);
  }
  if (s.goals.every(goalDone)) s.ended = 'won';
  else if (s.moves <= 0) s.ended = 'lost';
  else if (findMoves(s).length === 0) {
    shuffleUntilPlayable(s);
    steps.push({ t: 'shuffle', board: boardOf(s) });
  }
  return steps;
}

/** 剩下的步数占一开始的几成，决定星数 */
export function match3Stars(s: Match3State, totalMoves: number): number {
  if (s.ended !== 'won') return 0;
  const left = s.moves / totalMoves;
  return left >= 0.3 ? 3 : left >= 0.12 ? 2 : 1;
}

export const MOVE_BONUS = 60;

export function match3Score(s: Match3State): number {
  return s.score + (s.ended === 'won' ? s.moves * MOVE_BONUS : 0);
}

/** 目标完成了几成，0 到 1 */
export function match3Progress(s: Match3State): number {
  return s.goals.reduce((sum, g) => sum + g.have / g.target, 0) / s.goals.length;
}

/** 自动玩家：每一步都在副本上试走，挑离目标最近的。副本换了随机数，不会偷看后面掉什么 */
export function botMove(s: Match3State, look = 99): [number, number] | null {
  let moves = findMoves(s);
  if (moves.length === 0) return null;
  if (moves.length > look) {
    const from = rollInt({ rng: s.rng ^ 0x9e3779b9 }, moves.length);
    moves = Array.from({ length: look }, (_, k) => moves[(from + k * Math.ceil(moves.length / look)) % moves.length]!);
  }
  const layers = Math.max(1, s.cells.reduce((sum, c) => sum + c.ice + c.crate + (c.chain ? 1 : 0), 0));
  let best = moves[0]!;
  let bestValue = -Infinity;
  for (const m of moves) {
    const t = cloneMatch3(s);
    t.rng = (t.rng ^ 0x2545f491) >>> 0;
    playMove(t, m[0], m[1]);
    let value = (t.score - s.score) * 0.01;
    t.goals.forEach((g, k) => {
      value += ((g.have - s.goals[k]!.have) / g.target) * 300;
    });
    for (const c of t.cells) {
      if (c.p && c.p.s > 0) value += [0, 2.5, 2.5, 4, 8][c.p.s]!;
      value -= ((c.ice + c.crate + (c.chain ? 1 : 0)) / layers) * 200;
    }
    if (value > bestValue) {
      bestValue = value;
      best = m;
    }
  }
  return best;
}
