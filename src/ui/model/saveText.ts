import type { SaveSummary } from '../../save/backup';

const two = (n: number): string => String(n).padStart(2, '0');

export function summaryText({ cards, coins, pets, createdAt }: SaveSummary): string {
  const d = new Date(createdAt);
  return `${cards} 张卡、${coins} 爪爪币、${pets} 只宠物，${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日开局`;
}

export function backupTimeText(at: number): string {
  const d = new Date(at);
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** 选的文件用不了时弹的说明 */
export const BACKUP_ERROR: Record<'not_backup' | 'invalid' | 'future_version', { title: string; body: string }> = {
  not_backup: { title: '这不是萌爪卡盒的存档', body: '请选「萌爪卡盒存档」或「自动备份」开头的 json 文件。现在的进度没有变。' },
  invalid: { title: '这份存档读不出来', body: '文件内容坏了，可以换一份备份再试。现在的进度没有变。' },
  future_version: { title: '存档版本太新', body: '这份存档来自更新版本的萌爪卡盒，请先更新再导入。现在的进度没有变。' },
};
