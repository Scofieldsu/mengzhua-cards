import { ECONOMY } from '../config/economy';
import { getStyle } from '../content';
import { getPet } from '../content/pets';
import { getItem, type Slot } from '../content/shop';
import { VARIANTS } from '../content/types';
import { emptyGames } from '../engine/park';
import type { CardInstance, PetState, SetAside } from '../engine/state';
import { petOk } from './schema';

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isStr = (x: unknown): x is string => typeof x === 'string';
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);

/** 字段齐全的卡，不管认不认识它的款式和工艺 */
const cardShaped = (c: unknown): c is CardInstance =>
  isObj(c) && isStr(c.id) && isStr(c.styleId) && isStr(c.variant) && isNum(c.obtainedAt) && (c.serial === undefined || isNum(c.serial));
const cardKnown = (c: CardInstance): boolean => getStyle(c.styleId) !== undefined && (VARIANTS as readonly string[]).includes(c.variant);

const petShaped = (p: unknown): p is PetState => isObj(p) && isStr(p.seriesId) && isObj(p.outfit) && Array.isArray(p.worn);
const snackCount = (x: unknown): x is number => isNum(x) && Number.isInteger(x) && x > 0;

/** 脱掉不认识的衣服，其余不动 */
function undressUnknown(pet: PetState): PetState {
  const known = (id: unknown): boolean => !isStr(id) || getItem(id) !== undefined;
  const outfit = Object.fromEntries(Object.entries(pet.outfit).map(([slot, id]) => [slot, known(id) ? id : null])) as Record<Slot, string | null>;
  return { ...pet, outfit, worn: pet.worn.filter(known) };
}

/** id 形如 c<n> 而编号不小于 nextCardId 的卡放回去，以后开盒会撞号 */
function idFits(id: string, nextCardId: unknown): boolean {
  const m = /^c(\d+)$/.exec(id);
  return !m || (isNum(nextCardId) && Number(m[1]) < nextCardId);
}

/**
 * 当前版本不认识的卡、宠物、衣服和零食挪进 setAside 单独存着，其余照常使用；
 * 以前挪进去、现在认识了的，放回原处。只管「不认识」，别的问题原样留给 validateSave 判。
 * 不改传进来的对象。
 */
export function repairSave(x: Obj): Obj {
  const { cards, pets, wall } = x;
  if (!Array.isArray(cards) || !isObj(pets) || !Array.isArray(pets.adopted) || !Array.isArray(pets.items) || !isObj(pets.snacks)) return x;
  const before = isObj(x.setAside) ? x.setAside : {};
  const aside: SetAside = { cards: [], pets: [], items: [], snacks: {} };

  // 卡
  const strange = cards.filter((c): c is CardInstance => cardShaped(c) && !cardKnown(c));
  const keptCards = strange.length > 0 ? cards.filter(c => !strange.includes(c as CardInstance)) : [...cards];
  const usedIds = new Set(keptCards.map(c => (isObj(c) ? c.id : undefined)));
  const movedIds = new Set(strange.map(c => c.id).filter(id => !usedIds.has(id)));
  for (const c of list(before.cards).filter(cardShaped)) {
    if (cardKnown(c) && !usedIds.has(c.id) && idFits(c.id, x.nextCardId)) {
      usedIds.add(c.id);
      keptCards.push(c);
    } else aside.cards.push(c);
  }
  aside.cards.push(...strange);

  // 衣服和玩具
  const unknownItem = (id: unknown): id is string => isStr(id) && getItem(id) === undefined;
  const items = pets.items.filter(id => !unknownItem(id));
  for (const id of new Set([...list(before.items).filter(isStr), ...pets.items.filter(unknownItem)])) {
    if (unknownItem(id)) aside.items.push(id);
    else if (!items.includes(id)) items.push(id);
  }

  // 零食：放回去时不超过库存上限，多出来的继续存着
  const snacks: Obj = {};
  for (const [id, count] of Object.entries(pets.snacks)) {
    if (getItem(id) === undefined && snackCount(count)) aside.snacks[id] = count;
    else snacks[id] = count;
  }
  for (const [id, count] of Object.entries(isObj(before.snacks) ? before.snacks : {})) {
    if (!snackCount(count)) continue;
    const have = isNum(snacks[id]) ? snacks[id] : 0;
    const back = getItem(id)?.kind === 'snack' ? Math.min(count, Math.max(0, ECONOMY.shop.maxSnackStock - have)) : 0;
    if (back > 0) snacks[id] = have + back;
    if (count > back) aside.snacks[id] = (aside.snacks[id] ?? 0) + count - back;
  }

  // 宠物
  const owned = new Set(items.filter(isStr));
  const adopted: unknown[] = [];
  for (const p of pets.adopted) {
    if (petShaped(p) && getPet(p.seriesId) === undefined) aside.pets.push(p);
    else adopted.push(petShaped(p) ? undressUnknown(p) : p);
  }
  for (const p of list(before.pets).filter(petShaped)) {
    const dressed = undressUnknown(p);
    const taken = adopted.some(a => isObj(a) && a.seriesId === p.seriesId);
    if (!taken && petOk(dressed, owned)) adopted.push(dressed);
    else aside.pets.push(p);
  }
  const today = isObj(pets.today) && isObj(pets.today.perPet)
    ? { ...pets.today, perPet: Object.fromEntries(Object.entries(pets.today.perPet).filter(([id]) => getPet(id) !== undefined)) }
    : pets.today;

  const out: Obj = { ...x, cards: keptCards, pets: { ...pets, adopted, items, snacks, today } };
  if (isObj(wall) && Array.isArray(wall.slots)) {
    out.wall = { ...wall, slots: wall.slots.map(id => (movedIds.has(id as string) ? null : id)) };
  }
  // 以后加了新的小游戏：旧存档里没有它的成绩，补一份空的
  if (isObj(x.park) && isObj(x.park.games)) out.park = { ...x.park, games: { ...emptyGames(), ...x.park.games } };
  const empty = aside.cards.length + aside.pets.length + aside.items.length + Object.keys(aside.snacks).length === 0;
  if (empty) delete out.setAside;
  else out.setAside = aside;
  return out;
}
