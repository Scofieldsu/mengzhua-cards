import { describe, expect, it } from 'vitest';
import { ANIMALS, SERIES, V2_SERIES } from '../src/content';

describe('第二版系列清单', () => {
  it('包含已选定的 20 个系列，分类和画风正确；新系列接在后面', () => {
    expect(V2_SERIES.map(s => s.id)).toEqual([
      'cat-maine', 'cat-abyssinian', 'cat-devon',
      'dog-shiba', 'dog-corgi', 'dog-golden', 'dog-husky',
      'dog-samoyed', 'dog-bichon', 'dog-border',
      'other-red-panda', 'other-penguin', 'other-rabbit', 'other-hamster',
      'other-panda', 'other-otter', 'other-duck', 'other-capybara', 'other-hedgehog', 'other-seal',
    ]);
    expect(V2_SERIES.filter(s => s.animalId === 'cat')).toHaveLength(3);
    expect(V2_SERIES.filter(s => s.animalId === 'dog')).toHaveLength(7);
    expect(V2_SERIES.filter(s => s.animalId === 'other')).toHaveLength(10);
    expect(V2_SERIES.filter(s => s.art === 'chibi').map(s => s.id)).toEqual(['dog-samoyed', 'dog-bichon', 'dog-border', 'other-hedgehog', 'other-seal']);
    expect(ANIMALS.find(a => a.id === 'other')?.name).toBe('其他宠物');
  });

  it('每张卡有自己的名字、台词和签名，台词不重复', () => {
    const styles = V2_SERIES.flatMap(s => s.styles);
    expect(new Set(styles.map(st => st.quote)).size).toBe(180);
    for (const series of V2_SERIES) expect(new Set(series.styles.map(st => st.name)).size, series.id).toBe(9);
    for (const st of styles) {
      expect([...st.name].length, st.id).toBeLessThanOrEqual(8);
      expect([...st.quote].length, st.id).toBeLessThanOrEqual(12);
    }
  });

  it('乐园解锁的四个系列：以前能开的系列不能带这个限制', () => {
    expect(SERIES.filter(s => s.parkLevel !== undefined).map(s => [s.id, s.parkLevel])).toEqual([
      ['other-otter', 5], ['other-duck', 10], ['other-capybara', 15], ['other-seal', 20],
    ]);
  });

  it('每个系列预留九款且不占用第一版存档 ID', () => {
    const firstIds = new Set(SERIES.slice(0, 7).flatMap(s => s.styles.map(st => st.id)));
    for (const series of V2_SERIES) {
      expect(series.styles).toHaveLength(9);
      expect(series.styles.filter(st => st.rarity === 'n')).toHaveLength(5);
      expect(series.styles.filter(st => st.rarity === 'r')).toHaveLength(3);
      expect(series.styles.filter(st => st.rarity === 'sp')).toHaveLength(1);
      for (const style of series.styles) expect(firstIds.has(style.id)).toBe(false);
    }
  });
});
