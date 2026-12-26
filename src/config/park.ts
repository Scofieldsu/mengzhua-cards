import type { BoxTier } from '../content/types';

/** 乐园的 6 个小游戏。id 写进存档，不能改 */
export const GAME_IDS = ['merge', 'match3', 'catch', 'memory', 'duel', 'defense'] as const;
export type GameId = (typeof GAME_IDS)[number];

/** 关卡数；0 是没有关卡、比分数的游戏 */
export const LEVEL_COUNT: Record<GameId, number> = { merge: 0, match3: 100, catch: 0, memory: 30, duel: 40, defense: 30 };

export type ParkCounter = 'plays' | 'wins' | 'stars' | 'opened' | 'collected' | 'brokeDown' | `play:${GameId}` | `win:${GameId}`;

export interface DailyTaskDef {
  id: string;
  label: string;
  counter: ParkCounter;
  target: number;
  reward: number;
}

export interface WeeklyTaskDef {
  id: string;
  label: string;
  counter: ParkCounter;
  target: number;
  ticket: BoxTier;
  shards: number;
}

/** 乐园的全部数值（0.4.0 设计文档 §3） */
export const PARK = {
  coins: {
    /** 赢一局的基数，按星数 1、2、3 */
    win: [66, 92, 120],
    /** 输了按做到几成给，全部做完差一点是这个数 */
    loss: 40,
    /** 每天前几局全额，之后打折 */
    fullPlays: 10,
    laterRate: 0.4,
    /** 收藏倍率 = 展示墙 8 小时产量 ÷ wallUnit，限制在 1 到 maxMultiplier */
    wallUnit: 800,
    maxMultiplier: 40,
  },
  /** 乐园经验：赢按星数，输按做到几成；不打折、没有上限 */
  xp: { win: [17, 23, 30], loss: 10 },
  /** 一局不到 fullSeconds 秒按比例给，最少 minFactor：不然反复刷最短的那一关比什么都赚 */
  time: { fullSeconds: 80, minFactor: 0.25 },
  shards: { win: 1, threeStars: 2, perDay: 12, exchange: 40 },
  /** 关卡第一次过：币的基数（乘收藏倍率）；第 10、20、30… 关另外给券 */
  firstClear: { coins: 50, everyLevels: 10 },
  level: {
    base: 40,
    step: 20,
    coins: { base: 100, step: 20, max: 600 },
    premiumEvery: 5,
    deluxeEvery: 10,
  },
  daily: { classic: 2, park: 3 },
  dailyTasks: {
    /** 原来就有的三个，id 不变：旧存档当天领过的还算领过 */
    classic: [
      { id: 'open3', label: '开 3 个盒子', counter: 'opened', target: 3, reward: 100 },
      { id: 'collect1', label: '收取展示墙 1 次', counter: 'collected', target: 1, reward: 50 },
      { id: 'breakdown1', label: '分解 1 张重复卡', counter: 'brokeDown', target: 1, reward: 50 },
    ],
    park: [
      { id: 'play3', label: '玩 3 局小游戏', counter: 'plays', target: 3, reward: 100 },
      { id: 'win2', label: '赢 2 局小游戏', counter: 'wins', target: 2, reward: 120 },
      { id: 'stars5', label: '拿到 5 颗星', counter: 'stars', target: 5, reward: 150 },
      { id: 'merge1', label: '玩 1 局合成大萌宠', counter: 'play:merge', target: 1, reward: 80 },
      { id: 'match1', label: '玩 1 局爪爪消消乐', counter: 'play:match3', target: 1, reward: 80 },
      { id: 'catch1', label: '玩 1 局接零食大作战', counter: 'play:catch', target: 1, reward: 80 },
      { id: 'memory1', label: '玩 1 局翻卡对对碰', counter: 'play:memory', target: 1, reward: 80 },
      { id: 'duel1', label: '玩 1 局萌宠小队', counter: 'play:duel', target: 1, reward: 80 },
      { id: 'defense1', label: '玩 1 局守护小鱼干', counter: 'play:defense', target: 1, reward: 80 },
    ],
  } satisfies Record<'classic' | 'park', readonly DailyTaskDef[]>,
  /** 每周从每组里各抽一个 */
  weeklyTasks: [
    [
      { id: 'w-play20', label: '玩 20 局小游戏', counter: 'plays', target: 20, ticket: 'premium', shards: 4 },
      { id: 'w-win12', label: '赢 12 局小游戏', counter: 'wins', target: 12, ticket: 'premium', shards: 4 },
      { id: 'w-stars30', label: '拿到 30 颗星', counter: 'stars', target: 30, ticket: 'premium', shards: 4 },
    ],
    [
      { id: 'w-open15', label: '开 15 个盒子', counter: 'opened', target: 15, ticket: 'basic', shards: 4 },
      { id: 'w-collect8', label: '收取展示墙 8 次', counter: 'collected', target: 8, ticket: 'basic', shards: 4 },
    ],
    [
      { id: 'w-match6', label: '消消乐过 6 关', counter: 'win:match3', target: 6, ticket: 'basic', shards: 6 },
      { id: 'w-memory5', label: '翻卡对对碰过 5 关', counter: 'win:memory', target: 5, ticket: 'basic', shards: 6 },
      { id: 'w-duel5', label: '萌宠小队赢 5 场', counter: 'win:duel', target: 5, ticket: 'basic', shards: 6 },
      { id: 'w-defense4', label: '守护小鱼干守住 4 次', counter: 'win:defense', target: 4, ticket: 'basic', shards: 6 },
    ],
  ] satisfies readonly (readonly WeeklyTaskDef[])[],
} as const;

/** 第 n 关第一次过给的券；不是整十关没有 */
export function firstClearTicket(level: number): BoxTier | null {
  if (level < 1 || level % PARK.firstClear.everyLevels !== 0) return null;
  if (level % 30 === 0 || level === 100) return 'deluxe';
  return level % 20 === 0 ? 'premium' : 'basic';
}

/** 升到第 level 级的礼物 */
export function levelGift(level: number): { coins: number; ticket: BoxTier | null } {
  const { coins, premiumEvery, deluxeEvery } = PARK.level;
  return {
    coins: Math.min(coins.max, coins.base + coins.step * (level - 1)),
    ticket: level % deluxeEvery === 0 ? 'deluxe' : level % premiumEvery === 0 ? 'premium' : null,
  };
}
