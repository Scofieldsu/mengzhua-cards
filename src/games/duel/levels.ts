import { LEVEL_COUNT } from '../../config/park';
import { rollOne, shuffled, type Seeded } from '../random';
import type { FoeId } from './roster';
import tuned from './tuned.json';

export interface DuelLevel {
  foes: { id: FoeId; boss: boolean }[];
  /** 血量和攻击乘几倍，由自动玩家试出来（tuned.json） */
  hp: number;
  atk: number;
}

/** 从第几关开始出现 */
const DEBUT: readonly [from: number, id: FoeId][] = [[1, 'dust'], [3, 'cucumber'], [6, 'yarnball'], [11, 'vacuum'], [15, 'clock'], [21, 'shower']];
const BOSSES: Record<number, FoeId> = { 10: 'dust', 20: 'cucumber', 30: 'vacuum', 40: 'yarnball' };

/** 第 n 关上场的敌人，由关卡号决定。新敌人第一次出现时一定在场 */
export function duelFoes(n: number): DuelLevel['foes'] {
  const s: Seeded = { rng: n * 7919 };
  const known = DEBUT.filter(([from]) => n >= from).map(([, id]) => id);
  const boss = BOSSES[n];
  if (boss) {
    const helpers = shuffled(s, known.filter(id => id !== boss)).slice(0, n === 10 ? 1 : 2);
    const list: DuelLevel['foes'] = helpers.map(id => ({ id, boss: false }));
    list.splice(1, 0, { id: boss, boss: true });
    return list;
  }
  const count = n <= 2 ? 2 : n <= 5 ? 2 + (n % 2) : 3;
  const debut = DEBUT.find(([from]) => from === n)?.[1];
  const list: FoeId[] = debut ? [debut] : [];
  while (list.length < count) {
    const id = rollOne(s, known);
    // 三个一样的太单调；闹钟和花洒一场最多一个，不然拖得太久
    const same = list.filter(x => x === id).length;
    if (same >= 2 || (same >= 1 && known.length > 1 && (id === 'clock' || id === 'shower'))) {
      if (known.length > 1) continue;
    }
    list.push(id);
  }
  return list.map(id => ({ id, boss: false }));
}

export function duelLevel(n: number): DuelLevel {
  const [hp, atk] = tuned[n - 1]!;
  return { foes: duelFoes(n), hp: hp!, atk: atk! };
}

export const DUEL_LEVELS: readonly DuelLevel[] = Array.from({ length: LEVEL_COUNT.duel }, (_, i) => duelLevel(i + 1));
