import { describe, expect, it } from 'vitest';
import { fixtureNow, midGame } from '../dev/fixtures';
import { localDateKey } from '../src/engine/time';
import { PARK } from '../src/config/park';
import { TASK_GOTO, checkinButton, checkinDays, rewardText, taskRows } from '../src/ui/model/tasks';
import { freshState } from './helpers';

const NOW = fixtureNow();
const MID = midGame(NOW);
const states = (s: ReturnType<typeof checkinDays>) => s.map(d => d.state);

describe('任务页', () => {
  it('签到格：签过的、今天的、之后的；第 7 天是精品盒免费券', () => {
    const days = checkinDays(MID, NOW);
    expect(states(days)).toEqual(['done', 'done', 'done', 'today', 'later', 'later', 'later']);
    expect(days.map(d => rewardText(d.reward))).toEqual(['+100 爪爪币', '+150 爪爪币', '+200 爪爪币', '+250 爪爪币', '+300 爪爪币', '+400 爪爪币', '精品盒免费券']);
    expect(checkinButton(MID, NOW)).toEqual({ label: '签到领 +250 爪爪币', enabled: true });
  });

  it('今天签过：按钮置灰，下一格标成明天', () => {
    const signed = { ...MID, checkin: { lastDate: localDateKey(NOW), dayIndex: 4 } };
    expect(states(checkinDays(signed, NOW))).toEqual(['done', 'done', 'done', 'done', 'tomorrow', 'later', 'later']);
    expect(checkinButton(signed, NOW)).toEqual({ label: '今天已签到', enabled: false });
    const day7 = { ...MID, checkin: { lastDate: null, dayIndex: 6 } };
    expect(checkinButton(day7, NOW).label).toBe('签到领 精品盒免费券');
  });

  it('今天刚签完第 7 天（整轮签满）：7 个勾都留到明天，第二天换成新一轮', () => {
    // 签第 7 天（下标 6）后引擎存的是 dayIndex 0、lastDate 今天
    const day7 = { ...MID, checkin: { lastDate: localDateKey(NOW), dayIndex: 0 } };
    expect(states(checkinDays(day7, NOW))).toEqual(['done', 'done', 'done', 'done', 'done', 'done', 'done']);
    expect(checkinButton(day7, NOW)).toEqual({ label: '今天已签到', enabled: false });
    // 第二天起是新一轮：第 1 天是今天
    const nextDay = NOW + 24 * 3600_000;
    expect(states(checkinDays(day7, nextDay))).toEqual(['today', 'later', 'later', 'later', 'later', 'later', 'later']);
    expect(checkinButton(day7, nextDay)).toEqual({ label: '签到领 +100 爪爪币', enabled: true });
  });

  it('每日任务五行加全勤一行；跨天后换一批、进度清零', () => {
    expect(taskRows(MID, NOW).map(t => [t.id, t.progress, t.target, t.done, t.claimed])).toEqual([
      ['collect1', 1, 1, true, true],
      ['breakdown1', 0, 1, false, false],
      ['win2', 0, 2, false, false],
      ['stars5', 0, 5, false, false],
      ['defense1', 0, 1, false, false],
      ['all', 1, 5, false, false],
    ]);
    const tomorrow = NOW + 24 * 3600_000;
    expect(taskRows(MID, tomorrow).map(t => t.id)).toEqual(['collect1', 'breakdown1', 'catch1', 'memory1', 'defense1', 'all']);
    expect(taskRows(MID, tomorrow).every(t => t.progress === 0 && !t.claimed)).toBe(true);
    expect(taskRows(freshState(), NOW).at(-1)).toMatchObject({ label: '全部完成', reward: 150 });
  });

  it('每个小游戏任务都能直接去玩；其余的说清楚去哪', () => {
    for (const t of PARK.dailyTasks.park) if (t.counter.startsWith('play:')) expect(TASK_GOTO[t.id]?.route).toEqual({ name: 'game', game: t.counter.slice(5) });
    for (const t of PARK.dailyTasks.classic) expect(TASK_GOTO[t.id]?.label).toMatch(/^去/);
  });
});
