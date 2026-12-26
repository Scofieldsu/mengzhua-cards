import type { ComponentType } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { LEVEL_COUNT, type GameId } from '../../config/park';
import type { GameRewards } from '../../engine/park';
import { duelLevel } from '../../games/duel/levels';
import { TopBar } from '../components/TopBar';
import { useReducedMotion, useServices, useSnapshot } from '../hooks';
import { fmt } from '../model/format';
import { autoTeam, GAME_INFO, levelCells, rewardLines, startLevel, teamPool, type TeamMember } from '../model/park';
import { StarShape } from './art';
import { CatchGame } from './CatchGame';
import { DefenseBrief, DefenseGame } from './DefenseGame';
import { DuelBrief, DuelGame } from './DuelGame';
import { GameCover } from './GameCover';
import type { Outcome, PlayProps } from './kit';
import { Match3Brief, Match3Game } from './Match3Game';
import { MemoryBrief, MemoryGame } from './MemoryGame';
import { MergeGame } from './MergeGame';
import './games.css';

const PLAY: Record<GameId, ComponentType<PlayProps>> = {
  merge: MergeGame, match3: Match3Game, catch: CatchGame, memory: MemoryGame, duel: DuelGame, defense: DefenseGame,
};

type Phase = 'menu' | 'playing' | 'result';

interface Finished extends Outcome {
  rewards: GameRewards;
}

