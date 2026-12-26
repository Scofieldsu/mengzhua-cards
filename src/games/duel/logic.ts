import { roll, rollOne, type Seeded } from '../random';
import { duelLevel, type DuelLevel } from './levels';
import { BREED_SKILLS, elementFactor, FOES, SKILLS, teamBonus, type Element, type FoeId, type FoeMove, type Recruit, type SkillId, type TeamBonus } from './roster';

/** 萌宠小队对战：每回合 3 点行动力，敌人下一步做什么提前看得见。伤害没有随机，算得清楚 */
export const BASE = { hp: 60, atk: 12, points: 3, maxTurns: 20 };

export interface Fighter {
  side: 'pet' | 'foe';
  element: Element;
  maxHp: number;
  hp: number;
  atk: number;
  shield: number;
  /** 还有几次行动不能动 */
  stunned: number;
  /** 下面几个是还剩几个回合 */
  marked: number;
  cheered: number;
  tickled: number;
  /** 被挠痒痒时每回合掉多少 */
  tickle: number;
  /** 这回合挡在前面 */
  guarding: boolean;
  tangled: boolean;
  /** 这回合动过几次；同一只再动要多花 1 点 */
  acted: number;
  /** 技能还要歇几个回合 */
  rest: number;
  skill: SkillId;
  recruit: Recruit | null;
  foe: FoeId | null;
  boss: boolean;
  /** 敌人下一步 */
  intent: { move: FoeMove; target: number } | null;
  step: number;
}

export interface DuelState extends Seeded {
  level: DuelLevel;
  pets: Fighter[];
  foes: Fighter[];
  bonus: TeamBonus;
  turn: number;
  points: number;
  ended: 'won' | 'lost' | null;
}

export type DuelAction =
  | { who: number; kind: 'attack'; target: number }
  | { who: number; kind: 'guard' }
  | { who: number; kind: 'skill'; target: number };

export interface Seat {
  side: 'pet' | 'foe';
  index: number;
}

/** 发生了什么，按顺序交给界面演 */
export type DuelEvent =
  | { kind: 'act'; from: Seat; label: string }
  | { kind: 'hit'; to: Seat; amount: number; blocked: number; factor: number }
  | { kind: 'heal'; to: Seat; amount: number }
  | { kind: 'shield'; to: Seat; amount: number }
  | { kind: 'status'; to: Seat; label: string }
  | { kind: 'faint'; to: Seat };

function fighter(side: 'pet' | 'foe', element: Element, hp: number, atk: number, skill: SkillId): Fighter {
  return {
    side, element, maxHp: Math.round(hp), hp: Math.round(hp), atk, skill, shield: 0, stunned: 0, marked: 0, cheered: 0, tickled: 0, tickle: 0,
    guarding: false, tangled: false, acted: 0, rest: 0, recruit: null, foe: null, boss: false, intent: null, step: 0,
  };
}

export function createDuel(level: number, team: readonly Recruit[], seed: number, spec: DuelLevel = duelLevel(level)): DuelState {
  const bonus = teamBonus(team);
  const hpUp = bonus === 'series' ? 1.15 : 1;
  const atkUp = bonus === 'series' ? 1.1 : bonus === 'element' ? 1.15 : 1;
  const s: DuelState = {
    rng: seed, level: spec, bonus, turn: 1, points: BASE.points + (bonus === 'mixed' ? 1 : 0), ended: null,
    pets: team.map(r => {
      const [element, skill] = BREED_SKILLS[r.breed];
      return { ...fighter('pet', element, BASE.hp * r.power * hpUp, BASE.atk * r.power * atkUp, skill), recruit: r };
    }),
    foes: spec.foes.map(({ id, boss }) => {
      const def = FOES[id];
      return { ...fighter('foe', def.element, def.hp * spec.hp * (boss ? 2.6 : 1), def.atk * spec.atk * (boss ? 1.45 : 1), 'claw'), foe: id, boss };
    }),
  };
  s.foes.forEach((f, i) => (f.step = i));
  planFoes(s);
  return s;
}

const alive = (list: readonly Fighter[]): number[] => list.flatMap((f, i) => (f.hp > 0 ? [i] : []));

