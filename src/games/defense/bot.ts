import { roll, type Seeded } from '../random';
import type { DefenseLevel } from './levels';
import { canPlace, createDefense, GUARDS, MICE, place, startWave, stepDefense, upgrade, upgradeCost, type DefenseState, type GuardId } from './logic';
import { COLS, pathPoints, ROWS } from './maps';

/** 一只守卫放在这里值多少：够得着的路越长、下一波越怕它，越值 */
function worth(s: DefenseState, kind: GuardId, tier: number, col: number, row: number): number {
  const def = GUARDS[kind];
  const range = def.range[tier - 1]!;
  if (kind === 'capybara') {
    const near = s.guards.filter(g => g.kind !== 'capybara' && Math.hypot(g.col - col, g.row - row) <= range);
    const calmed = near.filter(g => !s.guards.some(c => c.kind === 'capybara' && Math.hypot(c.col - g.col, c.row - g.row) <= range));
    return calmed.reduce((sum, g) => sum + worth(s, g.kind, g.tier, g.col, g.row), 0) * [0.3, 0.45, 0.6][tier - 1]!;
  }
  const reach = pathPoints(s.level.map).filter(p => Math.hypot(p.x - col, p.y - row) <= range).length;
  const mice = s.level.waves.slice(s.wave, s.wave + 2).flat();
  const total = mice.reduce((sum, g) => sum + MICE[g.kind].hp * g.count, 0) || 1;
  let damage = 0;
  for (const g of mice) {
    const mouse = MICE[g.kind];
    const each = kind === 'otter' ? Math.min(def.damage[tier - 1]!, mouse.hp * s.level.hp) : Math.max(2, def.damage[tier - 1]! - mouse.armor);
    const crowd = kind === 'hedgehog' || kind === 'shiba' ? (g.kind === 'swarm' ? 4 : g.kind === 'boss' ? 1 : 1.7) : 1;
    damage += ((each * crowd) / def.every) * ((mouse.hp * g.count) / total);
  }
  // 减速让别人多打一会儿；第一只最值
  if (kind === 'shiba') damage += s.guards.length > 1 && !s.guards.some(g => g.kind === 'shiba' && Math.hypot(g.col - col, g.row - row) < 3) ? 9 : 0;
  return damage * reach;
}

/** 把手上的币花掉：每次买最划算的一件，买不起就攒着 */
function shop(s: DefenseState, dice: Seeded, skill: number): void {
  for (let guard = 0; guard < 40; guard++) {
    let best: { rate: number; buy: () => void } | null = null;
    const offer = (rate: number, buy: () => void) => {
      const seen = rate * (1 - (1 - skill) * roll(dice));
      if (!best || seen > best.rate) best = { rate: seen, buy };
    };
    for (const kind of s.level.guards) {
      const cost = GUARDS[kind].cost[0];
      if (s.coins < cost) continue;
      for (let row = 0; row < ROWS; row++) {
        for (let col = 0; col < COLS; col++) {
          if (canPlace(s, col, row)) offer(worth(s, kind, 1, col, row) / cost, () => place(s, kind, col, row));
        }
      }
    }
    for (const g of s.guards) {
      const cost = upgradeCost(g);
      if (cost && s.coins >= cost) offer((worth(s, g.kind, g.tier + 1, g.col, g.row) - worth(s, g.kind, g.tier, g.col, g.row)) / cost, () => upgrade(s, g.id));
    }
    if (!best) return;
    (best as { buy: () => void }).buy();
  }
}

/** 自动玩家：两波之间和每隔几秒把币花在最划算的地方。证明每关能守住 */
export function playDefenseBot(level: number, seed: number, skill = 1, spec?: DefenseLevel): DefenseState {
  const s = createDefense(level, seed, spec);
  const dice: Seeded = { rng: seed ^ 0x1b873593 };
  let ticks = 0;
  while (!s.ended) {
    if (!s.running) {
      shop(s, dice, skill);
      startWave(s);
    } else if (++ticks % 150 === 0) shop(s, dice, skill);
    stepDefense(s);
    s.events = [];
  }
  return s;
}
