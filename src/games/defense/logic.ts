import { roll, type Seeded } from '../random';
import { defenseLevel, type DefenseLevel } from './levels';
import { cellKey, COLS, pathCells, pointAt, routeLength, ROWS, type Point } from './maps';

/** 守护小鱼干：老鼠沿路来偷，空地上放宠物拦。距离单位是格，时间单位是秒 */
export const STEP = 1 / 30;
export const FISH = 10;

export type GuardId = 'orange' | 'penguin' | 'shiba' | 'hedgehog' | 'otter' | 'capybara';

export interface GuardDef {
  name: string;
  text: string;
  /** 放下、升到 2 级、升到 3 级各要多少 */
  cost: readonly [number, number, number];
  range: readonly [number, number, number];
  damage: readonly [number, number, number];
  /** 几秒打一次 */
  every: number;
}

export const GUARDS: Record<GuardId, GuardDef> = {
  orange: { name: '橘猫', text: '离得近，打得快', cost: [50, 45, 80], range: [1.5, 1.6, 1.8], damage: [10, 18, 32], every: 0.55 },
  penguin: { name: '企鹅', text: '扔冰球，打得远', cost: [70, 60, 100], range: [2.9, 3.2, 3.6], damage: [15, 27, 47], every: 1 },
  shiba: { name: '柴犬', text: '吼一声，附近的老鼠都变慢', cost: [60, 50, 85], range: [1.8, 2.1, 2.4], damage: [3, 6, 11], every: 1.5 },
  hedgehog: { name: '刺猬', text: '扎一圈，专治一大群', cost: [80, 70, 115], range: [1.5, 1.6, 1.8], damage: [12, 21, 37], every: 1.1 },
  otter: { name: '海獭', text: '扔贝壳，硬壳也砸得动', cost: [90, 80, 130], range: [2.3, 2.5, 2.8], damage: [38, 68, 118], every: 1.9 },
  capybara: { name: '水豚', text: '自己不打，旁边的伙伴打得更快', cost: [80, 60, 90], range: [1.5, 1.5, 1.5], damage: [0, 0, 0], every: 1 },
};

/** 水豚三个等级让旁边快多少；几只叠在一起只算最好的 */
export const CALM = [0.3, 0.45, 0.6] as const;
/** 柴犬三个等级让老鼠慢多少，管 1.6 秒 */
const SLOW = [0.35, 0.45, 0.55] as const;
const SLOW_SECONDS = 1.6;

export type MouseId = 'normal' | 'fast' | 'armor' | 'swarm' | 'boss';

export interface MouseDef {
  name: string;
  text: string;
  hp: number;
  /** 每秒走几格 */
  speed: number;
  /** 每一下少掉多少血；海獭的贝壳不管这个 */
  armor: number;
  coins: number;
  /** 到终点偷几条 */
  steals: number;
}

export const MICE: Record<MouseId, MouseDef> = {
  normal: { name: '小灰鼠', text: '普普通通', hp: 46, speed: 1, armor: 0, coins: 7, steals: 1 },
  fast: { name: '快腿鼠', text: '跑得快，血少', hp: 30, speed: 1.75, armor: 0, coins: 7, steals: 1 },
  armor: { name: '硬壳鼠', text: '戴着核桃壳，轻轻打没用', hp: 78, speed: 0.8, armor: 7, coins: 12, steals: 1 },
  swarm: { name: '一窝小鼠', text: '一来一大群', hp: 17, speed: 1.2, armor: 0, coins: 3, steals: 1 },
  boss: { name: '鼠王', text: '又壮又慢，一次偷三条', hp: 620, speed: 0.55, armor: 3, coins: 60, steals: 3 },
};

export interface Guard {
  id: number;
  kind: GuardId;
  col: number;
  row: number;
  /** 1 到 3 */
  tier: number;
  /** 还要几秒才能再打 */
  wait: number;
  spent: number;
}

export interface Mouse {
  id: number;
  kind: MouseId;
  hp: number;
  maxHp: number;
  /** 沿路走了几格 */
  at: number;
  slow: number;
  slowLeft: number;
}

