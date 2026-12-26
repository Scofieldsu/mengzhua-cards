import { expect, test, type Page } from '@playwright/test';
import { PHONE, cardsReady, openApp, savedGame, watchErrors } from './app-helpers';

test.use({ viewport: PHONE });

const task = (page: Page, id: string) => page.locator(`.mz-task[data-task="${id}"]`);
const dot = (page: Page) => page.locator('.mz-nav [data-tab="park"] .mz-dot');
const daily = (page: Page) => page.getByTestId('daily').locator('.mz-task-btn');

test('乐园截图：等级、六个小游戏、签到（中期存档，今天还没签到）', async ({ page }) => {
  const errors = watchErrors(page);
  await openApp(page, 'save=mid&route=park');
  await expect(page.locator('.mz-park-games button')).toHaveCount(6);
  await expect(page.locator('.mz-day')).toHaveCount(7);
  await expect(page).toHaveScreenshot('app-park.png');
  await page.getByTestId('weekly').scrollIntoViewIfNeeded();
  await expect(page).toHaveScreenshot('app-park-tasks.png');
  expect(errors).toEqual([]);
});

test('签到：得币、按钮置灰，导航上的红点消失', async ({ page }) => {
  await openApp(page, 'save=mid&route=park');
  await expect(dot(page)).toHaveCount(1);
  await page.getByRole('button', { name: '签到领 +250 爪爪币' }).click();
  await expect(page.locator('.mz-toast')).toHaveText('签到 +250 爪爪币');
  await expect(page.locator('[data-screen="park"]').getByTestId('coins')).toHaveText('13,110');
  await expect(page.getByRole('button', { name: '今天已签到' })).toBeDisabled();
  await expect(page.locator('.mz-day[data-day="4"]')).toHaveClass(/done/);
  await expect(page.locator('.mz-day[data-day="5"]')).toHaveClass(/tomorrow/);
  await expect(dot(page)).toHaveCount(0);
  expect((await savedGame(page))!.checkin.dayIndex).toBe(4);
});

test('做完任务领奖励，五项都完成再领全勤', async ({ page }) => {
  await openApp(page, 'save=mid&route=park');
  await page.evaluate(async () => {
    const { store } = window.__mzApp!;
    await store.dispatch({ type: 'checkin' });
    await store.dispatch({ type: 'openBox', seriesId: 'cat-orange', tier: 'premium', useTicket: true });
    await store.dispatch({ type: 'breakDown', cardIds: ['c3'] });
  });
  // 这一天抽到的是：收取、分解、赢 2 局、5 颗星、玩 1 局守护小鱼干
  await expect(daily(page)).toHaveText(['已领', '领取', '领取', '领取', '去玩', '领取']);
  await expect(task(page, 'all').getByRole('button')).toBeDisabled();
  await page.evaluate(async () => {
    const { store } = window.__mzApp!;
    const result = { score: 500, stars: 3, won: true, progress: 1, seconds: 90 };
    await store.dispatch({ type: 'finishGame', result: { ...result, game: 'defense', level: 1 } });
    await store.dispatch({ type: 'finishGame', result: { ...result, game: 'merge', level: 0 } });
  });
  await page.getByTestId('celebration').getByRole('button', { name: '好的' }).click();
  await expect(daily(page)).toHaveText(['已领', '领取', '领取', '领取', '领取', '领取']);
  await expect(dot(page)).toHaveCount(1);
  for (const id of ['breakdown1', 'win2', 'stars5', 'defense1']) await task(page, id).getByRole('button', { name: '领取' }).click();
  await task(page, 'all').getByRole('button', { name: '领取' }).click();
  await expect(page.locator('.mz-toast').last()).toHaveText('领取 +150 爪爪币');
  await expect(daily(page)).toHaveText(Array(6).fill('已领'));
  await expect(dot(page)).toHaveCount(0);
  expect((await savedGame(page))!.daily.claimed).toEqual(['collect1', 'breakdown1', 'win2', 'stars5', 'defense1', 'all']);
});

test('没做完的任务直接带去该去的地方', async ({ page }) => {
  await openApp(page, 'save=mid&route=park');
  await task(page, 'breakdown1').getByRole('button', { name: '去分解' }).click();
  await expect(page.locator('.mz-app')).toHaveAttribute('data-route', 'dex');
  await page.locator('.mz-nav [data-tab="park"]').click();
  await task(page, 'defense1').getByRole('button', { name: '去玩' }).click();
  await expect(page.locator('[data-screen="game"]')).toHaveAttribute('data-game', 'defense');
  await page.getByRole('button', { name: '返回' }).click();
  await expect(page.locator('[data-screen="park"]')).toBeVisible();
});

test('碎片换卡：挑一张没有的，换到手，碎片扣掉', async ({ page }) => {
  const errors = watchErrors(page);
  await openApp(page, 'save=mid&route=park');
  await page.evaluate(() => {
    const { store } = window.__mzApp!;
    const s = structuredClone(store.snapshot.game);
    s.park.shards = 43;
    store.replaceGame(s);
    store.go({ name: 'park' });
  });
  await expect(page.locator('.mz-shard-entry .mz-dot')).toHaveCount(1);
  await page.locator('.mz-shard-entry').click();
  await cardsReady(page);
  await expect(page).toHaveScreenshot('app-shards.png');
  const first = page.locator('.mz-shard-grid button').first();
  await first.click();
  await page.getByTestId('dialog').getByRole('button').last().click();
  await expect.poll(async () => (await savedGame(page))!.park.shards).toBe(3);
  expect((await savedGame(page))!.cards).toHaveLength(17);
  await expect(page.locator('.mz-shard-grid button').first()).toBeDisabled();
  expect(errors).toEqual([]);
});

test('升级弹窗：礼物和解锁的系列', async ({ page }) => {
  await openApp(page, 'save=mid&route=park');
  await page.evaluate(async () => {
    const { store } = window.__mzApp!;
    const s = structuredClone(store.snapshot.game);
    s.park.xp = 359;
    s.park.giftedLevel = 4;
    store.replaceGame(s);
    store.go({ name: 'park' });
    await store.dispatch({ type: 'finishGame', result: { game: 'merge', level: 0, score: 900, stars: 1, won: true, progress: 1, seconds: 90 } });
  });
  const modal = page.getByTestId('celebration');
  await expect(modal.getByRole('heading')).toContainText('5 级');
  await expect(modal.locator('li')).toHaveText(['+180 爪爪币', '精品盒免费券 ×1', '解锁「海獭系列」']);
  await expect(page).toHaveScreenshot('app-celebrate-park.png');
  await modal.getByRole('button', { name: '好的' }).click();
  await expect(modal).toHaveCount(0);
});
