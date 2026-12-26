import { SERIES } from '../../content';
import { seriesProgress } from '../../engine/collection';
import type { SaveState } from '../../engine/state';

/** 一间房最多住几只：再多就挤得看不清了 */
export const ROOM_SIZE = 6;

export function roomCount(pets: number): number {
  return Math.max(1, Math.ceil(pets / ROOM_SIZE));
}

/** 第 room 间（从 0 数）住的是哪几只：[从第几只, 到第几只（不含）]。最后一间往前凑满，不会只剩一只孤零零的 */
export function roomRange(pets: number, room: number): [number, number] {
  const r = Math.min(Math.max(0, room), roomCount(pets) - 1);
  const start = Math.max(0, Math.min(r * ROOM_SIZE, pets - ROOM_SIZE));
  return [start, Math.min(pets, start + ROOM_SIZE)];
}

export interface SeriesDailyProgress {
  seriesId: string;
  name: string;
  color: string;
  daily: number;
  total: number;
}

/** 日常版进度最高的几个系列（宠物设计文档 §6.2 的空房间提示）；进度一样时按系列顺序 */
export function topDailyProgress(state: SaveState, count = 3): SeriesDailyProgress[] {
  return SERIES.map((s, i) => {
    const p = seriesProgress(state, s.id);
    return { i, row: { seriesId: s.id, name: s.name, color: s.color, daily: p.daily, total: p.dailyTotal } };
  })
    .sort((a, b) => b.row.daily - a.row.daily || a.i - b.i)
    .slice(0, count)
    .map(x => x.row);
}
