import { describe, expect, it } from 'vitest';
import { autoBackupName, decodeBackup, encodeBackup, exportName, summarize } from '../src/save/backup';
import { BACKUP_KEY, MAIN_KEY, RECOVERY_KEY, UNREADABLE_KEY, adoptSave, loadSave, memoryKV, readRecovery, restoreRecovery } from '../src/save/storage';
import { SaveQueue } from '../src/ui/saveQueue';
import { T0, card, days, freshState } from './helpers';

describe('备份文件', () => {
  const game = freshState({ coins: 888, cards: [card('cat-orange-01', 'daily', { id: 'c1' })], nextCardId: 2 });

  it('导出再导入，内容完全一样', () => {
    const r = decodeBackup(encodeBackup(game, '0.2.1', T0));
    expect(r).toEqual({ ok: true, state: game });
  });

  it('文件开头带 BOM、或者直接是存档原文，也能读', () => {
    expect(decodeBackup(`\uFEFF${encodeBackup(game, '0.2.1', T0)}`)).toEqual({ ok: true, state: game });
    expect(decodeBackup(JSON.stringify(game))).toEqual({ ok: true, state: game });
  });

  it('选错文件、内容坏了、来自更新的版本，分别说明', () => {
    expect(decodeBackup('hello')).toEqual({ ok: false, reason: 'not_backup' });
    expect(decodeBackup('{"app":"别的应用"}')).toEqual({ ok: false, reason: 'not_backup' });
    expect(decodeBackup('null')).toEqual({ ok: false, reason: 'not_backup' });
    expect(decodeBackup(encodeBackup({ ...game, coins: -5 }, '0.2.1', T0))).toEqual({ ok: false, reason: 'invalid' });
    expect(decodeBackup(encodeBackup({ ...game, version: 99 as never }, '9.0.0', T0))).toEqual({ ok: false, reason: 'future_version' });
  });

  it('文件名带日期；自动备份按星期轮换，最多 7 份', () => {
    expect(exportName(T0)).toBe('萌爪卡盒存档-20261130-0900.json');
    const names = Array.from({ length: 14 }, (_, i) => autoBackupName(T0 + days(i)));
    expect(names[0]).toBe('自动备份-周一.json');
    expect(new Set(names).size).toBe(7);
    expect(names[7]).toBe(names[0]);
  });

  it('摘要给确认框用', () => {
    expect(summarize(game)).toEqual({ cards: 1, coins: 888, pets: 0, createdAt: T0 });
  });
});

describe('换存档：换下来的那份不丢', () => {
  const current = freshState({ coins: 1, createdAt: T0 });
  const imported = freshState({ coins: 999, createdAt: T0 - days(30) });

  it('导入后主存档是新的，原来的进恢复位', async () => {
    const kv = memoryKV({ [MAIN_KEY]: JSON.stringify(current), [BACKUP_KEY]: JSON.stringify(current) });
    await adoptSave(kv, imported);
    const r = await loadSave(kv, T0);
    expect(r).toMatchObject({ source: 'main', corrupted: false });
    expect(r.state.coins).toBe(999);
    expect(JSON.parse(kv.data[BACKUP_KEY]!).coins).toBe(999);
    expect((await readRecovery(kv))!.coins).toBe(1);
  });

  it('找回：两份对调，再找回一次又换回来', async () => {
    const kv = memoryKV({ [MAIN_KEY]: JSON.stringify(current), [RECOVERY_KEY]: JSON.stringify(imported) });
    expect((await restoreRecovery(kv))!.coins).toBe(999);
    expect(JSON.parse(kv.data[MAIN_KEY]!).coins).toBe(999);
    expect((await readRecovery(kv))!.coins).toBe(1);
    expect((await restoreRecovery(kv))!.coins).toBe(1);
  });

  it('恢复位没有内容或读不出来时返回 null，主存档不动', async () => {
    const main = JSON.stringify(current);
    for (const bad of [undefined, '{oops', JSON.stringify({ ...imported, version: 99 })]) {
      const kv = memoryKV({ [MAIN_KEY]: main, ...(bad === undefined ? {} : { [RECOVERY_KEY]: bad }) });
      expect(await readRecovery(kv)).toBeNull();
      expect(await restoreRecovery(kv)).toBeNull();
      expect(kv.data[MAIN_KEY]).toBe(main);
    }
  });

  it('恢复位里原来有一份读不出来的，挪到别处，不被盖掉', async () => {
    const unreadable = JSON.stringify({ ...imported, version: 99 });
    const kv = memoryKV({ [MAIN_KEY]: JSON.stringify(current), [RECOVERY_KEY]: unreadable });
    await adoptSave(kv, imported);
    expect(kv.data[UNREADABLE_KEY]).toBe(unreadable);
    expect((await readRecovery(kv))!.coins).toBe(1);
  });

  it('先存好换下来的那份再写主存档：写恢复位失败时主存档不动', async () => {
    const kv = memoryKV({ [MAIN_KEY]: JSON.stringify(current) });
    const failing = { get: kv.get, set: async (k: string, v: string) => { if (k === RECOVERY_KEY) throw new Error('满了'); await kv.set(k, v); } };
    await expect(adoptSave(failing, imported)).rejects.toThrow('满了');
    expect(JSON.parse(kv.data[MAIN_KEY]!).coins).toBe(1);
  });
});

describe('存档队列：独占', () => {
  it('等前面的写完再跑，期间排进来的旧存档丢掉，之后恢复正常', async () => {
    const written: number[] = [];
    const queue = new SaveQueue(async s => { await Promise.resolve(); written.push(s.coins); });
    const first = queue.save(freshState({ coins: 1 }));
    const order: string[] = [];
    let stale: Promise<boolean> | null = null;
    const done = queue.exclusive(async () => {
      order.push(`写过 ${written.join()}`);
      stale = queue.save(freshState({ coins: 2 }));
      await Promise.resolve();
      return 'ok';
    });
    expect(await done).toBe('ok');
    expect(await first).toBe(true);
    expect(await stale!).toBe(true);
    expect(order).toEqual(['写过 1']);
    await queue.save(freshState({ coins: 3 }));
    expect(written).toEqual([1, 3]);
  });

  it('独占的操作失败时，期间排队的存档照常写，错误交给调用方', async () => {
    const written: number[] = [];
    const queue = new SaveQueue(async s => { written.push(s.coins); });
    let queued: Promise<boolean> | null = null;
    await expect(queue.exclusive(async () => {
      queued = queue.save(freshState({ coins: 7 }));
      throw new Error('换不了');
    })).rejects.toThrow('换不了');
    expect(await queued!).toBe(true);
    expect(written).toEqual([7]);
  });
});
