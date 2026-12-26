import type { BreedId } from '../../content/pets';
import { roll, starsFor, type Seeded } from '../random';

/** 合成大萌宠：两只一样的碰到就合成大一号。圆形物理、固定步长，同样的操作得到同样的结果 */
export const TIERS: readonly { breed: BreedId; r: number; name: string }[] = [
  { breed: 'hamster', r: 17, name: '仓鼠' },
  { breed: 'hedgehog', r: 23, name: '刺猬' },
  { breed: 'rabbit', r: 30, name: '兔子' },
  { breed: 'duck', r: 37, name: '柯尔鸭' },
  { breed: 'penguin', r: 45, name: '企鹅' },
  { breed: 'shiba', r: 54, name: '柴犬' },
  { breed: 'corgi', r: 64, name: '柯基' },
  { breed: 'otter', r: 75, name: '海獭' },
  { breed: 'capybara', r: 87, name: '水豚' },
  { breed: 'panda', r: 100, name: '大熊猫' },
];

export const FIELD = { w: 360, h: 500, line: 90, dropY: 48 } as const;
export const STEP = 1 / 60;
export const STAR_MARKS = [900, 1600, 2400] as const;
/** 合出第 i 级得的分；两只大熊猫碰到一起会一起升天，另外算 */
const POINTS = [0, 3, 6, 10, 15, 21, 28, 36, 45, 55] as const;
const ASCEND_POINTS = 120;
/** 掉下来的只有最小的 5 级，越小越常见 */
const DROP_WEIGHTS = [0.3, 0.27, 0.2, 0.14, 0.09] as const;
const GRAVITY = 1500;
const SUBSTEPS = 6;
const MAX_SPEED = 1100;
const DROP_WAIT = 0.5;
const COMBO_WINDOW = 0.9;
/** 堆过线超过这么久就结束 */
export const OVER_LIMIT = 2;

export interface Body {
  id: number;
  tier: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** 转过的角度 */
  a: number;
  /** 现在的半径：刚合出来时从小长到大，免得把旁边的弹飞 */
  r: number;
  age: number;
}

export interface MergeEvent {
  x: number;
  y: number;
  /** 合出来的那一级；-1 是两只大熊猫升天 */
  tier: number;
  points: number;
  combo: number;
}

export interface MergeState extends Seeded {
  bodies: Body[];
  aim: number;
  hold: number;
  next: number;
  /** 还要等多久才能放下一只 */
  wait: number;
  score: number;
  combo: number;
  comboLeft: number;
  best: number;
  over: number;
  ended: boolean;
  time: number;
  drops: number;
  nextId: number;
  /** 上次取走之后发生的合成，界面画特效用 */
  events: MergeEvent[];
}

function drawTier(s: Seeded): number {
  let r = roll(s);
  for (let i = 0; i < DROP_WEIGHTS.length; i++) {
    r -= DROP_WEIGHTS[i]!;
    if (r < 0) return i;
  }
  return 0;
}

export function createMerge(seed: number): MergeState {
  const s: MergeState = {
    rng: seed, bodies: [], aim: FIELD.w / 2, hold: 0, next: 0, wait: 0, score: 0, combo: 0, comboLeft: 0, best: 0, over: 0, ended: false,
    time: 0, drops: 0, nextId: 1, events: [],
  };
  s.next = drawTier(s);
  return s;
}

const clampX = (x: number, r: number): number => Math.min(FIELD.w - r, Math.max(r, x));

export function aimAt(s: MergeState, x: number): void {
  s.aim = clampX(x, TIERS[s.hold]!.r);
}

/** 松手：放下手里这一只。还没到时间或已经结束时什么都不做 */
export function drop(s: MergeState): boolean {
  if (s.ended || s.wait > 0) return false;
  const { r } = TIERS[s.hold]!;
  // 正好对齐会叠成一根柱子不倒，加一点点偏移
  const jitter = (roll(s) - 0.5) * 0.6;
  s.bodies.push({ id: s.nextId++, tier: s.hold, x: clampX(s.aim + jitter, r), y: FIELD.dropY, vx: 0, vy: 120, a: 0, r, age: 0 });
  s.hold = s.next;
  s.next = drawTier(s);
  s.aim = clampX(s.aim, TIERS[s.hold]!.r);
  s.wait = DROP_WAIT;
  s.drops += 1;
  return true;
}

function merge(s: MergeState, a: Body, b: Body): void {
  const wa = a.r * a.r;
  const wb = b.r * b.r;
  const x = (a.x * wa + b.x * wb) / (wa + wb);
  const y = (a.y * wa + b.y * wb) / (wa + wb);
  s.bodies = s.bodies.filter(o => o !== a && o !== b);
  s.combo = s.comboLeft > 0 ? s.combo + 1 : 1;
  s.comboLeft = COMBO_WINDOW;
  const last = a.tier === TIERS.length - 1;
  const base = last ? ASCEND_POINTS : POINTS[a.tier + 1]!;
  const points = Math.round(base * (1 + 0.2 * Math.min(5, s.combo - 1)));
  s.score += points;
  s.events.push({ x, y, tier: last ? -1 : a.tier + 1, points, combo: s.combo });
  if (last) return;
  const tier = a.tier + 1;
  s.best = Math.max(s.best, tier);
  s.bodies.push({ id: s.nextId++, tier, x, y, vx: (a.vx + b.vx) / 2, vy: (a.vy + b.vy) / 2, a: a.a, r: a.r, age: 0 });
}