function planFoes(s: DuelState): void {
  const targets = alive(s.pets);
  for (const f of s.foes) {
    if (f.hp <= 0 || targets.length === 0) {
      f.intent = null;
      continue;
    }
    const { moves } = FOES[f.foe!];
    let move = moves[f.step % moves.length]!;
    // 首领多一招打全体；只剩自己时不鼓劲、满血时不回血
    if (f.boss && f.step % 4 === 3) move = 'all';
    if (move === 'wash' && s.foes.every(x => x.hp <= 0 || x.hp >= x.maxHp * 0.95)) move = 'hit';
    f.intent = { move, target: rollOne(s, targets) };
  }
}

export function actionCost(s: DuelState, who: number, kind: DuelAction['kind']): number {
  const p = s.pets[who]!;
  return (kind === 'skill' ? SKILLS[p.skill].cost : 1) + (p.acted > 0 ? 1 : 0) + (p.tangled ? 1 : 0);
}

export function canAct(s: DuelState, a: DuelAction): boolean {
  const p = s.pets[a.who];
  if (s.ended || !p || p.hp <= 0 || actionCost(s, a.who, a.kind) > s.points) return false;
  if (a.kind === 'guard') return !p.guarding;
  if (a.kind === 'attack') return (s.foes[a.target]?.hp ?? 0) > 0;
  if (p.rest > 0) return false;
  const { target } = SKILLS[p.skill];
  if (target === 'foe') return (s.foes[a.target]?.hp ?? 0) > 0;
  if (target === 'pet') return (s.pets[a.target]?.hp ?? 0) > 0;
  return true;
}

/** 一次攻击会掉多少血，不算护盾；界面用它提前显示数字 */
export function damageOf(s: DuelState, from: Fighter, to: Fighter, times: number): number {
  let d = from.atk * times * elementFactor(from.element, to.element);
  if (from.cheered > 0) d *= 1.4;
  if (to.marked > 0) d *= 1.5;
  if (to.guarding) d *= 0.4;
  if (to.side === 'pet' && s.bonus === 'mixed') d *= 0.9;
  return Math.max(1, Math.round(d));
}

function hurt(s: DuelState, to: Fighter, seat: Seat, amount: number, factor: number, out: DuelEvent[]): void {
  if (to.hp <= 0) return;
  const blocked = Math.min(to.shield, amount);
  to.shield -= blocked;
  to.hp = Math.max(0, to.hp - (amount - blocked));
  out.push({ kind: 'hit', to: seat, amount: amount - blocked, blocked, factor });
  if (to.hp > 0) return;
  to.intent = null;
  out.push({ kind: 'faint', to: seat });
  if (alive(s.foes).length === 0) s.ended = 'won';
  else if (alive(s.pets).length === 0) s.ended = 'lost';
}

function strike(s: DuelState, from: Fighter, to: Seat, times: number, out: DuelEvent[]): void {
  const target = (to.side === 'pet' ? s.pets : s.foes)[to.index]!;
  if (target.hp <= 0) return;
  hurt(s, target, to, damageOf(s, from, target, times), elementFactor(from.element, target.element), out);
}

/** 做一个动作。直接修改传入的局面；做不了返回 null */
export function act(s: DuelState, a: DuelAction): DuelEvent[] | null {
  if (!canAct(s, a)) return null;
  const p = s.pets[a.who]!;
  s.points -= actionCost(s, a.who, a.kind);
  p.acted += 1;
  const from: Seat = { side: 'pet', index: a.who };
  if (a.kind === 'guard') {
    p.guarding = true;
    return [{ kind: 'act', from, label: '挡在前面' }];
  }
  if (a.kind === 'attack') {
    const out: DuelEvent[] = [{ kind: 'act', from, label: '' }];
    strike(s, p, { side: 'foe', index: a.target }, 1, out);
    return out;
  }
  const out: DuelEvent[] = [{ kind: 'act', from, label: SKILLS[p.skill].name }];
  const foe: Seat = { side: 'foe', index: a.target };
  p.rest = 2;
  const times = SKILLS[p.skill].times ?? 0;
  switch (p.skill) {
    case 'claw':
      strike(s, p, foe, times, out);
      break;
    case 'sweep':
      for (const i of alive(s.foes)) strike(s, p, { side: 'foe', index: i }, times, out);
      break;
    case 'heal': {
      const to = s.pets[a.target]!;
      const amount = Math.min(to.maxHp - to.hp, Math.round(p.atk * 2.4));
      to.hp += amount;
      to.tangled = false;
      out.push({ kind: 'heal', to: { side: 'pet', index: a.target }, amount });
      break;
    }
    case 'shield':
      for (const i of alive(s.pets)) {
        const amount = Math.round(p.atk * 0.9);
        s.pets[i]!.shield += amount;
        out.push({ kind: 'shield', to: { side: 'pet', index: i }, amount });
      }
      break;
    case 'stun':
      strike(s, p, foe, times, out);
      if (s.foes[a.target]!.hp > 0) {
        s.foes[a.target]!.stunned = 1;
        out.push({ kind: 'status', to: foe, label: '吓住了' });
      }
      break;
    case 'mark':
      strike(s, p, foe, times, out);
      if (s.foes[a.target]!.hp > 0) {
        s.foes[a.target]!.marked = 2;
        out.push({ kind: 'status', to: foe, label: '被盯住' });
      }
      break;
    case 'cheer':
      for (const i of alive(s.pets)) {
        s.pets[i]!.cheered = 2;
        out.push({ kind: 'status', to: { side: 'pet', index: i }, label: '攻击变强' });
      }
      break;
    case 'tickle': {
      const to = s.foes[a.target]!;
      strike(s, p, foe, times, out);
      if (to.hp > 0) {
        to.tickled = 3;
        to.tickle = Math.max(1, Math.round(p.atk * 0.8 * elementFactor(p.element, to.element)));
        out.push({ kind: 'status', to: foe, label: '好痒' });
      }
      break;
    }
  }
  return out;
}

