import { expect, test, type Page } from '@playwright/test';
import type { GameId } from '../../src/config/park';
import { PHONE, openApp, savedGame, watchErrors } from './app-helpers';

test.use({ viewport: PHONE });
test.describe.configure({ timeout: 120_000 });

const GAMES: GameId[] = ['merge', 'match3', 'catch', 'memory', 'duel', 'defense'];

async function start(page: Page): Promise<{ seed: number; level: number }> {
  await page.getByTestId('start').click();
  const play = page.locator('.mzg-play');
  await expect(play).toBeVisible();
  return { seed: Number(await play.getAttribute('data-seed')), level: Number(await play.getAttribute('data-level')) };
}
const phase = (page: Page) => page.locator('[data-screen="game"]');
const canvas = async (page: Page) => {
  await expect(page.locator('.mzg-canvas')).toBeVisible();
  return (await page.locator('.mzg-canvas').boundingBox())!;
};

for (const game of GAMES) {
  test(`开始页截图：${game}`, async ({ page }) => {
    const errors = watchErrors(page);
    await openApp(page, `save=mid&route=game:${game}`);
    await expect(phase(page)).toHaveAttribute('data-phase', 'menu');
    // 第一次玩，玩法是展开的
    await expect(page.locator('.mzg-rules')).toBeVisible();
    await expect(page.locator('.mz-nav')).toHaveCSS('opacity', '0');
    await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>('.mzg img')].every(i => i.complete));
    await expect(page).toHaveScreenshot(`game-${game}.png`);
    expect(errors).toEqual([]);
  });
}

test('消消乐：照着算好的走法打过第 1 关，结算发奖、记星，下一关解锁', async ({ page }) => {
  const errors = watchErrors(page);
  await openApp(page, 'save=mid&route=game:match3');
  const run = await start(page);
  const box = await canvas(page);
  const k = box.width / 8;
  const at = (i: number) => [box.x + ((i % 8) + 0.5) * k, box.y + (Math.floor(i / 8) + 0.5) * k] as const;
  const moves = await page.evaluate(r => window.__mzDev!.bots.match3(r.level, r.seed), run);
  for (const m of moves) {
    await page.mouse.move(...at(m.a));
    await page.mouse.down();
    await page.mouse.move(...at(m.b), { steps: 3 });
    await page.mouse.up();
    await page.waitForTimeout(250 + m.steps * 320);
  }
  const result = page.getByTestId('result');
  await expect(result.getByRole('heading')).toHaveText('第 1 关过关！');
  const save = (await savedGame(page))!;
  expect(save.park.games.match3.stars).toHaveLength(1);
  expect(save.park.games.match3.best).toBeGreaterThan(0);
  expect(save.park.day.counts['win:match3']).toBe(1);
  expect(save.coins).toBeGreaterThan(12_860);
  // 升级弹窗盖在结算上，先收掉
  const party = page.getByTestId('celebration');
  if (await party.count()) await party.getByRole('button', { name: '好的' }).click();
  await result.getByRole('button', { name: '下一关' }).click();
  await expect(phase(page)).toHaveAttribute('data-phase', 'menu');
  await expect(page.getByTestId('start')).toHaveText('开始第 2 关');
  await expect(page.locator('.mzg-levels button').first()).toHaveAttribute('aria-label', /第 1 关，\d 颗星/);
  expect(errors).toEqual([]);
});

test('翻卡：全找到过关，三颗星；用的是自己的卡面', async ({ page }) => {
  const errors = watchErrors(page);
  await openApp(page, 'save=mid&route=game:memory');
  const run = await start(page);
  const pairs = await page.evaluate(r => window.__mzDev!.bots.memory(r.level, r.seed), run);
  const card = (i: number) => page.locator(`.mzg-flip[data-cell="${i}"]`);
  await card(pairs[0]![0]).click();
  await expect(card(pairs[0]![0]).locator('img, svg').last()).toBeVisible();
  await card(pairs[0]![1]).click();
  for (const [a, b] of pairs.slice(1)) {
    await card(a).click();
    await card(b).click();
  }
  await expect(page.getByTestId('result').locator('.stars')).toHaveAttribute('aria-label', '3 颗星');
  expect((await savedGame(page))!.park.games.memory).toMatchObject({ plays: 1, stars: [3] });
  expect(errors).toEqual([]);
});