export type DefenseEvent =
  | { kind: 'shot'; guard: Guard; to: Point | null; targets: number }
  | { kind: 'pop'; mouse: MouseId; at: Point; coins: number }
  | { kind: 'steal'; count: number }
  | { kind: 'waveEnd'; bonus: number };

export interface DefenseState extends Seeded {
  level: DefenseLevel;
  guards: Guard[];
  mice: Mouse[];
  coins: number;
  fish: number;
  /** 打完了几波 */
  wave: number;
  running: boolean;
  /** 这一波还没出来的：第几秒出、是哪种 */
  queue: { at: number; kind: MouseId }[];
  clock: number;
  nextId: number;
  popped: number;
  events: DefenseEvent[];
  ended: 'won' | 'lost' | null;
}

export function createDefense(level: number, seed: number, spec: DefenseLevel = defenseLevel(level)): DefenseState {
  return {
    rng: seed, level: spec, guards: [], mice: [], coins: spec.coins, fish: FISH, wave: 0, running: false,
    queue: [], clock: 0, nextId: 1, popped: 0, events: [], ended: null,
  };
}

export function canPlace(s: DefenseState, col: number, row: number): boolean {
  if (col < 0 || row < 0 || col >= COLS || row >= ROWS) return false;
  return !pathCells(s.level.map).has(cellKey(col, row)) && !s.guards.some(g => g.col === col && g.row === row);
}

export function place(s: DefenseState, kind: GuardId, col: number, row: number): Guard | null {
  const cost = GUARDS[kind].cost[0];
  if (s.ended || !s.level.guards.includes(kind) || s.coins < cost || !canPlace(s, col, row)) return null;
  s.coins -= cost;
  const guard: Guard = { id: s.nextId++, kind, col, row, tier: 1, wait: 0, spent: cost };
  s.guards.push(guard);
  return guard;
}

/** 升级要多少币；满级是 null */
export function upgradeCost(g: Guard): number | null {
  return g.tier >= 3 ? null : GUARDS[g.kind].cost[g.tier]!;
}

export function upgrade(s: DefenseState, id: number): boolean {
  const g = s.guards.find(x => x.id === id);
  const cost = g && upgradeCost(g);
  if (s.ended || !g || !cost || s.coins < cost) return false;
  s.coins -= cost;
  g.tier += 1;
  g.spent += cost;
  return true;
}

/** 收回能退多少：两波之间全退，打的时候退七成 */
export function refundOf(s: DefenseState, g: Guard): number {
  return s.running ? Math.floor(g.spent * 0.7) : g.spent;
}

export function recall(s: DefenseState, id: number): boolean {
  const i = s.guards.findIndex(x => x.id === id);
  if (s.ended || i < 0) return false;
  s.coins += refundOf(s, s.guards[i]!);
  s.guards.splice(i, 1);
  return true;
}

export function startWave(s: DefenseState): boolean {
  const wave = s.level.waves[s.wave];
  if (s.ended || s.running || !wave) return false;
  s.running = true;
  s.clock = 0;
  let at = 0;
  s.queue = wave.flatMap(({ kind, count }) => {
    const gap = kind === 'swarm' ? 0.32 : kind === 'fast' ? 0.75 : kind === 'boss' ? 2 : 1.05;
    const list = Array.from({ length: count }, (_, i) => ({ at: at + i * gap, kind }));
    at += count * gap + 1.6;
    return list;
  });
  return true;
}

const calmOf = (s: DefenseState, g: Guard): number => {
  let best = 0;
  for (const c of s.guards) {
    if (c.kind === 'capybara' && c !== g && Math.hypot(c.col - g.col, c.row - g.row) <= GUARDS.capybara.range[0]) best = Math.max(best, CALM[c.tier - 1]!);
  }
  return best;
};

