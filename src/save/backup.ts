import { SAVE_VERSION, type SaveState } from '../engine/state';
import { migrate } from './migrate';

/** 导出文件和自动备份的开头标记 */
const APP_ID = 'mengzhua-kahe';

export type DecodedBackup =
  | { ok: true; state: SaveState }
  /** not_backup：不是本游戏的文件；invalid：是，但内容坏了；future_version：来自更新的版本 */
  | { ok: false; reason: 'not_backup' | 'invalid' | 'future_version' };

export function encodeBackup(state: SaveState, appVersion: string, now: number): string {
  return JSON.stringify({ app: APP_ID, format: 1, appVersion, exportedAt: now, save: state });
}

export function decodeBackup(text: string): DecodedBackup {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return { ok: false, reason: 'not_backup' };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return { ok: false, reason: 'not_backup' };
  const file = parsed as Record<string, unknown>;
  // 也认存档原文（没有外层包装）
  const bare = typeof file.version === 'number' && 'createdAt' in file && 'cards' in file;
  if (file.app !== APP_ID && !bare) return { ok: false, reason: 'not_backup' };
  const save = bare ? file : file.save;
  const version = typeof save === 'object' && save !== null ? (save as { version?: unknown }).version : undefined;
  if (typeof version === 'number' && version > SAVE_VERSION) return { ok: false, reason: 'future_version' };
  try {
    const state = migrate(save);
    return state ? { ok: true, state } : { ok: false, reason: 'invalid' };
  } catch {
    return { ok: false, reason: 'invalid' };
  }
}

const two = (n: number): string => String(n).padStart(2, '0');

export function exportName(now: number): string {
  const d = new Date(now);
  return `萌爪卡盒存档-${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}.json`;
}

/** 按星期轮换：每天一份，最多留 7 份 */
export function autoBackupName(now: number): string {
  return `自动备份-周${'日一二三四五六'[new Date(now).getDay()]}.json`;
}

export interface SaveSummary {
  cards: number;
  coins: number;
  pets: number;
  createdAt: number;
}

export function summarize(state: SaveState): SaveSummary {
  return { cards: state.cards.length, coins: state.coins, pets: state.pets.adopted.length, createdAt: state.createdAt };
}
