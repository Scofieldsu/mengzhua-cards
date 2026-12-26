import { roll, starsFor, type Seeded } from '../random';

/** 接零食大作战：60 秒，拖动宠物接零食，躲开辣椒和闹钟 */
export const FIELD = { w: 360, h: 520, petY: 452 } as const;
export const STEP = 1 / 60;
export const ROUND_SECONDS = 60;
export const FEVER_AT = 10;
export const FEVER_SECONDS = 5;
export const STAR_MARKS = [900, 1600, 2300] as const;
const CHILI_PENALTY = 3;
const SLOW_SECONDS = 1.8;
const REACH = { x: 40, y: 30 } as const;
const PET_SPEED = 760;

export type SnackKind = 'fish' | 'stick' | 'freeze-dried' | 'can' | 'gold';
export type ItemKind = SnackKind | 'chili' | 'clock';

export const SNACK_POINTS: Record<SnackKind, number> = { fish: 10, stick: 14, 'freeze-dried': 18, can: 25, gold: 60 };
const SNACK_WEIGHTS: readonly [SnackKind, number][] = [['fish', 0.42], ['stick', 0.27], ['freeze-dried', 0.18], ['can', 0.1], ['gold', 0.03]];

export interface Falling {
  id: number;
  kind: ItemKind;
  x: number;
  y: number;
  v: number;
  spin: number;
}

export interface CatchEvent {
  kind: ItemKind | 'fever';
  x: number;
  y: number;
  points: number;
}

export interface CatchState extends Seeded {
  left: number;
  played: number;
  score: number;
  /** 连着接到几个；到 FEVER_AT 进狂欢，狂欢期间不累计 */
  combo: number;
  bestCombo: number;
  fever: number;
  slow: number;
  x: number;
  target: number;
  items: Falling[];
  spawnIn: number;
  caught: number;
  ended: boolean;
  nextId: number;
  events: CatchEvent[];
}

export function createCatch(seed: number): CatchState {
  return {
    rng: seed, left: ROUND_SECONDS, played: 0, score: 0, combo: 0, bestCombo: 0, fever: 0, slow: 0, x: FIELD.w / 2, target: FIELD.w / 2,
    items: [], spawnIn: 0.4, caught: 0, ended: false, nextId: 1, events: [],
  };
}

export function moveTo(s: CatchState, x: number): void {
  s.target = Math.min(FIELD.w - 26, Math.max(26, x));
}

function drawKind(s: CatchState, hard: number): ItemKind {
  if (s.fever <= 0 && roll(s) < 0.16 + 0.16 * hard) return roll(s) < 0.6 ? 'chili' : 'clock';
  let r = roll(s);
  for (const [kind, w] of SNACK_WEIGHTS) {
    r -= w;
    if (r < 0) return kind;
  }
  return 'fish';
}

export function stepCatch(s: CatchState): void {
  if (s.ended) return;
  s.played += STEP;
  s.left -= STEP;
  s.fever = Math.max(0, s.fever - STEP);
  s.slow = Math.max(0, s.slow - STEP);
  /** 0 → 1，越到后面掉得越快越密 */
  const hard = Math.min(1, s.played / ROUND_SECONDS);

  const speed = (s.slow > 0 ? 0.35 : 1) * PET_SPEED * STEP;
  s.x += Math.min(speed, Math.max(-speed, s.target - s.x));

  s.spawnIn -= STEP;
  if (s.spawnIn <= 0) {
    const kind = drawKind(s, hard);
    s.items.push({ id: s.nextId++, kind, x: 26 + roll(s) * (FIELD.w - 52), y: -24, v: (150 + 150 * hard) * (0.85 + 0.35 * roll(s)), spin: roll(s) * 2 - 1 });
    s.spawnIn = s.fever > 0 ? 0.2 : 0.62 - 0.26 * hard;
  }

  const kept: Falling[] = [];
  for (const it of s.items) {
    it.y += it.v * STEP;
    const caught = Math.abs(it.x - s.x) < REACH.x && Math.abs(it.y - FIELD.petY) < REACH.y;
    if (!caught) {
      if (it.y < FIELD.h + 30) kept.push(it);
      continue;
    }
    if (it.kind === 'chili' || it.kind === 'clock') {
      s.combo = 0;
      if (it.kind === 'chili') s.left -= CHILI_PENALTY;
      else s.slow = SLOW_SECONDS;
      s.events.push({ kind: it.kind, x: it.x, y: it.y, points: 0 });
      continue;
    }
    const points = SNACK_POINTS[it.kind] * (s.fever > 0 ? 2 : 1);
    s.score += points;
    s.caught += 1;
    s.events.push({ kind: it.kind, x: it.x, y: it.y, points });
    if (s.fever > 0) continue;
    s.combo += 1;
    s.bestCombo = Math.max(s.bestCombo, s.combo);
    if (s.combo % FEVER_AT === 0) {
      s.fever = FEVER_SECONDS;
      // 天上的辣椒和闹钟变没，狂欢时间放心接
      for (let i = kept.length - 1; i >= 0; i--) if (kept[i]!.kind === 'chili' || kept[i]!.kind === 'clock') kept.splice(i, 1);
      s.events.push({ kind: 'fever', x: s.x, y: FIELD.petY, points: 0 });
    }
  }
  s.items = s.fever > 0 ? kept.filter(it => it.kind !== 'chili' && it.kind !== 'clock') : kept;
  if (s.left <= 0) {
    s.left = 0;
    s.ended = true;
  }
}

export function catchStars(score: number): number {
  return starsFor(score, STAR_MARKS);
}

/** 自动玩家：去接赶得上的里面最值的，路上有辣椒就先让开。skill 0–1，越低反应越慢 */
export function botTarget(s: CatchState, skill = 1): number {
  const reach = PET_SPEED * (s.slow > 0 ? 0.35 : 1) * (0.35 + 0.65 * skill);
  const danger = s.items.filter(it => (it.kind === 'chili' || it.kind === 'clock') && it.y > FIELD.petY - 150 && it.y < FIELD.petY + 30);
  const safe = (x: number) => danger.every(d => Math.abs(d.x - x) > REACH.x + 8);
  let best = s.x;
  let bestValue = -1;
  for (const it of s.items) {
    if (it.kind === 'chili' || it.kind === 'clock' || it.y > FIELD.petY + REACH.y) continue;
    const time = Math.max(0, (FIELD.petY - it.y) / it.v);
    if (Math.abs(it.x - s.x) > reach * time + REACH.x || !safe(it.x)) continue;
    const value = SNACK_POINTS[it.kind] / (0.35 + time);
    if (value > bestValue) {
      bestValue = value;
      best = it.x;
    }
  }
  if (safe(best)) return best;
  const near = danger.reduce((a, b) => (Math.abs(a.x - s.x) < Math.abs(b.x - s.x) ? a : b));
  const away = near.x + (s.x >= near.x ? 1 : -1) * (REACH.x + 14);
  return away < 26 || away > FIELD.w - 26 ? near.x - (away - near.x) : away;
}
