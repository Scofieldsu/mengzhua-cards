import { describe, expect, it } from 'vitest';
import type { SaveState } from '../src/engine/state';
import { migrate } from '../src/save/migrate';
import { MAIN_KEY, loadSave, memoryKV } from '../src/save/storage';
import { T0, card, freshState } from './helpers';

type Raw = Record<string, unknown>;

/** 按存档在手机里的样子过一遍 JSON */
const raw = (s: unknown): Raw => JSON.parse(JSON.stringify(s)) as Raw;

/** 一份正常存档，再混进这个版本不认识的卡、宠物、衣服和零食 */
function withStrangers(): SaveState {
  const known = card('cat-orange-01', 'daily', { id: 'c1' });
  const stranger = card('dragon-ice-01', 'daily', { id: 'c2' });
  const s = freshState({ coins: 4321, cards: [known, stranger], nextCardId: 3 });
  s.wall.slots[0] = 'c1';
  s.wall.slots[1] = 'c2';
  s.pets = {
    adopted: [
      { seriesId: 'cat-orange', name: '橘子', affinity: 50, giftedLevel: 2, outfit: { head: 'dragon-hat', neck: 'scarf', body: null }, worn: ['scarf', 'dragon-hat'], adoptedAt: T0 },
      { seriesId: 'dragon-ice', name: '小龙', affinity: 90, giftedLevel: 2, outfit: { head: null, neck: null, body: null }, worn: [], adoptedAt: T0 },
    ],
    items: ['scarf', 'dragon-hat'],
    snacks: { fish: 2, 'dragon-fruit': 5 },
    today: { date: s.daily.date, perPet: { 'cat-orange': { pats: 1, snacks: 0, toys: [] }, 'dragon-ice': { pats: 2, snacks: 0, toys: [] } } },
  };
  return s;
}

describe('不认识的内容单独存放，不作废整份存档', () => {
  it('混进一张不认识的卡，其余进度都在，不会新开一局', async () => {
    const r = await loadSave(memoryKV({ [MAIN_KEY]: JSON.stringify(withStrangers()) }), T0);
    expect(r).toMatchObject({ source: 'main', corrupted: false, mainProblem: null });
    expect(r.state.coins).toBe(4321);
    expect(r.state.cards.map(c => c.id)).toEqual(['c1']);
    expect(r.state.wall.slots.slice(0, 2)).toEqual(['c1', null]);
  });

  it('卡、宠物、衣服和零食原样收进 setAside，身上的未知衣服脱掉', () => {
    const before = withStrangers();
    const s = migrate(raw(before))!;
    expect(s.setAside).toEqual({ cards: [before.cards[1]], pets: [before.pets.adopted[1]], items: ['dragon-hat'], snacks: { 'dragon-fruit': 5 } });
    expect(s.pets.adopted.map(p => p.seriesId)).toEqual(['cat-orange']);
    expect(s.pets.adopted[0]!.outfit).toEqual({ head: null, neck: 'scarf', body: null });
    expect(s.pets.adopted[0]!.worn).toEqual(['scarf']);
    expect(s.pets.items).toEqual(['scarf']);
    expect(s.pets.snacks).toEqual({ fish: 2 });
    expect(Object.keys(s.pets.today.perPet)).toEqual(['cat-orange']);
  });

  it('存一次再读，单独存放的东西还在', () => {
    const once = migrate(raw(withStrangers()))!;
    expect(migrate(raw(once))).toEqual(once);
  });

  it('换到认识它们的版本，自动放回去，setAside 消失', () => {
    const s = freshState({ cards: [card('cat-orange-01', 'daily', { id: 'c1' })], nextCardId: 3 });
    const pet = { seriesId: 'cat-sweets', name: '团子', affinity: 0, giftedLevel: 1, outfit: { head: null, neck: null, body: null }, worn: [], adoptedAt: T0 };
    s.setAside = { cards: [card('cat-orange-02', 'daily', { id: 'c2' })], pets: [pet], items: ['bow'], snacks: { fish: 3 } };
    const back = migrate(raw(s))!;
    expect(back.cards.map(c => c.id)).toEqual(['c1', 'c2']);
    expect(back.pets.adopted.map(p => p.seriesId)).toEqual(['cat-sweets']);
    expect(back.pets.items).toEqual(['bow']);
    expect(back.pets.snacks).toEqual({ fish: 3 });
    expect('setAside' in back).toBe(false);
  });

  it('放回去会撞上已有的卡或宠物时继续单独存着', () => {
    const s = freshState({ cards: [card('cat-orange-01', 'daily', { id: 'c1' })], nextCardId: 2 });
    const twin = card('cat-orange-02', 'daily', { id: 'c1' });
    s.setAside = { cards: [twin], pets: [], items: [], snacks: {} };
    const back = migrate(raw(s))!;
    expect(back.cards).toHaveLength(1);
    expect(back.setAside!.cards).toEqual([twin]);
  });

  it('没有陌生内容的存档原样通过，不多出字段', () => {
    expect(migrate(raw(freshState()))).toEqual(freshState());
  });

  it('真正坏掉的存档仍然不收', () => {
    const s = raw(withStrangers());
    expect(migrate({ ...s, coins: -1 })).toBeNull();
    expect(migrate({ ...s, cards: 'oops' })).toBeNull();
    expect(migrate({ ...s, cards: [{ id: 'c1' }] })).toBeNull();
    expect(migrate({ ...s, pets: null })).toBeNull();
  });
});