test('萌宠小队：换一只上场，打赢第 1 关', async ({ page }) => {
  const errors = watchErrors(page);
  await openApp(page, 'save=mid&route=game:duel');
  const slot = page.locator('[data-slot="0"]');
  const before = await slot.textContent();
  await slot.click();
  await page.locator('[data-member]').first().click();
  await expect(slot).not.toHaveText(before!);
  await page.getByRole('button', { name: '自动组队' }).click();
  await start(page);
  await expect(page.locator('.mzg-foe .intent').first()).toBeVisible();
  const end = page.getByRole('button', { name: '结束回合' });
  for (let i = 0; i < 80 && (await phase(page).getAttribute('data-phase')) === 'playing'; i++) {
    // 能打就打第一个还站着的，轮着换人；没点数了就结束回合
    const pets = page.locator('.mzg-mate:not([disabled])');
    if ((await pets.count()) > 0) await pets.nth(i % (await pets.count())).click({ timeout: 2000 }).catch(() => {});
    const foe = page.locator('.mzg-foe:not([disabled])').first();
    if (await foe.count()) await foe.click({ timeout: 2000 }).catch(() => {});
    else if (await end.isEnabled().catch(() => false)) await end.click();
    await page.waitForTimeout(350);
  }
  await expect(page.getByTestId('result').getByRole('heading')).toHaveText('第 1 关过关！');
  expect((await savedGame(page))!.park.games.duel.stars).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('守护小鱼干：照自动玩家的位置放，守住第 1 关', async ({ page }) => {
  const errors = watchErrors(page);
  await openApp(page, 'save=mid&route=game:defense');
  const run = await start(page);
  const plan = await page.evaluate(r => window.__mzDev!.bots.defense(r.level, r.seed), run);
  expect(plan.won).toBe(true);
  const box = await canvas(page);
  const k = box.width / plan.cols;
  const tap = (col: number, row: number) => page.mouse.click(box.x + (col + 0.5) * k, box.y + (row + 0.5) * k);
  await page.getByRole('button', { name: '1 倍速' }).click();
  const todo = [...plan.guards];
  const go = page.getByRole('button', { name: '开始这一波' });
  for (let i = 0; i < 400 && (await phase(page).getAttribute('data-phase')) === 'playing'; i++) {
    const g = todo[0];
    const shop = g && page.locator(`[data-guard="${g.kind}"]:not(.poor)`);
    if (g && shop && (await shop.count())) {
      await shop.click();
      await tap(g.col, g.row);
      todo.shift();
    } else if (await go.isEnabled().catch(() => false)) await go.click();
    await page.waitForTimeout(200);
  }
  await expect(page.getByTestId('result').getByRole('heading')).toHaveText('第 1 关过关！');
  expect(errors).toEqual([]);
});

test('接零食：站着不动玩完一分钟，输了也给一点；按返回是暂停，切后台自动暂停', async ({ page }) => {
  const errors = watchErrors(page);
  await page.clock.install({ time: new Date('2026-12-01T10:00:00') });
  await openApp(page, 'save=mid&route=game:catch');
  await start(page);
  await canvas(page);
  await page.clock.runFor(5000);
  const left = page.locator('.mzg-stat').last();
  await page.evaluate(() => window.__mzApp!.store.leaveImmersive());
  await expect(page.getByTestId('paused')).toBeVisible();
  const shown = await left.textContent();
  await page.clock.runFor(5000);
  await expect(left).toHaveText(shown!);
  await page.getByRole('button', { name: '继续' }).click();
  await page.clock.runFor(2000);
  await expect(left).not.toHaveText(shown!);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.getByTestId('paused')).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.getByRole('button', { name: '继续' }).click();
  await page.clock.runFor(70_000);
  await expect(page.getByTestId('result').getByRole('heading')).toHaveText('再来一次会更好');
  expect((await savedGame(page))!.park.games.catch.plays).toBe(1);
  expect(errors).toEqual([]);
});

test('合成大萌宠：一直放同一边会堆满结束；中途退出不发奖、不记局数', async ({ page }) => {
  const errors = watchErrors(page);
  await page.clock.install({ time: new Date('2026-12-01T10:00:00') });
  await openApp(page, 'save=mid&route=game:merge');
  await start(page);
  await canvas(page);
  await page.getByRole('button', { name: '暂停' }).click();
  await page.getByRole('button', { name: '退出这一局' }).click();
  await expect(phase(page)).toHaveAttribute('data-phase', 'menu');
  expect((await savedGame(page))!.park.games.merge.plays).toBe(0);
  await start(page);
  const box = await canvas(page);
  for (let i = 0; i < 160 && (await phase(page).getAttribute('data-phase')) === 'playing'; i++) {
    await page.mouse.move(box.x + 24 + ((i * 131) % (box.width - 48)), box.y + 60);
    await page.mouse.down();
    await page.mouse.up();
    await page.clock.runFor(650);
  }
  await expect(page.getByTestId('result')).toBeVisible();
  const { merge } = (await savedGame(page))!.park.games;
  expect(merge.plays).toBe(1);
  expect(merge.best).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('小屏手机（360×640）：每个小游戏进行中都没有被切掉的按钮', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  for (const game of GAMES) {
    await openApp(page, `save=mid&route=game:${game}`);
    await start(page);
    await page.waitForTimeout(500);
    const out = await page.evaluate(() =>
      [...document.querySelectorAll('.mzg-play button, .mzg-play canvas, .mzg-play .mzg-stat')]
        .map(e => ({ text: e.className + ' ' + (e.textContent ?? ''), r: e.getBoundingClientRect() }))
        .filter(({ r }) => r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)
        .map(x => x.text));
    expect(out, game).toEqual([]);
  }
});