/** 六个小游戏共用的外壳：选关 → 进行中（能暂停）→ 结算。规则和画面在各自的文件里，发奖只在这里 */
export function GameScreen({ game }: { game: GameId }) {
  const { store, haptics } = useServices();
  const { game: save, background } = useSnapshot();
  const reduced = useReducedMotion();
  const info = GAME_INFO[game];
  const levels = LEVEL_COUNT[game];
  const [phase, setPhase] = useState<Phase>('menu');
  const [level, setLevel] = useState(() => startLevel(save, game));
  const [run, setRun] = useState({ id: 0, seed: 0 });
  const [paused, setPaused] = useState(false);
  const [result, setResult] = useState<Finished | null>(null);
  const pool = useMemo(() => (game === 'duel' ? teamPool(save) : []), [game, save.cards]);
  const [chosen, setChosen] = useState<TeamMember[] | null>(null);
  const team = useMemo(() => (game !== 'duel' ? [] : (chosen ?? autoTeam(pool, duelLevel(level).foes))), [game, chosen, pool, level]);
  const settled = useRef(false);

  // 只算真的在玩的时间：暂停、切到后台都不算
  const clock = useRef({ total: 0, from: null as number | null });
  useEffect(() => {
    if (phase !== 'playing' || paused) return;
    clock.current.from = performance.now();
    return () => {
      const { from } = clock.current;
      if (from !== null) clock.current.total += performance.now() - from;
      clock.current.from = null;
    };
  }, [phase, paused, run.id]);

  useEffect(() => {
    if (phase !== 'playing') return;
    return store.onLeaveImmersive(() => setPaused(p => !p));
  }, [phase, store]);
  useEffect(() => {
    if (background && phase === 'playing') setPaused(true);
  }, [background, phase]);
  useEffect(() => () => store.setImmersive(false), [store]);

  const start = (n: number) => {
    settled.current = false;
    clock.current = { total: 0, from: null };
    setLevel(n);
    setRun(r => ({ id: r.id + 1, seed: store.newSeed() }));
    setPaused(false);
    setResult(null);
    setPhase('playing');
    store.setImmersive(true);
  };

  const leave = () => {
    settled.current = true;
    store.setImmersive(false);
    setPaused(false);
    setPhase('menu');
    setResult(null);
  };

  const finish = async (o: Outcome) => {
    if (settled.current) return;
    settled.current = true;
    const { total, from } = clock.current;
    const seconds = (total + (from === null ? 0 : performance.now() - from)) / 1000;
    const r = await store.dispatch({ type: 'finishGame', result: { game, level, ...o, seconds } });
    const done = r.ok ? r.events.find(e => e.type === 'gameFinished') : undefined;
    if (done?.type !== 'gameFinished') {
      leave();
      return;
    }
    setResult({ ...o, rewards: done.rewards });
    setPhase('result');
    // 升级的庆祝弹窗等退出沉浸才弹，正好盖在结算上
    store.setImmersive(false);
  };

  const buzz: PlayProps['buzz'] = kind => {
    if (save.settings.haptics) haptics.impact(kind);
  };

  const Play = PLAY[game];
  const next = levels > 0 && level < levels && save.park.games[game].stars.length >= level ? level + 1 : null;

  return (
    <section class="mz-screen mzg" data-screen="game" data-game={game} data-phase={phase} style={{ '--a': info.colors[0], '--b': info.colors[1] }}>
      {phase === 'menu' ? (
        <Menu game={game} level={level} onLevel={n => { setLevel(n); setChosen(null); }} team={team} onTeam={setChosen} onStart={() => start(level)} />
      ) : (
        <div class="mzg-play" data-seed={run.seed} data-level={level}>
          <button class="mzg-pause" aria-label="暂停" onClick={() => setPaused(true)}>
            <i /><i />
          </button>
          <Play key={run.id} save={save} level={level} seed={run.seed} team={team} reduced={reduced} paused={paused || phase === 'result'} onEnd={o => void finish(o)} buzz={buzz} />
          {phase === 'playing' && paused && (
            <div class="mzg-veil" data-testid="paused">
              <div class="mzg-card" role="dialog" aria-label="已暂停">
                <h2>歇一会儿</h2>
                <button class="mz-btn pri" onClick={() => setPaused(false)}>继续</button>
                <button class="mz-btn" onClick={() => start(level)}>重新开始</button>
                <button class="mz-btn" onClick={leave}>退出这一局</button>
              </div>
            </div>
          )}
          {phase === 'result' && result && (
            <div class="mzg-veil" data-testid="result">
              <div class="mzg-card" role="dialog" aria-label="结算">
                <h2>{result.won ? (levels > 0 ? `第 ${level} 关过关！` : '玩得不错！') : levels > 0 ? '差一点点' : '再来一次会更好'}</h2>
                <div class="stars" aria-label={`${result.stars} 颗星`}>
                  {[1, 2, 3].map(i => <span key={i} class={i <= result.stars ? 'on' : ''}><StarShape on={i <= result.stars} /></span>)}
                </div>
                <p class="score">{fmt(result.score)} 分{result.rewards.newBest && <em>新纪录</em>}</p>
                <ul>
                  {rewardLines(result.rewards).map(line => <li key={line}>{line}</li>)}
                </ul>
                {result.rewards.discounted && <p class="hint">今天玩得够多啦，币变少了，经验照给</p>}
                <div class="btns">
                  {result.won && next !== null ? (
                    <button class="mz-btn pri" onClick={() => { setChosen(null); setLevel(next); leave(); }}>下一关</button>
                  ) : (
                    <button class="mz-btn pri" onClick={() => start(level)}>再来一局</button>
                  )}
                  {result.won && next !== null && <button class="mz-btn" onClick={() => start(level)}>重玩这关</button>}
                  <button class="mz-btn" onClick={() => store.go({ name: 'park' })}>回乐园</button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

interface MenuProps {
  game: GameId;
  level: number;
  team: readonly TeamMember[];
  onLevel(n: number): void;
  onTeam(team: TeamMember[]): void;
  onStart(): void;
}

function Menu({ game, level, team, onLevel, onTeam, onStart }: MenuProps) {
  const { store } = useServices();
  const { game: save } = useSnapshot();
  const info = GAME_INFO[game];
  const record = save.park.games[game];
  const levels = LEVEL_COUNT[game];
  const [rules, setRules] = useState(record.plays === 0);
  const grid = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // 前几关本来就在屏幕上，不用滚；滚了反而把标题卡顶出去
    const cell = grid.current?.querySelector('[aria-pressed="true"]');
    const menu = grid.current?.parentElement;
    if (cell && menu && cell.getBoundingClientRect().bottom > menu.getBoundingClientRect().bottom - 8) cell.scrollIntoView({ block: 'center' });
  }, []);
  return (
    <>
      <TopBar title={info.name} onBack={() => store.go({ name: 'park' })} />
      <div class="mzg-menu">
        <div class="mzg-hero">
          <GameCover game={game} />
          <div>
            <b>{info.tagline}</b>
            {info.marks && <small>{record.best > 0 ? `最高 ${fmt(record.best)} 分` : '还没玩过'}</small>}
            {levels > 0 && <small>过了 {record.stars.length} / {levels} 关　★ {record.stars.reduce((a, b) => a + b, 0)}</small>}
            <button class="mzg-mini" aria-expanded={rules} onClick={() => setRules(!rules)}>{rules ? '收起玩法' : '怎么玩'}</button>
          </div>
        </div>
        {rules && (
          <ol class="mzg-rules">
            {info.rules.map(r => <li key={r}>{r}</li>)}
          </ol>
        )}
        {info.marks && (
          <div class="mzg-marks">
            {info.marks.map((m, i) => (
              <span key={m} class={record.best >= m ? 'on' : ''}>
                <i>{'★'.repeat(i + 1)}</i>
                {fmt(m)} 分
              </span>
            ))}
          </div>
        )}
        {levels > 0 && (
          <div class="mzg-levels" ref={grid}>
            {levelCells(save, game).map(c => (
              <button
                key={c.level}
                class={c.state}
                aria-pressed={c.level === level}
                aria-label={`第 ${c.level} 关${c.state === 'locked' ? '，还没解锁' : c.stars > 0 ? `，${c.stars} 颗星` : ''}`}
                disabled={c.state === 'locked'}
                onClick={() => onLevel(c.level)}
              >
                <b>{c.level}</b>
                <i>{c.state === 'cleared' ? '★'.repeat(c.stars) : ''}</i>
              </button>
            ))}
          </div>
        )}
      </div>
      <div class="mzg-start">
        {game === 'match3' && <Match3Brief level={level} />}
        {game === 'memory' && <MemoryBrief level={level} />}
        {game === 'defense' && <DefenseBrief level={level} />}
        {game === 'duel' && <DuelBrief save={save} level={level} team={team} onTeam={onTeam} />}
        <button class="mz-btn pri" data-testid="start" onClick={onStart}>{levels > 0 ? `开始第 ${level} 关` : '开始'}</button>
      </div>
    </>
  );
}
