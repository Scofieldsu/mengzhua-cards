import { describe, expect, it } from 'vitest';
import { emptyPark, mondayKey } from '../src/engine/park';
import type { SaveState } from '../src/engine/state';
import { decodeBackup } from '../src/save/backup';
import { BACKUP_KEY, MAIN_KEY, RECOVERY_KEY, loadSave, memoryKV, writeSave } from '../src/save/storage';

/**
 * 已经发出去的每个版本，用它自己的代码玩出来的存档。发新版时把这个版本的也加进来，旧的不要改也不要删：
 * 手机上覆盖安装后读到的就是这样的内容。
 */
const SAVES = import.meta.glob<string>('./fixtures/saves/*.json', { eager: true, query: '?raw', import: 'default' });

describe('旧版本的存档覆盖安装后都在', () => {
  it('每个发过的版本都有样本', () => {
    const names = Object.keys(SAVES).map(f => f.split('/').at(-1));
    expect(names).toEqual(expect.arrayContaining(['v0.1.0-day1.json', 'v0.1.0-month.json', 'v0.2.0-day1.json', 'v0.2.0-month.json', 'v0.2.1-day1.json', 'v0.2.1-month.json', 'v0.3.0-day1.json', 'v0.3.0-month.json']));
  });

  it.each(Object.entries(SAVES))('%s：读得出来，进度一样不少，再存一次也不变', async (_, raw) => {
    const old = JSON.parse(raw) as SaveState;
    const kv = memoryKV({ [MAIN_KEY]: raw });
    const r = await loadSave(kv, old.createdAt);
    expect(r).toMatchObject({ source: 'main', corrupted: false, mainProblem: null });
    const { state } = r;
    expect(state.setAside).toBeUndefined();
    expect(state.createdAt).toBe(old.createdAt);
    expect(state.coins).toBe(old.coins);
    expect(state.tickets).toEqual(old.tickets);
    expect(state.cards).toEqual(old.cards);
    expect(state.pity).toEqual(old.pity);
    expect(state.wall).toEqual(old.wall);
    expect(state.checkin).toEqual(old.checkin);
    expect(state.rewards).toEqual(old.rewards);
    expect(state.pets.adopted).toEqual(old.pets.adopted);
    expect(state.pets.items).toEqual(old.pets.items);
    expect(state.pets.snacks).toEqual(old.pets.snacks);
    // 0.4.0 之前没有乐园：补一个空的，从 1 级开始
    expect(state.park).toEqual(old.park ?? emptyPark(old.daily.date, mondayKey(new Date(`${old.daily.date}T12:00:00`).getTime())));

    await writeSave(kv, state);
    // 认作同一局：旧的那份转成备份，没有被当成别人的存档挪走
    expect(kv.data[BACKUP_KEY]).toBe(raw);
    expect(RECOVERY_KEY in kv.data).toBe(false);
    expect((await loadSave(kv, old.createdAt)).state).toEqual(state);
    expect(decodeBackup(raw)).toEqual({ ok: true, state });
  });
});