function solveWalls(b: Body): boolean {
  const floor = FIELD.h - b.r;
  let hit = false;
  if (b.x < b.r) b.x = b.r;
  else if (b.x > FIELD.w - b.r) b.x = FIELD.w - b.r;
  if (b.y > floor) {
    b.y = floor;
    hit = true;
  }
  return hit;
}

/** 走一步（STEP 秒） */
export function stepMerge(s: MergeState): void {
  if (s.ended) return;
  s.time += STEP;
  s.wait = Math.max(0, s.wait - STEP);
  s.comboLeft = Math.max(0, s.comboLeft - STEP);
  const h = STEP / SUBSTEPS;
  for (let k = 0; k < SUBSTEPS; k++) {
    const { bodies } = s;
    const from = bodies.map(b => ({ x: b.x, y: b.y }));
    const touching = new Set<Body>();
    for (const b of bodies) {
      b.age += h;
      const full = TIERS[b.tier]!.r;
      if (b.r < full) b.r = Math.min(full, b.r + full * h * 3);
      b.vy += GRAVITY * h;
      b.x += b.vx * h;
      b.y += b.vy * h;
      if (solveWalls(b)) touching.add(b);
    }
    let pair: [Body, Body] | null = null;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < bodies.length; i++) {
        const a = bodies[i]!;
        for (let j = i + 1; j < bodies.length; j++) {
          const b = bodies[j]!;
          const min = a.r + b.r;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          if (dx > min || dx < -min || dy > min || dy < -min) continue;
          const d2 = dx * dx + dy * dy;
          if (d2 >= min * min) continue;
          if (a.tier === b.tier && a.age > 0.05 && b.age > 0.05) {
            pair ??= [a, b];
            continue;
          }
          const d = Math.sqrt(d2) || 0.001;
          const push = min - d;
          const wa = a.r * a.r;
          const wb = b.r * b.r;
          const nx = dx / d;
          const ny = dy / d;
          const ka = (push * wb) / (wa + wb);
          const kb = (push * wa) / (wa + wb);
          a.x -= nx * ka;
          a.y -= ny * ka;
          b.x += nx * kb;
          b.y += ny * kb;
          touching.add(a).add(b);
        }
      }
      for (const b of bodies) if (solveWalls(b)) touching.add(b);
    }
    bodies.forEach((b, i) => {
      let vx = (b.x - from[i]!.x) / h;
      let vy = (b.y - from[i]!.y) / h;
      const touched = touching.has(b);
      if (touched) {
        // 挤开时推出来的速度不能留着，不然一堆里谁都停不下来
        vx *= 0.985;
        vy = Math.max(vy, -160);
        if (Math.abs(vx) < 3) vx = 0;
      }
      const speed = Math.hypot(vx, vy);
      const k2 = speed > MAX_SPEED ? MAX_SPEED / speed : 1;
      b.vx = vx * k2;
      b.vy = vy * k2;
      if (touched) b.a += (b.vx * h) / b.r;
    });
    if (pair) merge(s, pair[0], pair[1]);
  }
  const high = s.bodies.some(b => b.age > 1 && b.y - b.r < FIELD.line);
  s.over = high ? s.over + STEP : 0;
  if (s.over >= OVER_LIMIT) s.ended = true;
}

export function mergeStars(score: number): number {
  return starsFor(score, STAR_MARKS);
}

/** 在 x 处放下半径 r 的一只，大约会停在多高、先碰到谁 */
function landing(s: MergeState, x: number, r: number): { y: number; on: Body | null } {
  let y = FIELD.h - r;
  let on: Body | null = null;
  for (const b of s.bodies) {
    const dx = Math.abs(b.x - x);
    const min = b.r + r;
    if (dx >= min) continue;
    const top = b.y - Math.sqrt(min * min - dx * dx);
    if (top < y) {
      y = top;
      on = b;
    }
  }
  return { y, on };
}

/** 自动玩家：能合就合，不能合就放到低处、挨着大小接近的。定星级分数线和测试用 */
export function botAim(s: MergeState): number {
  const { r } = TIERS[s.hold]!;
  let best = FIELD.w / 2;
  let bestValue = -Infinity;
  for (let i = 0; i <= 30; i++) {
    const x = r + ((FIELD.w - 2 * r) * i) / 30;
    const { y, on } = landing(s, x, r);
    let value = y;
    if (on?.tier === s.hold) value += 400;
    else if (on) value -= Math.abs(on.tier - s.hold) * 22 + (on.tier < s.hold ? 60 : 0);
    if (on?.tier === s.hold + 1) value += 40;
    if (value > bestValue) {
      bestValue = value;
      best = x;
    }
  }
  return best;
}
