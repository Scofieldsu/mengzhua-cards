import { PARK } from '../../config/park';
import { ALL_BONUS_ID } from '../../engine/daily';
import { parkProgress, weeklyTasks, type WeeklyStatus } from '../../engine/park';
import { Coin } from '../components/CoinPill';
import { TopBar } from '../components/TopBar';
import { GameCover } from '../games/GameCover';
import { useNow, useServices, useSnapshot } from '../hooks';
import { fmt, TIER_NAME } from '../model/format';
import { GAME_INFO, gameCards, nextGiftText, shardShelf } from '../model/park';
import { TASK_GOTO, checkinButton, checkinDays, taskRows, type TaskRow } from '../model/tasks';
import './tasks.css';
import './park.css';
import '../games/games.css';

function Row({ t, onClaim, onGo }: { t: TaskRow; onClaim(): void; onGo(): void }) {
  const go = TASK_GOTO[t.id];
  return (
    <div class={`mz-task${t.id === ALL_BONUS_ID ? ' all' : ''}`} data-task={t.id}>
      <div class="main">
        <b>{t.label}</b>
        <div class="mz-bar">
          <i style={{ width: `${(t.progress / t.target) * 100}%` }} />
        </div>
      </div>
      <span class="count">
        {t.progress}/{t.target}
      </span>
      <span class="reward">
        <Coin />+{fmt(t.reward)}
      </span>
      {t.claimed ? (
        <button class="mz-task-btn" disabled>
          已领
        </button>
      ) : t.done ? (
        <button class="mz-task-btn pri" onClick={onClaim}>
          领取
        </button>
      ) : go ? (
        <button class="mz-task-btn" onClick={onGo}>
          {go.label}
        </button>
      ) : (
        <button class="mz-task-btn" disabled>
          领取
        </button>
      )}
    </div>
  );
}

function WeeklyRow({ t, onClaim }: { t: WeeklyStatus; onClaim(): void }) {
  return (
    <div class="mz-task weekly" data-task={t.id}>
      <div class="main">
        <b>{t.label}</b>
        <small>{TIER_NAME[t.ticket]}免费券 ×1，碎片 ×{t.shards}</small>
        <div class="mz-bar">
          <i style={{ width: `${(t.progress / t.target) * 100}%` }} />
        </div>
      </div>
      <span class="count">
        {t.progress}/{t.target}
      </span>
      <button class={`mz-task-btn${t.done && !t.claimed ? ' pri' : ''}`} disabled={!t.done || t.claimed} onClick={onClaim}>
        {t.claimed ? '已领' : '领取'}
      </button>
    </div>
  );
}

/** 乐园：等级、六个小游戏、签到、每日任务、每周挑战、碎片兑换（0.4.0 设计文档 §3） */
export function ParkScreen() {
  const { store } = useServices();
  const { game } = useSnapshot();
  const now = useNow(60_000);
  const button = checkinButton(game, now);
  const level = parkProgress(game);
  const canExchange = game.park.shards >= PARK.shards.exchange && shardShelf(game).length > 0;
  const claim = (id: string) =>
    void store.dispatch(id === ALL_BONUS_ID ? { type: 'claimDailyAllBonus' } : { type: 'claimDailyTask', taskId: id });
  return (
    <section class="mz-screen" data-screen="park">
      <TopBar title="乐园" />
      <div class="mz-scroll">
        <div class="mz-park-level" data-testid="park-level">
          <div class="medal">
            <b>{level.level}</b>
            <small>级</small>
          </div>
          <div class="mid">
            <div class="mz-bar" role="progressbar" aria-valuenow={level.have} aria-valuemax={level.need} aria-label="乐园经验">
              <i style={{ width: `${(level.have / level.need) * 100}%` }} />
            </div>
            <span>经验 {level.have}/{level.need}</span>
            <span>{nextGiftText(game)}</span>
          </div>
          <button class="mz-shard-entry" onClick={() => store.go({ name: 'shards' })}>
            <b>{game.park.shards}</b>
            <small>碎片换卡</small>
            {canExchange && <i class="mz-dot" aria-label="碎片够换一张卡" />}
          </button>
        </div>
        <div class="mz-park-games">
          {gameCards(game).map(c => {
            const info = GAME_INFO[c.id];
            return (
              <button
                key={c.id}
                data-game={c.id}
                style={{ '--a': info.colors[0], '--b': info.colors[1] }}
                onClick={() => store.go({ name: 'game', game: c.id })}
              >
                <GameCover game={c.id} />
                <b>{info.name}</b>
                <small>{info.tagline}</small>
                <span class="note">{c.note}</span>
                {c.fresh && <em>新</em>}
              </button>
            );
          })}
        </div>
        <div class="mz-checkin" data-testid="checkin">
          <h2>
            7 天签到<small>漏签不重置，第 7 天后从头再来</small>
          </h2>
          <div class="mz-days">
            {checkinDays(game, now).map(d => (
              <div key={d.day} class={`mz-day ${d.state}`} data-day={d.day}>
                <span>第 {d.day} 天</span>
                {'coins' in d.reward ? (
                  <b>
                    <Coin />
                    {fmt(d.reward.coins)}
                  </b>
                ) : (
                  <b class="ticket">精品券</b>
                )}
                {d.state === 'done' && <i>✓</i>}
              </div>
            ))}
          </div>
          <button class="mz-btn pri" disabled={!button.enabled} onClick={() => void store.dispatch({ type: 'checkin' })}>
            {button.label}
          </button>
        </div>
        <h3 class="mz-section-title">今天的任务（零点换新）</h3>
        <div class="mz-tasks" data-testid="daily">
          {taskRows(game, now).map(t => (
            <Row key={t.id} t={t} onClaim={() => claim(t.id)} onGo={() => TASK_GOTO[t.id] && store.go(TASK_GOTO[t.id]!.route)} />
          ))}
        </div>
        <h3 class="mz-section-title">这周的挑战（周一换新）</h3>
        <div class="mz-tasks" data-testid="weekly">
          {weeklyTasks(game, now).map(t => (
            <WeeklyRow key={t.id} t={t} onClaim={() => void store.dispatch({ type: 'claimWeeklyTask', taskId: t.id })} />
          ))}
        </div>
      </div>
    </section>
  );
}
