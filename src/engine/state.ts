import type { GameId, ParkCounter } from '../config/park';
import type { Slot } from '../content/shop';
import type { BoxTier, Variant } from '../content/types';
import { ECONOMY } from '../config/economy';
import { emptyPark, mondayKey } from './park';
import { localDateKey } from './time';

export const SAVE_VERSION = 3 as const;

export interface CardInstance {
  id: string;
  styleId: string;
  variant: Variant;
  serial?: number;
  obtainedAt: number;
}

export interface WallState {
  unlocked: number;
  /** 长度恒为 ECONOMY.wall.maxSlots，未放卡为 null */
  slots: (string | null)[];
  bank: number;
  lastTick: number;
}

export interface DailyState {
  date: string;
  opened: number;
  collected: number;
  brokeDown: number;
  claimed: string[];
}

export interface PetState {
  /** 宠物 id，等于系列 id */
  seriesId: string;
  name: string;
  /** 累计亲密度，只增不减 */
  affinity: number;
  /** 已发过礼物的最高等级，领养时为 1 */
  giftedLevel: number;
  outfit: Record<Slot, string | null>;
  /** 穿过的衣服 id，首次穿戴加成用 */
  worn: string[];
  adoptedAt: number;
}

export interface PetDayCount {
  pats: number;
  snacks: number;
  toys: string[];
}

export interface PetsState {
  /** 按领养顺序 */
  adopted: PetState[];
  /** 已买的衣服和玩具 id */
  items: string[];
  /** 零食 id → 库存；为 0 时不保留这个键 */
  snacks: Record<string, number>;
  today: { date: string; perPet: Record<string, PetDayCount> };
}

export function emptyPets(date: string): PetsState {
  return { adopted: [], items: [], snacks: {}, today: { date, perPet: {} } };
}

/** 一个小游戏的成绩。stars[i] 是第 i + 1 关的星数，长度就是过到第几关；没有关卡的游戏一直是空的 */
export interface GameRecord {
  plays: number;
  best: number;
  stars: number[];
}

export type ParkCounts = Partial<Record<ParkCounter, number>>;

export interface ParkState {
  /** 累计经验，只增不减 */
  xp: number;
  /** 已发过升级礼物的最高等级，从 1 开始 */
  giftedLevel: number;
  shards: number;
  games: Record<GameId, GameRecord>;
  /** shards 是今天从小游戏得到的碎片，有每日上限 */
  day: { date: string; counts: ParkCounts; shards: number };
  week: { monday: string; counts: ParkCounts; claimed: string[] };
}

/** 当前版本不认识的内容（来自更新的版本，或以后下架的款式），原样存着，认识了再放回去 */
export interface SetAside {
  cards: CardInstance[];
  pets: PetState[];
  items: string[];
  snacks: Record<string, number>;
}

export interface SaveState {
  version: typeof SAVE_VERSION;
  createdAt: number;
  coins: number;
  tickets: Record<BoxTier, number>;
  cards: CardInstance[];
  nextCardId: number;
  /** seriesId → 自上次出隐藏款以来开的盒数 */
  pity: Record<string, number>;
  wall: WallState;
  checkin: { lastDate: string | null; dayIndex: number };
  daily: DailyState;
  rewards: { dailySet: string[]; fullSet: string[] };
  cosmetics: { cardBacks: string[] };
  settings: { haptics: boolean; skipAnimation: boolean };
  pets: PetsState;
  park: ParkState;
  /** 没有要单独存的就没有这个键 */
  setAside?: SetAside;
}

export function createNewSave(now: number): SaveState {
  return {
    version: SAVE_VERSION,
    createdAt: now,
    coins: ECONOMY.newPlayer.coins,
    tickets: { ...ECONOMY.newPlayer.tickets },
    cards: [],
    nextCardId: 1,
    pity: {},
    wall: { unlocked: ECONOMY.wall.initialSlots, slots: Array(ECONOMY.wall.maxSlots).fill(null), bank: 0, lastTick: now },
    checkin: { lastDate: null, dayIndex: 0 },
    daily: { date: localDateKey(now), opened: 0, collected: 0, brokeDown: 0, claimed: [] },
    rewards: { dailySet: [], fullSet: [] },
    cosmetics: { cardBacks: [] },
    settings: { haptics: true, skipAnimation: false },
    pets: emptyPets(localDateKey(now)),
    park: emptyPark(localDateKey(now), mondayKey(now)),
  };
}
