import { LEVEL_COUNT, PARK, type GameId } from '../../config/park';
import { getPet, PETS, SERIES, type BreedId, type Series, type Style } from '../../content';
import { isSeriesOpen } from '../../engine/collection';
import { clearedLevel, parkLevel, shardOffers, weeklyTasks, type GameRewards, type ParkLevelUp } from '../../engine/park';
import type { CardInstance, SaveState } from '../../engine/state';
import { STAR_MARKS as CATCH_MARKS } from '../../games/catch/logic';
import { BREED_SKILLS, cardPower, elementFactor, FOES, SKILLS, type Element, type FoeId, type Recruit, type SkillId } from '../../games/duel/roster';
import type { MemoryLevel } from '../../games/memory/logic';
import { STAR_MARKS as MERGE_MARKS } from '../../games/merge/logic';
import { shuffled, type Seeded } from '../../games/random';
import { bestCard } from './dex';
import { fmt, TIER_NAME } from './format';
import { taskAttention } from './tasks';

export interface GameInfo {
  name: string;
  /** 乐园里卡片上的一句话 */
  tagline: string;
  /** 玩法说明，一行一条 */
  rules: readonly string[];
  /** 卡片和开始页的底色 */
  colors: readonly [string, string];
  /** 没有关卡的游戏：几分几颗星 */
  marks?: readonly number[];
}

export const GAME_INFO: Record<GameId, GameInfo> = {
  merge: {
    name: '合成大萌宠',
    tagline: '两只一样的，合成大一号',
    rules: ['左右拖动，松手放下', '两只一样的碰到一起，合成大一号', '连着合成，得分更高', '堆过虚线两秒就结束'],
    colors: ['#FFE0B8', '#FFC48A'],
    marks: MERGE_MARKS,
  },
  match3: {
    name: '爪爪消消乐',
    tagline: '100 关，每十关有新花样',
    rules: ['交换相邻的两只，三只连成线就消掉', '四只连成线、五只连成线、拐角各变一种道具', '两个道具换到一起，威力更大', '步数用完前做完上面的目标'],
    colors: ['#FFD6DE', '#FFAFC0'],
  },
  catch: {
    name: '接零食大作战',
    tagline: '60 秒，看你能接多少',
    rules: ['拖动宠物接住零食', '连着接 10 个，进入 5 秒狂欢，得分翻倍', '碰到辣椒少 3 秒，碰到闹钟会变慢', '两种都会断掉连击'],
    colors: ['#D8F0C4', '#AEDB8E'],
    marks: CATCH_MARKS,
  },
  memory: {
    name: '翻卡对对碰',
    tagline: '用你的卡来考考记性',
    rules: ['翻开两张，一样就收走', '用的是你自己收藏的卡面', '翻的次数越少，星星越多', '后面有的牌会换位置，看仔细'],
    colors: ['#E3DBFA', '#C3B4F0'],
  },
  duel: {
    name: '萌宠小队',
    tagline: '选三张卡上场，动动脑筋',
    rules: ['每回合 3 点行动力，同一只再动一次多花 1 点', '软萌克活力，活力克聪明，聪明克软萌', '敌人头上写着它下一步要做什么', '挡在前面的伙伴，会替大家挨打'],
    colors: ['#CFE6FA', '#9CC9F0'],
  },
  defense: {
    name: '守护小鱼干',
    tagline: '老鼠来了，守住十条小鱼干',
    rules: ['在空地上放宠物，拦住偷鱼干的老鼠', '点放好的宠物，能升级或收回', '每波开始前看清楚来的是谁', '两波之间收回，币全退'],
    colors: ['#F6E3B0', '#E8C878'],
  },
};

export interface GameCard {
  id: GameId;
  /** 右下角那行小字 */
  note: string;
  /** 一局都没玩过 */
  fresh: boolean;
}

