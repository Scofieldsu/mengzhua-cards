import type { SaveState } from '../engine/state';
import { HOUR_MS } from '../engine/time';
import type { SaveFiles } from '../native/saveFiles';
import { autoBackupName, decodeBackup, encodeBackup, exportName, summarize, type SaveSummary } from '../save/backup';
import type { KV } from '../save/storage';
import { BACKUP_ERROR, summaryText } from './model/saveText';
import type { SaveQueue } from './saveQueue';
import type { Store } from './store';

/** 上次自动备份的时间（毫秒） */
export const AUTO_BACKUP_KEY = 'mengzhua.backup.last';

/** save/storage 只许 boot.ts 引入，换存档的函数从那里传进来 */
export interface SaveSlots {
  readRecovery(kv: KV): Promise<SaveState | null>;
  adoptSave(kv: KV, state: SaveState): Promise<void>;
}

export interface SaveCareDeps {
  store: Store;
  queue: SaveQueue;
  kv: KV;
  slots: SaveSlots;
  files: SaveFiles;
  now(): number;
  appVersion: string;
}

export interface SaveCareInfo {
  /** 恢复位里能换回来的进度 */
  previous: SaveSummary | null;
  auto: { supported: boolean; last: number | null };
}

/** 设置页「存档」一栏和自动备份 */
export class SaveCare {
  private readonly deps: SaveCareDeps;
  private backingUp = false;

  constructor(deps: SaveCareDeps) {
    this.deps = deps;
  }

  async info(): Promise<SaveCareInfo> {
    const { kv, slots, files } = this.deps;
    const previous = await slots.readRecovery(kv);
    const supported = await files.autoSupported().catch(() => false);
    return { previous: previous && summarize(previous), auto: { supported, last: await this.lastAuto() } };
  }

  async exportSave(): Promise<void> {
    const { store, files, now } = this.deps;
    try {
      if (await files.exportFile(exportName(now()), this.encoded())) store.toast('存档已导出');
    } catch (err) {
      console.error('导出存档失败', err);
      store.toast('导出失败，请再试一次', 'error');
    }
  }

  async importSave(): Promise<void> {
    const { store, files } = this.deps;
    let text: string | null;
    try {
      text = await files.importFile();
    } catch (err) {
      console.error('打开存档文件失败', err);
      store.toast('文件打不开，请再试一次', 'error');
      return;
    }
    if (text === null) return;
    const file = decodeBackup(text);
    if (!file.ok) {
      await store.ask({ ...BACKUP_ERROR[file.reason], actions: [{ label: '知道了', value: 'ok', primary: true }] });
      return;
    }
    const body = `文件里是：${summaryText(summarize(file.state))}。手机里现在的进度（${summaryText(summarize(store.snapshot.game))}）会先留着，可以在设置里换回来。`;
    if (await store.confirm('换成这份存档？', body, '换成这份')) await this.adopt(file.state, '存档已导入');
  }

  async restorePrevious(): Promise<void> {
    const { store, kv, slots } = this.deps;
    const previous = await slots.readRecovery(kv);
    if (!previous) {
      store.toast('没有可以换回的进度', 'error');
      return;
    }
    const body = `换回：${summaryText(summarize(previous))}。现在的进度会留着，可以再换回来。`;
    if (await store.confirm('换回之前的进度？', body, '换回')) await this.adopt(previous, '已换回之前的进度');
  }

  /** 每天一个文件，一小时内最多写一次。失败只记日志：玩家没有要求做这件事，也还有手动导出 */
  async autoBackup(): Promise<void> {
    const { store, files, kv, now } = this.deps;
    // 刚开的新局没有可备份的，还会盖掉当天有用的那份
    if (this.backingUp || store.snapshot.game.cards.length === 0) return;
    this.backingUp = true;
    try {
      if (!(await files.autoSupported())) return;
      const at = now();
      const last = await this.lastAuto();
      if (last !== null && at >= last && at - last < HOUR_MS) return;
      await files.autoBackup(autoBackupName(at), this.encoded());
      await kv.set(AUTO_BACKUP_KEY, String(at));
    } catch (err) {
      console.error('自动备份失败', err);
    } finally {
      this.backingUp = false;
    }
  }

  private async adopt(state: SaveState, done: string): Promise<void> {
    const { store, queue, kv, slots } = this.deps;
    // 先确认现在的进度真的写进了主存档，换下来的才是最新的
    if (!(await store.persist())) return;
    try {
      await queue.exclusive(async () => {
        await slots.adoptSave(kv, state);
        store.replaceGame(state);
      });
      store.toast(done);
    } catch (err) {
      console.error('换存档失败', err);
      store.toast('没有换成功，进度没有变', 'error');
    }
  }

  private encoded(): string {
    const { store, now, appVersion } = this.deps;
    return encodeBackup(store.snapshot.game, appVersion, now());
  }

  private async lastAuto(): Promise<number | null> {
    const raw = await this.deps.kv.get(AUTO_BACKUP_KEY).catch(() => null);
    const at = raw === null ? NaN : Number(raw);
    return Number.isFinite(at) ? at : null;
  }
}