/** 有伙伴挡在前面时，打单个的都由它接 */
export function realTarget(s: DuelState, target: number): number {
  if (s.pets[target]!.hp > 0 && s.pets[target]!.guarding) return target;
  const guard = s.pets.findIndex(p => p.hp > 0 && p.guarding);
  if (guard >= 0) return guard;
  return s.pets[target]!.hp > 0 ? target : (alive(s.pets)[0] ?? target);
}

const MOVE_NAMES: Record<FoeMove, string> = { hit: '', heavy: '重击', all: '打全体', tangle: '缠住', hurry: '催促', wash: '回血' };
export const MOVE_TIMES: Record<FoeMove, number> = { hit: 1, heavy: 1.9, all: 0.75, tangle: 0.7, hurry: 0, wash: 0 };

/** 结束自己的回合：敌人按亮出来的打算行动，然后开始下一回合 */
export function endTurn(s: DuelState): DuelEvent[] {
  const out: DuelEvent[] = [];
  if (s.ended) return out;
  // 缠住只管一个回合：先解开旧的，敌人这次行动再缠新的
  for (const p of s.pets) p.tangled = false;
  s.foes.forEach((f, i) => {
    if (s.ended || f.hp <= 0 || !f.intent) return;
    const from: Seat = { side: 'foe', index: i };
    if (f.stunned > 0) {
      f.stunned -= 1;
      out.push({ kind: 'status', to: from, label: '动不了' });
      return;
    }
    const { move, target } = f.intent;
    f.step += 1;
    out.push({ kind: 'act', from, label: MOVE_NAMES[move] });
    if (move === 'all') for (const k of alive(s.pets)) strike(s, f, { side: 'pet', index: k }, MOVE_TIMES.all, out);
    else if (move === 'hurry') {
      for (const k of alive(s.foes)) {
        s.foes[k]!.cheered = 2;
        out.push({ kind: 'status', to: { side: 'foe', index: k }, label: '攻击变强' });
      }
    } else if (move === 'wash') {
      for (const k of alive(s.foes)) {
        const to = s.foes[k]!;
        const amount = Math.min(to.maxHp - to.hp, Math.round(to.maxHp * 0.12));
        if (amount > 0) {
          to.hp += amount;
          out.push({ kind: 'heal', to: { side: 'foe', index: k }, amount });
        }
      }
    } else {
      const seat: Seat = { side: 'pet', index: realTarget(s, target) };
      strike(s, f, seat, MOVE_TIMES[move], out);
      const hit = s.pets[seat.index]!;
      if (move === 'tangle' && hit.hp > 0 && !hit.guarding) {
        hit.tangled = true;
        out.push({ kind: 'status', to: seat, label: '被缠住' });
      }
    }
  });
  if (!s.ended) nextTurn(s, out);
  return out;
}