/** 乐园里六张游戏卡上的进度 */
export function gameCards(state: SaveState): GameCard[] {
  return (Object.keys(GAME_INFO) as GameId[]).map(id => {
    const record = state.park.games[id];
    const max = LEVEL_COUNT[id];
    const fresh = record.plays === 0;
    if (max === 0) return { id, fresh, note: record.best > 0 ? `最高 ${fmt(record.best)} 分` : '还没玩过' };
    const cleared = clearedLevel(record);
    const stars = record.stars.reduce((a, b) => a + b, 0);
    return { id, fresh, note: cleared === 0 ? `共 ${max} 关` : cleared === max ? `全部通关 ★${stars}` : `第 ${cleared + 1} 关 ★${stars}` };
  });
}

export interface LevelCell {
  level: number;
  stars: number;
  state: 'cleared' | 'next' | 'locked';
}

export function levelCells(state: SaveState, game: GameId): LevelCell[] {
  const { stars } = state.park.games[game];
  return Array.from({ length: LEVEL_COUNT[game] }, (_, i) => ({
    level: i + 1,
    stars: stars[i] ?? 0,
    state: i < stars.length ? 'cleared' : i === stars.length ? 'next' : 'locked',
  }));
}

/** 打开游戏时选中哪一关：下一关；全过了就是最后一关 */
export function startLevel(state: SaveState, game: GameId): number {
  const max = LEVEL_COUNT[game];
  return max === 0 ? 0 : Math.min(max, clearedLevel(state.park.games[game]) + 1);
}

/** 等级条下面那句：再升几级有什么 */
export function nextGiftText(state: SaveState): string {
  const level = parkLevel(state.park.xp);
  const series = SERIES.filter(s => (s.parkLevel ?? 0) > level).sort((a, b) => a.parkLevel! - b.parkLevel!)[0];
  if (series) return `${series.parkLevel} 级解锁「${series.name}」`;
  const next = level + 1;
  const { deluxeEvery, premiumEvery } = PARK.level;
  const deluxe = Math.ceil(next / deluxeEvery) * deluxeEvery;
  const premium = Math.ceil(next / premiumEvery) * premiumEvery;
  return deluxe <= premium ? `${deluxe} 级送${TIER_NAME.deluxe}免费券` : `${premium} 级送${TIER_NAME.premium}免费券`;
}

/** 一局打完给了什么，一行一条 */
export function rewardLines(r: GameRewards): string[] {
  const out: string[] = [];
  if (r.coins > 0) out.push(`+${fmt(r.coins)} 爪爪币`);
  if (r.xp > 0) out.push(`+${r.xp} 乐园经验`);
  if (r.shards > 0) out.push(`+${r.shards} 萌爪碎片`);
  if (r.firstClear) {
    const ticket = r.firstClear.ticket ? `，${TIER_NAME[r.firstClear.ticket]}免费券 ×1` : '';
    out.push(`首次过关 +${fmt(r.firstClear.coins)} 爪爪币${ticket}`);
  }
  return out;
}

export function levelUpLines(up: ParkLevelUp): string[] {
  const out = [`+${fmt(up.coins)} 爪爪币`];
  if (up.ticket) out.push(`${TIER_NAME[up.ticket]}免费券 ×1`);
  for (const id of up.unlocked) out.push(`解锁「${SERIES.find(s => s.id === id)?.name ?? '新系列'}」`);
  return out;
}

/** 碎片能换的卡 */
export function shardShelf(state: SaveState): { series: Series; styles: Style[] }[] {
  return shardOffers(state, series => isSeriesOpen(state, series));
}

/** 乐园入口要不要亮红点：签到、任务、每周挑战有能领的，或者碎片够换一张 */
export function parkAttention(state: SaveState, now: number): boolean {
  return taskAttention(state, now)
    || weeklyTasks(state, now).some(t => t.done && !t.claimed)
    || (state.park.shards >= PARK.shards.exchange && shardShelf(state).length > 0);
}

/** 一只能上场的队员：一款卡只取最好的那张 */
export interface TeamMember extends Recruit {
  key: string;
  name: string;
  /** 卡面图；借来的伙伴没有卡 */
  image: string | null;
  element: Element;
  skill: SkillId;
}

/** 卡不够三张时能借的伙伴，三种属性各一只 */
const HELPERS: readonly BreedId[] = ['orange', 'rabbit', 'penguin'];

