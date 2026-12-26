/** 随机数的状态放在局面里，局面就能整个复制：自动玩家要在副本上试走 */
export interface Seeded {
  rng: number;
}

/** 0 到 1 之间的下一个随机数（和 engine/rng 的 mulberry32 同一个算法） */
export function roll(s: Seeded): number {
  s.rng = (s.rng + 0x6d2b79f5) >>> 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function rollInt(s: Seeded, n: number): number {
  return Math.floor(roll(s) * n);
}

export function rollOne<T>(s: Seeded, list: readonly T[]): T {
  return list[rollInt(s, list.length)]!;
}

export function shuffled<T>(s: Seeded, list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rollInt(s, i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** 分数达到几颗星：marks 从低到高三个分数 */
export function starsFor(score: number, marks: readonly [number, number, number]): number {
  return marks.filter(m => score >= m).length;
}
