import { useEffect, useState } from 'preact/hooks';
import { resolveAsset } from '../../cards/assets';
import { duelLevel } from '../../games/duel/levels';
import {
  act, actionCost, BASE, canAct, cloneDuel, createDuel, damageOf, duelProgress, duelScore, duelStars, endTurn, MOVE_TIMES, realTarget,
  type DuelAction, type DuelEvent, type DuelState, type Fighter, type Seat,
} from '../../games/duel/logic';
import { BONUS_TEXT, ELEMENT_NAMES, elementFactor, FOES, SKILLS, teamBonus, type Element } from '../../games/duel/roster';
import { PetView } from '../../pets/PetView';
import { autoTeam, skillText, teamPool, type TeamMember } from '../model/park';
import type { SaveState } from '../../engine/state';
import { FoeArt } from './art';
import { Hud, Stat, useLatest, useTimers, type PlayProps } from './kit';

type Mode = 'attack' | 'skill';

interface Pop {
  id: number;
  seat: string;
  text: string;
  tone: 'hurt' | 'strong' | 'weak' | 'heal' | 'info';
}

const seatKey = (s: Seat): string => `${s.side}${s.index}`;
const STEP_MS: Record<DuelEvent['kind'], number> = { act: 260, hit: 260, heal: 260, shield: 90, status: 170, faint: 320 };

export function MemberArt({ m }: { m: Pick<TeamMember, 'image' | 'breed' | 'name'> }) {
  return m.image ? <img src={resolveAsset(m.image)} alt={m.name} draggable={false} /> : <PetView breed={m.breed} title={m.name} />;
}

export function ElementTag({ element }: { element: Element }) {
  return <i class={`mzg-el ${element}`}>{ELEMENT_NAMES[element]}</i>;
}

/** 把一件事先记到显示用的局面上，血条跟着动画一格一格走 */
function show(view: DuelState, e: DuelEvent): void {
  if (e.kind === 'act') return;
  const f = (e.to.side === 'pet' ? view.pets : view.foes)[e.to.index]!;
  if (e.kind === 'hit') {
    f.shield = Math.max(0, f.shield - e.blocked);
    f.hp = Math.max(0, f.hp - e.amount);
  } else if (e.kind === 'heal') f.hp = Math.min(f.maxHp, f.hp + e.amount);
  else if (e.kind === 'shield') f.shield += e.amount;
}

function popOf(e: DuelEvent): Omit<Pop, 'id'> | null {
  if (e.kind === 'act') return e.label ? { seat: seatKey(e.from), text: e.label, tone: 'info' } : null;
  const seat = seatKey(e.to);
  if (e.kind === 'hit') return { seat, text: e.amount === 0 ? '挡住了' : `−${e.amount}`, tone: e.factor > 1 ? 'strong' : e.factor < 1 ? 'weak' : 'hurt' };
  if (e.kind === 'heal') return { seat, text: `+${e.amount}`, tone: 'heal' };
  if (e.kind === 'shield') return { seat, text: `护盾 ${e.amount}`, tone: 'heal' };
  if (e.kind === 'status') return { seat, text: e.label, tone: 'info' };
  return { seat, text: '倒下了', tone: 'info' };
}

