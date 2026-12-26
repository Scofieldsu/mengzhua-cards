import type { BreedId, Rarity, Variant } from '../../content';

/** 三种属性：软萌克活力，活力克聪明，聪明克软萌 */
export type Element = 'soft' | 'lively' | 'smart';

export const ELEMENT_NAMES: Record<Element, string> = { soft: '软萌', lively: '活力', smart: '聪明' };

const BEATS: Record<Element, Element> = { soft: 'lively', lively: 'smart', smart: 'soft' };

/** 打过去的倍数：克制 1.5，被克 0.75 */
export function elementFactor(from: Element, to: Element): number {
  return BEATS[from] === to ? 1.5 : BEATS[to] === from ? 0.75 : 1;
}

export type SkillId = 'claw' | 'sweep' | 'heal' | 'shield' | 'stun' | 'mark' | 'cheer' | 'tickle';

export interface SkillDef {
  name: string;
  text: string;
  cost: number;
  /** 伤害是普通攻击的几倍；不打人的没有 */
  times?: number;
  /** 要不要选一个目标 */
  target: 'foe' | 'pet' | 'none';
}

export const SKILLS: Record<SkillId, SkillDef> = {
  claw: { name: '连环爪', text: '打一个，伤害是普通攻击的 2.5 倍', cost: 2, times: 2.5, target: 'foe' },
  sweep: { name: '大扫除', text: '打所有敌人', cost: 2, times: 1.1, target: 'none' },
  heal: { name: '舔舔毛', text: '给一个伙伴回血', cost: 2, target: 'pet' },
  shield: { name: '抱团', text: '每个伙伴都加一层护盾', cost: 2, target: 'none' },
  stun: { name: '大吼一声', text: '打一个，让它下次不能动', cost: 3, times: 1.4, target: 'foe' },
  mark: { name: '盯住', text: '打一个，这回合和下回合它受到的伤害多一半', cost: 2, times: 1.1, target: 'foe' },
  cheer: { name: '加油', text: '这回合和下回合，全队攻击多四成', cost: 2, target: 'none' },
  tickle: { name: '挠痒痒', text: '打一个，之后三个回合它一直掉血', cost: 2, times: 0.8, target: 'foe' },
};

/** 属性和技能由动物决定，和卡的稀有度没有关系 */
export const BREED_SKILLS: Record<BreedId, readonly [Element, SkillId]> = {
  ragdoll: ['soft', 'heal'],
  british: ['soft', 'shield'],
  calico: ['soft', 'heal'],
  samoyed: ['soft', 'cheer'],
  bichon: ['soft', 'tickle'],
  rabbit: ['soft', 'claw'],
  hamster: ['soft', 'mark'],
  panda: ['soft', 'sweep'],
  seal: ['soft', 'stun'],
  orange: ['lively', 'claw'],
  lihua: ['lively', 'claw'],
  maine: ['lively', 'stun'],
  shiba: ['lively', 'cheer'],
  corgi: ['lively', 'sweep'],
  husky: ['lively', 'sweep'],
  'red-panda': ['lively', 'tickle'],
  otter: ['lively', 'mark'],
  duck: ['lively', 'shield'],
  siamese: ['smart', 'mark'],
  tuxedo: ['smart', 'cheer'],
  abyssinian: ['smart', 'claw'],
  devon: ['smart', 'tickle'],
  golden: ['smart', 'heal'],
  border: ['smart', 'stun'],
  penguin: ['smart', 'sweep'],
  capybara: ['smart', 'shield'],
  hedgehog: ['smart', 'tickle'],
};

const RARITY_POWER: Record<Rarity, number> = { n: 1, r: 1.15, sp: 1.3 };
const VARIANT_POWER: Record<Variant, number> = { daily: 1, shine_silver: 1.06, shine_gold: 1.1, tr_base: 1.14, tr_fur: 1.18, tr_auto: 1.22, tr_one: 1.25 };

/** 一张卡变成队员后的强弱：1 到约 1.6 */
export function cardPower(rarity: Rarity, variant: Variant): number {
  return RARITY_POWER[rarity] * VARIANT_POWER[variant];
}

/** 上场的一只队员 */
export interface Recruit {
  breed: BreedId;
  seriesId: string;
  power: number;
}

export type TeamBonus = 'series' | 'element' | 'mixed' | null;

export const BONUS_TEXT: Record<Exclude<TeamBonus, null>, string> = {
  series: '同系列：血量多 15%，攻击多 10%',
  element: '同属性：攻击多 15%',
  mixed: '三种属性：第一回合多 1 点行动力，受伤少 10%',
};

/** 队伍加成只算一个，同系列优先 */
export function teamBonus(team: readonly Recruit[]): TeamBonus {
  if (team.length < 3) return null;
  if (new Set(team.map(r => r.seriesId)).size === 1) return 'series';
  const elements = new Set(team.map(r => BREED_SKILLS[r.breed][0])).size;
  return elements === 1 ? 'element' : elements === 3 ? 'mixed' : null;
}

export type FoeId = 'dust' | 'cucumber' | 'yarnball' | 'vacuum' | 'clock' | 'shower';

export interface FoeDef {
  name: string;
  boss: string;
  element: Element;
  hp: number;
  atk: number;
  /** 轮流做的事 */
  moves: readonly FoeMove[];
}

/** 敌人会做的事：打一个、重击、打全体、缠住（下回合行动力多花 1 点）、鼓劲、回血 */
export type FoeMove = 'hit' | 'heavy' | 'all' | 'tangle' | 'hurry' | 'wash';

export const FOES: Record<FoeId, FoeDef> = {
  dust: { name: '灰尘团', boss: '灰尘大王', element: 'soft', hp: 42, atk: 8, moves: ['hit', 'hit', 'heavy'] },
  cucumber: { name: '黄瓜', boss: '黄瓜将军', element: 'lively', hp: 50, atk: 9, moves: ['hit', 'heavy'] },
  yarnball: { name: '毛线怪', boss: '毛线魔王', element: 'lively', hp: 46, atk: 7, moves: ['tangle', 'hit'] },
  vacuum: { name: '吸尘器', boss: '超级吸尘器', element: 'smart', hp: 58, atk: 8, moves: ['hit', 'all'] },
  clock: { name: '闹钟', boss: '闹钟塔', element: 'smart', hp: 40, atk: 7, moves: ['hurry', 'hit', 'hit'] },
  shower: { name: '花洒', boss: '暴雨花洒', element: 'soft', hp: 48, atk: 7, moves: ['hit', 'wash', 'all'] },
};