function hit(s: DefenseState, m: Mouse, damage: number, pierce: boolean): void {
  if (m.hp <= 0) return;
  const { armor, coins } = MICE[m.kind];
  m.hp -= pierce ? damage : Math.max(2, damage - armor);
  if (m.hp > 0) return;
  s.coins += coins;
  s.popped += 1;
  s.events.push({ kind: 'pop', mouse: m.kind, at: pointAt(s.level.map, m.at), coins });
}

function shoot(s: DefenseState, g: Guard): void {
  const def = GUARDS[g.kind];
  const range = def.range[g.tier - 1]!;
  const near = s.mice.filter(m => {
    const p = pointAt(s.level.map, m.at);
    return m.hp > 0 && Math.hypot(p.x - g.col, p.y - g.row) <= range;
  });
  if (near.length === 0) return;
  g.wait = def.every / (1 + calmOf(s, g));
  const damage = def.damage[g.tier - 1]!;
  if (g.kind === 'shiba' || g.kind === 'hedgehog') {
    for (const m of near) {
      if (g.kind === 'shiba') {
        m.slow = m.slowLeft > 0 ? Math.max(m.slow, SLOW[g.tier - 1]!) : SLOW[g.tier - 1]!;
        m.slowLeft = SLOW_SECONDS;
      }
      hit(s, m, damage, false);
    }
    s.events.push({ kind: 'shot', guard: g, to: null, targets: near.length });
    return;
  }
  // 打走得最远的；海獭先砸带壳的
  const score = (m: Mouse): number => m.at + (g.kind === 'otter' && MICE[m.kind].armor > 0 ? 100 : 0);
  const target = near.reduce((a, b) => (score(b) > score(a) ? b : a));
  const to = pointAt(s.level.map, target.at);
  hit(s, target, damage, g.kind === 'otter');
  s.events.push({ kind: 'shot', guard: g, to, targets: 1 });
}

/** 走一小步（STEP 秒）。两波之间不动 */
export function stepDefense(s: DefenseState): void {
  if (s.ended || !s.running) return;
  s.clock += STEP;
  while (s.queue[0] && s.queue[0].at <= s.clock) {
    const { kind } = s.queue.shift()!;
    const hp = Math.round(MICE[kind].hp * s.level.hp * (1 + s.wave * s.level.growth));
    // 错开一点点，一窝小鼠不会叠成一只
    s.mice.push({ id: s.nextId++, kind, hp, maxHp: hp, at: -0.3 * roll(s), slow: 0, slowLeft: 0 });
  }
  const end = routeLength(s.level.map);
  for (const m of s.mice) {
    if (m.slowLeft > 0) m.slowLeft -= STEP;
    m.at += MICE[m.kind].speed * (m.slowLeft > 0 ? 1 - m.slow : 1) * STEP;
    if (m.at < end) continue;
    const count = Math.min(s.fish, MICE[m.kind].steals);
    m.hp = 0;
    s.fish -= count;
    s.events.push({ kind: 'steal', count });
  }
  for (const g of s.guards) {
    if (g.kind === 'capybara') continue;
    g.wait -= STEP;
    if (g.wait <= 0) shoot(s, g);
  }
  s.mice = s.mice.filter(m => m.hp > 0);
  if (s.fish <= 0) s.ended = 'lost';
  else if (s.queue.length === 0 && s.mice.length === 0) {
    s.running = false;
    s.wave += 1;
    if (s.wave >= s.level.waves.length) s.ended = 'won';
    else {
      const bonus = 20 + s.wave * 5;
      s.coins += bonus;
      s.events.push({ kind: 'waveEnd', bonus });
    }
  }
}

export function defenseStars(s: DefenseState): number {
  return s.ended !== 'won' ? 0 : s.fish >= 9 ? 3 : s.fish >= 5 ? 2 : 1;
}

export function defenseProgress(s: DefenseState): number {
  return s.ended === 'won' ? 1 : s.wave / s.level.waves.length;
}

export function defenseScore(s: DefenseState): number {
  return s.wave * 50 + s.popped * 5 + (s.ended === 'won' ? s.fish * 50 : 0);
}