export function DuelGame({ level, seed, team, onEnd, buzz }: PlayProps) {
  const [s] = useState(() => createDuel(level, team, seed));
  const [view, setView] = useState(() => cloneDuel(s));
  const [who, setWho] = useState(0);
  const [mode, setMode] = useState<Mode>('attack');
  const [playing, setPlaying] = useState(false);
  const [pops, setPops] = useState<Pop[]>([]);
  const [hot, setHot] = useState<{ seat: string; kind: 'go' | 'hit' } | null>(null);
  const later = useTimers();
  const end = useLatest(onEnd);
  const [ids] = useState({ next: 1 });

  // 选着的那只倒下了，换到下一只
  useEffect(() => {
    if (view.pets[who]!.hp <= 0) {
      const next = view.pets.findIndex(p => p.hp > 0);
      if (next >= 0) setWho(next);
    }
  }, [view]);

  const pop = (p: Omit<Pop, 'id'>) => {
    const id = ids.next++;
    setPops(list => [...list, { ...p, id }]);
    later(() => setPops(list => list.filter(x => x.id !== id)), 900);
  };

  const play = (events: readonly DuelEvent[], from: DuelState) => {
    setPlaying(true);
    const running = cloneDuel(from);
    // 这回合亮出来的打算演的时候先收起来
    let at = 0;
    for (const e of events) {
      later(() => {
        show(running, e);
        setView(cloneDuel(running));
        const p = popOf(e);
        if (p) pop(p);
        if (e.kind === 'act') setHot({ seat: seatKey(e.from), kind: 'go' });
        else if (e.kind === 'hit') {
          setHot({ seat: seatKey(e.to), kind: 'hit' });
          buzz(e.factor > 1 || e.to.side === 'pet' ? 'medium' : 'light');
        } else if (e.kind === 'faint') buzz('heavy');
      }, at);
      at += STEP_MS[e.kind];
    }
    later(() => {
      setHot(null);
      setView(cloneDuel(s));
      setPlaying(false);
      if (s.ended) later(() => end.current({ score: duelScore(s), stars: duelStars(s), won: s.ended === 'won', progress: duelProgress(s) }), 700);
    }, at + 60);
  };

  const run = (a: DuelAction) => {
    if (playing || s.ended) return;
    const before = cloneDuel(s);
    const events = act(s, a);
    if (!events) return;
    before.points = s.points;
    before.pets[a.who]!.acted = s.pets[a.who]!.acted;
    play(events, before);
    setMode('attack');
  };

  const finishTurn = () => {
    if (playing || s.ended) return;
    const before = cloneDuel(s);
    play(endTurn(s), before);
  };

  const me = view.pets[who]!;
  const skill = SKILLS[me.skill];
  const cost = { attack: actionCost(view, who, 'attack'), guard: actionCost(view, who, 'guard'), skill: actionCost(view, who, 'skill') };
  const idle = !playing && !view.ended;
  const aimFoes = idle && me.hp > 0 && (mode === 'attack' ? cost.attack <= view.points : skill.target === 'foe');
  const aimPets = idle && mode === 'skill' && skill.target === 'pet';
  /** 什么都做不了了：提醒按结束回合 */
  const spent = idle && !view.pets.some((p, i) => p.hp > 0 && actionCost(view, i, 'attack') <= view.points);

  const useSkill = () => {
    if (skill.target === 'none') run({ who, kind: 'skill', target: 0 });
    else setMode(m => (m === 'skill' ? 'attack' : 'skill'));
  };

  const statuses = (f: Fighter): string[] => [
    f.shield > 0 ? `盾 ${f.shield}` : '',
    f.guarding ? '挡着' : '',
    f.stunned > 0 ? '吓住' : '',
    f.marked > 0 ? '被盯住' : '',
    f.cheered > 0 ? '变强' : '',
    f.tickled > 0 ? `痒 ${f.tickled}` : '',
    f.tangled ? '缠住' : '',
  ].filter(Boolean);

  const seat = (key: string) => (hot?.seat === key ? ` ${hot.kind}` : '');
  const popups = (key: string) => pops.filter(p => p.seat === key).map(p => <em key={p.id} class={`mzg-pop ${p.tone}`}>{p.text}</em>);

  return (
    <>
      <Hud>
        <Stat label="第几关" value={level} />
        <Stat label="回合" value={`${Math.min(view.turn, BASE.maxTurns)} / ${BASE.maxTurns}`} warn={view.turn > BASE.maxTurns - 4} />
      </Hud>
      <div class="mzg-duel">
        <div class="foes">
          {view.foes.map((f, i) => {
            const key = `foe${i}`;
            const def = FOES[f.foe!];
            const guess = aimFoes && f.hp > 0 ? damageOf(view, me, f, mode === 'skill' ? (skill.times ?? 1) : 1) : null;
            const factor = elementFactor(me.element, f.element);
            return (
              <button
                key={key}
                class={`mzg-foe${f.hp <= 0 ? ' out' : ''}${f.boss ? ' boss' : ''}${aimFoes && f.hp > 0 ? ' aim' : ''}${seat(key)}`}
                data-foe={i}
                disabled={!aimFoes || f.hp <= 0}
                onClick={() => run({ who, kind: mode, target: i })}
              >
                {f.hp > 0 && f.intent && !playing && <Intent view={view} foe={f} team={team} />}
                <span class="art"><FoeArt id={f.foe!} boss={f.boss} /></span>
                <b>{f.boss ? def.boss : def.name}</b>
                <ElementTag element={f.element} />
                <Health f={f} />
                <span class="tags">{statuses(f).join(' ')}</span>
                {guess !== null && <span class={`guess${factor > 1 ? ' strong' : factor < 1 ? ' weak' : ''}`}>−{guess}{factor > 1 ? ' 克制' : factor < 1 ? ' 被克' : ''}</span>}
                {popups(key)}
              </button>
            );
          })}
        </div>
        <div class="points" aria-label={`行动力 ${view.points}`}>
          <span>行动力</span>
          {Array.from({ length: Math.max(BASE.points, view.points) }, (_, i) => <i key={i} class={i < view.points ? 'on' : ''} />)}
          {view.bonus && <small>{BONUS_TEXT[view.bonus]}</small>}
        </div>
        <div class="pets">
          {view.pets.map((p, i) => {
            const key = `pet${i}`;
            return (
              <button
                key={key}
                class={`mzg-mate${p.hp <= 0 ? ' out' : ''}${who === i ? ' on' : ''}${aimPets && p.hp > 0 ? ' aim' : ''}${seat(key)}`}
                data-pet={i}
                disabled={p.hp <= 0 || !idle}
                onClick={() => {
                  if (aimPets) run({ who, kind: 'skill', target: i });
                  else {
                    setWho(i);
                    setMode('attack');
                  }
                }}
              >
                <span class="art"><MemberArt m={team[i]!} /></span>
                <ElementTag element={p.element} />
                <Health f={p} />
                <span class="tags">{statuses(p).join(' ')}</span>
                {popups(key)}
              </button>
            );
          })}
        </div>
        <div class="acts">
          <p>
            {view.ended === 'won' ? '赢了！' : view.ended === 'lost' ? '输了，下次再来' : mode === 'skill' ? (skill.target === 'pet' ? '点一个要回血的伙伴' : '点一个敌人放技能') : spent ? '行动力用完了，结束回合吧' : `${team[who]!.name}：${skillText(me)}`}
          </p>
          <div>
            <button class={mode === 'attack' ? 'on' : ''} disabled={!idle || me.hp <= 0 || cost.attack > view.points} onClick={() => setMode('attack')}>
              攻击<small>{cost.attack} 点</small>
            </button>
            <button disabled={!idle || !canAct(view, { who, kind: 'guard' })} onClick={() => run({ who, kind: 'guard' })}>
              挡在前面<small>{cost.guard} 点</small>
            </button>
            <button class={mode === 'skill' ? 'on' : ''} disabled={!idle || me.hp <= 0 || me.rest > 0 || cost.skill > view.points} onClick={useSkill}>
              {skill.name}<small>{me.rest > 0 ? `歇 ${me.rest} 回合` : `${cost.skill} 点`}</small>
            </button>
          </div>
          <button class={`mz-btn${spent ? ' pri' : ''}`} disabled={!idle} onClick={finishTurn}>结束回合</button>
        </div>
      </div>
    </>
  );
}

