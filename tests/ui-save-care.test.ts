import { describe, expect, it } from 'vitest';
import type { SaveFiles } from '../src/native/saveFiles';
import { decodeBackup, encodeBackup } from '../src/save/backup';
import { MAIN_KEY, adoptSave, memoryKV, readRecovery, writeSave } from '../src/save/storage';
import type { SaveState } from '../src/engine/state';
import { SaveCare } from '../src/ui/saveCare';
import { SaveQueue } from '../src/ui/saveQueue';
import { Store } from '../src/ui/store';
import { T0, card, constRng, days, freshState, hours } from './helpers';

function setup(game: SaveState, opts: { auto?: boolean; pick?: string | null; fail?: boolean } = {}) {
  let now = T0;
  const kv = memoryKV({ [MAIN_KEY]: JSON.stringify(game) });
  const exported: { name: string; text: string }[] = [];
  const auto: { name: string; text: string }[] = [];
  const files: SaveFiles = {
    exportFile: async (name, text) => {
      if (opts.fail) throw new Error('没有文件管理器');
      exported.push({ name, text });
      return true;
    },
    importFile: async () => opts.pick ?? null,
    autoSupported: async () => opts.auto ?? true,
    autoBackup: async (name, text) => {
      if (opts.fail) throw new Error('写不进去');
      auto.push({ name, text });
    },
  };
  const queue = new SaveQueue(s => writeSave(kv, s));
  const store = new Store(game, { now: () => now, rng: constRng(0.5), save: s => queue.save(s) });
  const care = new SaveCare({ store, queue, kv, slots: { readRecovery, adoptSave }, files, now: () => now, appVersion: '0.2.1' });
  /** 自动回答弹出来的对话框，并记下标题 */
  const titles: string[] = [];
  const seen = new Set<number>();
  const answerWith = (value: string) => store.subscribe(() => {
    const d = store.snapshot.dialogs[0];
    if (!d || seen.has(d.id)) return;
    seen.add(d.id);
    titles.push(d.title);
    // store.ask 先通知再登记等待的人，晚一步再回答
    queueMicrotask(() => store.answer(d.id, value));
  });
  return { kv, store, care, exported, auto, titles, answerWith, setNow: (t: number) => { now = t; }, toasts: () => store.snapshot.toasts.map(t => t.text) };
}

const mine = () => freshState({ coins: 10, cards: [card('cat-orange-01', 'daily', { id: 'c1' })], nextCardId: 2 });
const other = () => freshState({ coins: 7777, createdAt: T0 - days(9), cards: [card('cat-orange-02', 'daily', { id: 'c1' })], nextCardId: 2 });

describe('导出和导入', () => {
  it('导出当前进度，文件能读回来', async () => {
    const t = setup(mine());
    await t.care.exportSave();
    expect(t.exported[0]!.name).toBe('萌爪卡盒存档-20261130-0900.json');
    expect(decodeBackup(t.exported[0]!.text)).toMatchObject({ ok: true, state: { coins: 10 } });
    expect(t.toasts()).toContain('存档已导出');
  });

  it('导出失败要告诉玩家', async () => {
    const t = setup(mine(), { fail: true });
    await t.care.exportSave();
    expect(t.toasts()).toContain('导出失败，请再试一次');
  });

  it('导入：确认后换成新进度，旧进度能找回，之后的动作写在新进度上', async () => {
    const t = setup(mine(), { pick: encodeBackup(other(), '0.2.1', T0) });
    t.answerWith('ok');
    await t.care.importSave();
    expect(t.titles).toEqual(['换成这份存档？']);
    expect(t.store.snapshot.game.coins).toBe(7777);
    expect(JSON.parse(t.kv.data[MAIN_KEY]!).coins).toBe(7777);
    await t.store.dispatch({ type: 'updateSettings', patch: { haptics: false } });
    expect(JSON.parse(t.kv.data[MAIN_KEY]!)).toMatchObject({ coins: 7777, settings: { haptics: false } });
    expect((await readRecovery(t.kv))!.coins).toBe(10);

    expect((await t.care.info()).previous).toMatchObject({ coins: 10, cards: 1 });
    await t.care.restorePrevious();
    expect(t.store.snapshot.game.coins).toBe(10);
  });

  it('取消确认、没选文件：什么都不变', async () => {
    const t = setup(mine(), { pick: encodeBackup(other(), '0.2.1', T0) });
    t.answerWith('cancel');
    await t.care.importSave();
    expect(t.store.snapshot.game.coins).toBe(10);
    const none = setup(mine(), { pick: null });
    await none.care.importSave();
    expect(none.store.snapshot.dialogs).toEqual([]);
    expect(none.store.snapshot.game.coins).toBe(10);
  });

  it('选错文件或版本太新，说明原因，进度不动', async () => {
    for (const [pick, title] of [
      ['随便一段文字', '这不是萌爪卡盒的存档'],
      [encodeBackup({ ...other(), version: 99 as never }, '9.0.0', T0), '存档版本太新'],
      [encodeBackup({ ...other(), coins: -1 }, '0.2.1', T0), '这份存档读不出来'],
    ] as const) {
      const t = setup(mine(), { pick });
      t.answerWith('ok');
      await t.care.importSave();
      expect(t.titles).toEqual([title]);
      expect(t.store.snapshot.game.coins).toBe(10);
    }
  });
});

describe('自动备份', () => {
  it('第一次就备份，一小时内不重复，过了一小时再写', async () => {
    const t = setup(mine());
    await t.care.autoBackup();
    await t.care.autoBackup();
    expect(t.auto.map(a => a.name)).toEqual(['自动备份-周一.json']);
    expect(decodeBackup(t.auto[0]!.text)).toMatchObject({ ok: true, state: { coins: 10 } });
    t.setNow(T0 + hours(1));
    await t.care.autoBackup();
    expect(t.auto).toHaveLength(2);
    expect((await t.care.info()).auto).toEqual({ supported: true, last: T0 + hours(1) });
  });

  it('还没开过盒的新局不备份，免得盖掉有用的', async () => {
    const t = setup(freshState());
    await t.care.autoBackup();
    expect(t.auto).toEqual([]);
  });

  it('手机时间被调回去时照样备份', async () => {
    const t = setup(mine());
    await t.care.autoBackup();
    t.setNow(T0 - days(3));
    await t.care.autoBackup();
    expect(t.auto).toHaveLength(2);
  });

  it('系统不支持或写失败时不打扰玩家，也不算备份过', async () => {
    const old = setup(mine(), { auto: false });
    await old.care.autoBackup();
    expect(old.auto).toEqual([]);
    expect((await old.care.info()).auto).toEqual({ supported: false, last: null });
    const broken = setup(mine(), { fail: true });
    await broken.care.autoBackup();
    expect(broken.toasts()).toEqual([]);
    expect((await broken.care.info()).auto.last).toBeNull();
  });
});