function member(breed: BreedId, seriesId: string, power: number, key: string, name: string, image: string | null): TeamMember {
  const [element, skill] = BREED_SKILLS[breed];
  return { breed, seriesId, power, key, name, image, element, skill };
}

/** 能选的队员，强的在前；卡不到三款时补上借来的伙伴 */
export function teamPool(state: SaveState): TeamMember[] {
  const byStyle = new Map<string, CardInstance[]>();
  for (const c of state.cards) byStyle.set(c.styleId, [...(byStyle.get(c.styleId) ?? []), c]);
  const pool: TeamMember[] = [];
  for (const series of SERIES) {
    const breed = getPet(series.id)?.breed;
    if (!breed) continue;
    for (const style of series.styles) {
      const best = bestCard(byStyle.get(style.id) ?? []);
      if (best) pool.push(member(breed, series.id, cardPower(style.rarity, best.variant), style.id, style.name, style.image));
    }
  }
  pool.sort((a, b) => b.power - a.power);
  if (pool.length < 3) {
    for (const breed of HELPERS) {
      const pet = PETS.find(p => p.breed === breed)!;
      pool.push(member(breed, pet.seriesId, 1, `helper-${breed}`, `借来的${pet.defaultName}`, null));
    }
  }
  return pool;
}

/** 自动组队：强弱乘上对这一关敌人的克制，技能尽量不重样 */
export function autoTeam(pool: readonly TeamMember[], foes: readonly { id: FoeId; boss: boolean }[]): TeamMember[] {
  const worth = (m: TeamMember): number => {
    const total = foes.reduce((sum, f) => sum + (f.boss ? 2 : 1), 0);
    const hit = foes.reduce((sum, f) => sum + elementFactor(m.element, FOES[f.id].element) * (f.boss ? 2 : 1), 0) / total;
    const taken = foes.reduce((sum, f) => sum + elementFactor(FOES[f.id].element, m.element) * (f.boss ? 2 : 1), 0) / total;
    return (m.power * hit) / Math.sqrt(taken);
  };
  const ranked = [...pool].sort((a, b) => worth(b) - worth(a));
  const team: TeamMember[] = [];
  for (const m of ranked) if (team.length < 3 && !team.some(t => t.skill === m.skill)) team.push(m);
  for (const m of ranked) if (team.length < 3 && !team.includes(m)) team.push(m);
  return team;
}

export function skillText(m: Pick<TeamMember, 'skill'>): string {
  const s = SKILLS[m.skill];
  return `${s.name}（${s.cost} 点）：${s.text}`;
}

/** 翻卡的一种图案：自己的卡面，不够时用宠物头像 */
export type MemoryFace = { kind: 'card'; id: string; image: string; name: string } | { kind: 'pet'; id: string; breed: BreedId; name: string };

/** 这一局用哪些图案：先用拥有最多的那几个系列（系列越少越像），不够再拿别的卡和宠物头像补 */
export function memoryFaces(state: SaveState, level: MemoryLevel, seed: number): MemoryFace[] {
  const s: Seeded = { rng: seed ^ 0x3c6ef372 };
  const pairs = (level.cols * level.rows) / 2;
  const owned = new Set(state.cards.map(c => c.styleId));
  const groups = shuffled(s, SERIES)
    .map(series => shuffled(s, series.styles.filter(x => owned.has(x.id))))
    .filter(g => g.length > 0)
    .sort((a, b) => b.length - a.length);
  const wide = level.series >= groups.length;
  const near = groups.slice(0, level.series).flat();
  const rest = groups.slice(level.series).flat();
  const cards = [...shuffled(s, near), ...(wide ? [] : rest)].slice(0, pairs)
    .map((x): MemoryFace => ({ kind: 'card', id: x.id, image: x.image, name: x.name }));
  const pets = shuffled(s, PETS).slice(0, pairs - cards.length)
    .map((p): MemoryFace => ({ kind: 'pet', id: p.breed, breed: p.breed, name: p.defaultName }));
  return shuffled(s, [...cards, ...pets]);
}