function Health({ f }: { f: Fighter }) {
  return (
    <span class="hp" aria-label={`血量 ${f.hp} / ${f.maxHp}`}>
      <i style={{ width: `${(f.hp / f.maxHp) * 100}%` }} />
      <em>{f.hp}</em>
    </span>
  );
}

const MOVE_TEXT = { hit: '打', heavy: '重击', all: '打全体', tangle: '缠住', hurry: '催促同伴', wash: '全体回血' } as const;

/** 敌人头上的气泡：下一步做什么、打谁、大概多少 */
function Intent({ view, foe, team }: { view: DuelState; foe: Fighter; team: readonly TeamMember[] }) {
  if (foe.stunned > 0) return <span class="intent calm">动不了</span>;
  const { move, target } = foe.intent!;
  if (move === 'hurry' || move === 'wash') return <span class="intent calm">{MOVE_TEXT[move]}</span>;
  if (move === 'all') return <span class="intent">打全体 <b>{damageOf(view, foe, { ...view.pets.find(p => p.hp > 0)!, guarding: false }, MOVE_TIMES.all)}</b></span>;
  const to = realTarget(view, target);
  return (
    <span class={`intent${move === 'heavy' ? ' heavy' : ''}`}>
      {MOVE_TEXT[move]} <b>{damageOf(view, foe, view.pets[to]!, MOVE_TIMES[move])}</b>
      <span class="to" aria-label={`目标 ${team[to]!.name}`}><MemberArt m={team[to]!} /></span>
    </span>
  );
}

