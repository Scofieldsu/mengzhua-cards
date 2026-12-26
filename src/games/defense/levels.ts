import { LEVEL_COUNT } from '../../config/park';
import { rollOne, shuffled, type Seeded } from '../random';
import type { GuardId, MouseId } from './logic';
import { MAPS } from './maps';
import tuned from './tuned.json';

export interface WaveGroup {
  kind: MouseId;
  count: number;
}

export interface DefenseLevel {
  map: number;
  guards: GuardId[];
  /** 开局的币 */
  coins: number;
  waves: WaveGroup[][];
  /** 老鼠血量的倍数，由自动玩家试出来（tuned.json） */
  hp: number;
  /** 每过一波血量再多几成 */
  growth: number;
}

/** 从第几关开始能用、开始出现 */
export const GUARD_DEBUT: readonly [from: number, id: GuardId][] = [[1, 'orange'], [1, 'penguin'], [3, 'shiba'], [5, 'hedgehog'], [8, 'otter'], [12, 'capybara']];
export const MOUSE_DEBUT: readonly [from: number, id: MouseId][] = [[1, 'normal'], [2, 'fast'], [5, 'swarm'], [8, 'armor'], [10, 'boss']];

/** 第 n 关的地图和每一波来什么，由关卡号决定 */
export function planDefense(n: number): Omit<DefenseLevel, 'hp'> {
  const s: Seeded = { rng: n * 6101 };
  const kinds = MOUSE_DEBUT.filter(([from, id]) => n >= from && id !== 'boss').map(([, id]) => id);
  const debut = MOUSE_DEBUT.find(([from]) => from === n)?.[1];
  const count = Math.min(7, 3 + Math.floor((n + 1) / 5));
  const waves = Array.from({ length: count }, (_, w): WaveGroup[] => {
    const size = 6 + w * 1.6 + n * 0.12;
    const first = w === 0 ? 'normal' : w === 1 && debut && debut !== 'boss' ? debut : rollOne(s, kinds);
    const others = shuffled(s, kinds.filter(k => k !== first));
    const groups: WaveGroup[] = [{ kind: first, count: amount(first, others.length > 0 && w > 1 ? size * 0.6 : size) }];
    if (w > 1 && others[0]) groups.push({ kind: others[0], count: amount(others[0], size * 0.5) });
    if (w > 3 && others[1]) groups.push({ kind: others[1], count: amount(others[1], size * 0.35) });
    return groups;
  });
  // 每 5 关最后一波来鼠王，从第 10 关开始；第 30 关来两只
  if (n % 5 === 0 && n >= 10) waves.at(-1)!.push({ kind: 'boss', count: n === 30 ? 2 : 1 });
  return {
    map: (n - 1) % MAPS.length,
    guards: GUARD_DEBUT.filter(([from]) => n >= from).map(([, id]) => id),
    coins: 140 + Math.min(60, n * 4),
    waves,
    growth: 0.16,
  };
}

function amount(kind: MouseId, size: number): number {
  const rate = kind === 'swarm' ? 2.4 : kind === 'armor' ? 0.6 : 1;
  return Math.max(2, Math.round(size * rate));
}

export function defenseLevel(n: number): DefenseLevel {
  return { ...planDefense(n), hp: tuned[n - 1]! };
}

export const DEFENSE_LEVELS: readonly DefenseLevel[] = Array.from({ length: LEVEL_COUNT.defense }, (_, i) => defenseLevel(i + 1));