function nextTurn(s: DuelState, out: DuelEvent[]): void {
  s.foes.forEach((f, i) => {
    if (f.hp <= 0 || f.tickled <= 0) return;
    f.tickled -= 1;
    hurt(s, f, { side: 'foe', index: i }, f.tickle, 1, out);
  });
  if (s.ended) return;
  for (const f of [...s.pets, ...s.foes]) {
    f.marked = Math.max(0, f.marked - 1);
    f.cheered = Math.max(0, f.cheered - 1);
  }
  for (const p of s.pets) {
    p.guarding = false;
    p.acted = 0;
    p.rest = Math.max(0, p.rest - 1);
    p.shield = Math.floor(p.shield / 2);
  }
  s.turn += 1;
  s.points = BASE.points;
  if (s.turn > BASE.maxTurns) s.ended = 'lost';
  else planFoes(s);
}

/** 三星是没有伙伴倒下，倒一只少一颗 */
export function duelStars(s: DuelState): number {
  return s.ended === 'won' ? Math.max(1, 3 - s.pets.filter(p => p.hp <= 0).length) : 0;
}

export function duelProgress(s: DuelState): number {
  const max = s.foes.reduce((sum, f) => sum + f.maxHp, 0);
  return 1 - s.foes.reduce((sum, f) => sum + f.hp, 0) / max;
}

export function duelScore(s: DuelState): number {
  const left = s.pets.reduce((sum, p) => sum + p.hp / p.maxHp, 0) / s.pets.length;
  return Math.round(500 * duelProgress(s) + (s.ended === 'won' ? 500 * left + Math.max(0, 12 - s.turn) * 20 : 0));
}

export function cloneDuel(s: DuelState): DuelState {
  const copy = (f: Fighter): Fighter => ({ ...f, intent: f.intent && { ...f.intent } });
  return { ...s, pets: s.pets.map(copy), foes: s.foes.map(copy) };
}

function actions(s: DuelState): DuelAction[] {
  const out: DuelAction[] = [];
  const foes = alive(s.foes);
  for (const who of alive(s.pets)) {
    const p = s.pets[who]!;
    for (const target of foes) out.push({ who, kind: 'attack', target });
    out.push({ who, kind: 'guard' });
    const { target } = SKILLS[p.skill];
    if (target === 'none') out.push({ who, kind: 'skill', target: 0 });
    else for (const t of target === 'foe' ? foes : alive(s.pets)) out.push({ who, kind: 'skill', target: t });
  }
  return out.filter(a => canAct(s, a));
}

/** 敌人行动之后的局面有多好 */
function outlook(s: DuelState): number {
  const t = cloneDuel(s);
  endTurn(t);
  if (t.ended === 'won') return 1e6;
  if (t.ended === 'lost') return -1e6;
  let v = 0;
  for (const p of t.pets) if (p.hp > 0) v += 45 + p.hp + p.shield * 0.4 + (p.cheered > 0 ? 6 : 0);
  for (const f of t.foes) if (f.hp > 0) v -= 30 + f.hp * 0.9 - (f.marked > 0 ? 6 : 0) - f.tickled * f.tickle * 0.8;
  return v;
}

/** 自动玩家：把这回合能做的组合试一遍，挑敌人打完之后最好的。skill 小于 1 时偶尔随便出招 */
export function playDuelBot(level: number, team: readonly Recruit[], seed: number, skill = 1, spec?: DuelLevel): DuelState {
  const s = createDuel(level, team, seed, spec);
  const dice: Seeded = { rng: seed ^ 0x2545f491 };
  while (!s.ended) {
    let beam: { state: DuelState; path: DuelAction[]; value: number }[] = [{ state: s, path: [], value: outlook(s) }];
    let best = beam[0]!;
    while (beam.length > 0) {
      const next: typeof beam = [];
      for (const b of beam) {
        for (const a of actions(b.state)) {
          const state = cloneDuel(b.state);
          act(state, a);
          next.push({ state, path: [...b.path, a], value: state.ended === 'won' ? 2e6 : outlook(state) });
        }
      }
      next.sort((x, y) => y.value - x.value);
      if (next[0] && next[0].value > best.value) best = next[0];
      beam = next.filter(n => !n.state.ended).slice(0, 5);
    }
    if (roll(dice) >= skill) {
      let options = actions(s);
      while (options.length > 0 && !s.ended) {
        act(s, rollOne(dice, options));
        options = actions(s);
      }
    } else for (const a of best.path) act(s, a);
    if (!s.ended) endTurn(s);
  }
  return s;
}