/** 开始前：看对手、选三只上场 */
export function DuelBrief({ save, level, team, onTeam }: { save: SaveState; level: number; team: readonly TeamMember[]; onTeam(team: TeamMember[]): void }) {
  const [open, setOpen] = useState<number | null>(null);
  const [only, setOnly] = useState<Element | null>(null);
  const pool = teamPool(save);
  const { foes } = duelLevel(level);
  const bonus = teamBonus(team);
  return (
    <div class="mzg-lineup">
      <div class="row">
        {foes.map((f, i) => (
          <span key={i} class="foe">
            <FoeArt id={f.id} boss={f.boss} />
            <small>{f.boss ? FOES[f.id].boss : FOES[f.id].name}</small>
            <ElementTag element={FOES[f.id].element} />
          </span>
        ))}
        <b class="vs">对手</b>
      </div>
      <div class="row">
        {team.map((m, i) => (
          <button key={m.key} class={`slot${open === i ? ' on' : ''}`} data-slot={i} onClick={() => setOpen(open === i ? null : i)}>
            <span class="art"><MemberArt m={m} /></span>
            <small>{m.name}</small>
            <ElementTag element={m.element} />
          </button>
        ))}
        <button class="mzg-mini" onClick={() => onTeam(autoTeam(pool, foes))}>自动组队</button>
      </div>
      <p>{bonus ? BONUS_TEXT[bonus] : '三只同系列、同属性，或者三种属性各一只，都有加成'}</p>
      {open !== null && (
        <div class="pick" role="dialog" aria-label="换一只上场">
          <div class="bar">
            <b>换掉「{team[open]!.name}」</b>
            {(['soft', 'lively', 'smart'] as const).map(e => (
              <button key={e} class={only === e ? 'on' : ''} onClick={() => setOnly(only === e ? null : e)}>{ELEMENT_NAMES[e]}</button>
            ))}
            <button onClick={() => setOpen(null)}>关闭</button>
          </div>
          <div class="list">
            {pool.filter(m => !team.some(t => t.key === m.key) && (!only || m.element === only)).slice(0, 60).map(m => (
              <button
                key={m.key}
                data-member={m.key}
                onClick={() => {
                  onTeam(team.map((t, i) => (i === open ? m : t)));
                  setOpen(null);
                }}
              >
                <span class="art"><MemberArt m={m} /></span>
                <span class="text">
                  <b>{m.name} <ElementTag element={m.element} /></b>
                  <small>强度 {Math.round(m.power * 100)}　{skillText(m)}</small>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
