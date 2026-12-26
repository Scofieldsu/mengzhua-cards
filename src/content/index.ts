import { BRITISH } from './cat/british';
import { OFFICE } from './cat/office';
import { ORANGE } from './cat/orange';
import { RAGDOLL } from './cat/ragdoll';
import { SIAMESE } from './cat/siamese';
import { SWEETS } from './cat/sweets';
import { WUXIA } from './cat/wuxia';
import { defineSeries, type StyleSpec } from './define';
import v2 from './v2-series.json';
import type { Animal, Series, Style } from './types';

export * from './types';
export * from './pets';
export * from './shop';

export const ANIMALS: readonly Animal[] = [
  { id: 'cat', name: '猫', status: 'live' },
  { id: 'dog', name: '狗', status: 'live' },
  { id: 'other', name: '其他宠物', status: 'live' },
];

export const V2_SERIES: readonly Series[] = v2.map(row => defineSeries(
  { id: row.id, animalId: row.animalId, name: row.name, color: row.color, colorDark: row.colorDark,
    tape: row.tape as [string, string], art: row.art as Series['art'], dir: row.dir,
    ...('parkLevel' in row && row.parkLevel ? { parkLevel: row.parkLevel } : {}) },
  row.styles.map(([name, quote, signName], i): StyleSpec => [i === 8 ? 'sp' : i + 1, name!, quote!, i === 8 ? 'sp' : [2, 5, 7].includes(i) ? 'r' : 'n', signName!]),
));

/** 写实系列在前，Q 版系列排在后面（宠物设计文档 §3.1） */
export const SERIES: readonly Series[] = [ORANGE, RAGDOLL, BRITISH, SIAMESE, SWEETS, WUXIA, OFFICE, ...V2_SERIES];

const seriesById = new Map(SERIES.map(s => [s.id, s]));
const styleById = new Map<string, { series: Series; style: Style }>();
for (const series of SERIES) for (const style of series.styles) styleById.set(style.id, { series, style });

export function getSeries(id: string): Series | undefined {
  return seriesById.get(id);
}

export function getStyle(id: string): { series: Series; style: Style } | undefined {
  return styleById.get(id);
}

export function seriesOfAnimal(animalId: string): Series[] {
  return SERIES.filter(s => s.animalId === animalId);
}
