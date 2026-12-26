import { useRef, useState } from 'preact/hooks';
import type { BreedId } from '../../content';
import { match3Level, NEW_THINGS } from '../../games/match3/levels';
import {
  boardOf, createMatch3, findMoves, match3Progress, match3Score, match3Stars, MOVE_BONUS, neighbours, playMove, SIZE,
  type Beam, type Board, type Goal, type Match3Setup, type Piece, type Step,
} from '../../games/match3/logic';
import { fmt } from '../model/format';
import { Fx, label, pointIn, roundRect, token, useCanvas } from './canvas';
import { Hud, Loading, Stat, TokenIcon, type PlayProps } from './kit';
import { headSprite, useSprites, type Sprite, type SpriteSpec } from './sprites';

/** 六种图案：底色差得开，色弱也能靠动物的样子分清 */
export const PIECES: readonly { breed: BreedId; color: string }[] = [
  { breed: 'orange', color: '#FFF1DC' },
  { breed: 'husky', color: '#79B8F2' },
  { breed: 'duck', color: '#FFE25C' },
  { breed: 'rabbit', color: '#FF9DB8' },
  { breed: 'panda', color: '#84CF8E' },
  { breed: 'penguin', color: '#B094EE' },
];
const SPECS = Object.fromEntries(PIECES.map(p => [p.breed, headSprite(p.breed)])) as Record<string, SpriteSpec>;
const CELL = 45;
const SPAN = CELL * SIZE;

export function Match3Game(props: PlayProps) {
  const sprites = useSprites(SPECS);
  return sprites ? <Play {...props} heads={PIECES.map(p => sprites[p.breed]!)} /> : <Loading />;
}

/** 正在放的一步：从 from 变到 step.board */
interface Moving {
  step: Step;
  from: Board;
  t: number;
  seconds: number;
}

const cx = (i: number): number => (i % SIZE) * CELL + CELL / 2;
const cy = (i: number): number => Math.floor(i / SIZE) * CELL + CELL / 2;
const smooth = (t: number): number => t * t * (3 - 2 * t);

function durationOf(step: Step, from: Board): number {
  if (step.t === 'swap') return step.ok ? 0.16 : 0.26;
  if (step.t === 'clear') return step.beams.length > 0 ? 0.32 : 0.22;
  if (step.t === 'shuffle') return 0.5;
  const rows = new Map(from.pieces.flatMap((p, i) => (p ? [[p.id, Math.floor(i / SIZE)] as const] : [])));
  let far = 1;
  step.board.pieces.forEach((p, i) => {
    if (p) far = Math.max(far, Math.floor(i / SIZE) - (rows.get(p.id) ?? -1));
  });
  return Math.min(0.42, 0.12 + far * 0.05);
}

function drawPiece(ctx: CanvasRenderingContext2D, heads: Sprite[], p: Piece, x: number, y: number, scale: number, time: number): void {
  if (scale <= 0.02) return;
  const r = 19.5 * scale;
  if (p.s === 4) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(time * 0.9);
    PIECES.forEach((k, i) => {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r, (i / 6) * Math.PI * 2, ((i + 1) / 6) * Math.PI * 2);
      ctx.fillStyle = k.color;
      ctx.fill();
    });
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(90, 64, 54, 0.8)';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }
  token(ctx, heads[p.c]!, x, y, r, PIECES[p.c]!.color);
  if (p.s === 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (p.s === 3) {
    ctx.beginPath();
    ctx.arc(0, 0, r + 1.5 + Math.sin(time * 6) * 1.2, 0, Math.PI * 2);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#fff';
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#E5402F';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(r * 0.62, r * 0.62, 7 * scale, 0, Math.PI * 2);
    ctx.fillStyle = '#4A3B36';
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(r * 0.62 + 4, r * 0.62 - 6);
    ctx.lineTo(r * 0.62 + 8, r * 0.62 - 10);
    ctx.strokeStyle = '#FFC940';
    ctx.lineWidth = 2.6;
    ctx.stroke();
  } else {
    // 两头带箭头的亮条：横的消一行，竖的消一列
    if (p.s === 2) ctx.rotate(Math.PI / 2);
    const reach = r + 2 + Math.sin(time * 6) * 1.2;
    for (const [w, color] of [[6.5, 'rgba(90, 64, 54, 0.85)'], [3.4, '#fff']] as const) {
      ctx.lineWidth = w;
      ctx.strokeStyle = color;
      ctx.beginPath();
      for (const k of [-1, 1]) {
        ctx.moveTo(k * (reach - 6), -6);
        ctx.lineTo(k * reach, 0);
        ctx.lineTo(k * (reach - 6), 6);
      }
      ctx.moveTo(-reach + 3, r * 0.72);
      ctx.lineTo(reach - 3, r * 0.72);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawBeam(ctx: CanvasRenderingContext2D, beam: Beam, t: number): void {
  const x = cx(beam.at);
  const y = cy(beam.at);
  const fade = 1 - t;
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.fillStyle = 'rgba(255, 250, 220, 0.95)';
  const w = CELL * 0.7 * fade + 4;
  const reach = SPAN * Math.min(1, t * 2.4);
  if (beam.kind === 'row') ctx.fillRect(x - reach, y - w / 2, reach * 2, w);
  else if (beam.kind === 'col') ctx.fillRect(x - w / 2, y - reach, w, reach * 2);
  else {
    const size = beam.kind === 'big' ? 3.2 : beam.kind === 'rainbow' ? 5 : 1.7;
    ctx.beginPath();
    ctx.arc(x, y, CELL * size * Math.min(1, t * 1.8), 0, Math.PI * 2);
    ctx.lineWidth = 14 * fade + 2;
    ctx.strokeStyle = beam.color === undefined ? 'rgba(255, 240, 190, 0.95)' : (PIECES[beam.color]?.color ?? '#fff');
    ctx.stroke();
  }
  ctx.restore();
}

function drawCover(ctx: CanvasRenderingContext2D, cell: Board['cells'][number], i: number): void {
  const x = cx(i);
  const y = cy(i);
  if (cell.crate > 0) {
    roundRect(ctx, x - 20, y - 20, 40, 40, 6);
    ctx.fillStyle = '#D29A5C';
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#7C5029';
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 20, y - 7);
    ctx.lineTo(x + 20, y - 7);
    ctx.moveTo(x - 20, y + 7);
    ctx.lineTo(x + 20, y + 7);
    ctx.stroke();
    if (cell.crate > 1) {
      ctx.fillStyle = '#A9B4C4';
      ctx.strokeStyle = '#5B6472';
      for (const dx of [-13, 6]) {
        ctx.fillRect(x + dx, y - 20, 7, 40);
        ctx.strokeRect(x + dx, y - 20, 7, 40);
      }
    }
  }
  if (cell.ice > 0) {
    roundRect(ctx, x - 21.5, y - 21.5, 43, 43, 7);
    ctx.fillStyle = cell.ice > 1 ? 'rgba(140, 205, 245, 0.72)' : 'rgba(190, 230, 250, 0.5)';
    ctx.fill();
    ctx.lineWidth = cell.ice > 1 ? 3 : 1.8;
    ctx.strokeStyle = cell.ice > 1 ? '#4FA3D8' : '#8CCBEC';
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.beginPath();
    ctx.moveTo(x - 15, y - 7);
    ctx.lineTo(x - 7, y - 15);
    if (cell.ice > 1) {
      ctx.moveTo(x - 15, y + 1);
      ctx.lineTo(x + 1, y - 15);
    }
    ctx.stroke();
  }
  if (cell.chain) {
    for (const [w, color] of [[8, '#4C5563'], [4, '#C3CCD8']] as const) {
      ctx.lineWidth = w;
      ctx.strokeStyle = color;
      ctx.setLineDash([7, 4]);
      ctx.beginPath();
      ctx.moveTo(x - 18, y - 18);
      ctx.lineTo(x + 18, y + 18);
      ctx.moveTo(x + 18, y - 18);
      ctx.lineTo(x - 18, y + 18);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
}

const PRAISE = ['', '', '不错！', '好棒！', '太厉害了！', '停不下来！'];

function Play({ level, seed, paused, reduced, onEnd, buzz, heads }: PlayProps & { heads: Sprite[] }) {
  const [setup] = useState(() => match3Level(level));
  const [s] = useState(() => createMatch3(setup, seed));
  const [fx] = useState(() => new Fx(reduced));
  const [view] = useState(() => ({
    board: boardOf(s), queue: [] as Step[], now: null as Moving | null, time: 0, idle: 0, hint: null as [number, number] | null, end: 0,
  }));
  const [hud, setHud] = useState({ moves: s.moves, score: 0, goals: s.goals.map(g => g.have) });
  const pick = useRef<{ cell: number; x: number; y: number; dragging: boolean } | null>(null);
  const chosen = useRef<number | null>(null);

  const busy = () => view.now !== null || view.queue.length > 0;

  const tryMove = (a: number, b: number) => {
    chosen.current = null;
    pick.current = null;
    if (busy() || s.ended) return;
    const steps = playMove(s, a, b);
    if (steps.length === 0) return;
    view.queue.push(...steps);
    view.idle = 0;
    view.hint = null;
    setHud(h => ({ ...h, moves: s.moves }));
  };

  const begin = (step: Step) => {
    view.now = { step, from: view.board, t: 0, seconds: durationOf(step, view.board) };
    if (step.t === 'clear') {
      for (const i of step.at) {
        const p = view.board.pieces[i];
        fx.burst(cx(i), cy(i), p && p.c >= 0 ? PIECES[p.c]!.color : '#fff', 4, 90);
      }
      const mid = step.at[Math.floor(step.at.length / 2)] ?? 27;
      if (step.points > 0) fx.text(cx(mid), cy(mid), `+${step.points}`, '#FFF3C4', 16 + Math.min(16, step.points / 40));
      if (step.chain >= 2) fx.text(SPAN / 2, SPAN * 0.42, PRAISE[Math.min(5, step.chain)]!, '#FFE27A', 26 + step.chain * 2);
      if (step.beams.length > 0) fx.shake(step.beams.some(b => b.kind === 'big' || b.kind === 'rainbow') ? 14 : 7);
      buzz(step.beams.some(b => b.kind === 'big' || b.kind === 'rainbow') ? 'heavy' : step.beams.length > 0 || step.chain > 2 ? 'medium' : 'light');
    } else if (step.t === 'shuffle') fx.text(SPAN / 2, SPAN / 2, '没路走了，重新洗牌', '#fff', 24);
  };

  const frame = (dt: number) => {
    view.time += dt;
    fx.frame(dt);
    if (view.now) {
      view.now.t += dt / view.now.seconds;
      if (view.now.t >= 1) {
        view.board = view.now.step.board;
        view.now = null;
      }
    }
    if (!view.now && view.queue.length > 0) begin(view.queue.shift()!);
    if (!busy()) {
      if (hud.score !== s.score || s.goals.some((g, i) => g.have !== hud.goals[i])) setHud({ moves: s.moves, score: s.score, goals: s.goals.map(g => g.have) });
      if (s.ended) {
        const before = view.end;
        view.end += dt;
        if (before === 0) buzz('heavy');
        if (before < 1.2 && view.end >= 1.2) onEnd({ score: match3Score(s), stars: match3Stars(s, setup.moves), won: s.ended === 'won', progress: match3Progress(s) });
        return;
      }
      view.idle += dt;
      if (view.idle > 7 && !view.hint) view.hint = findMoves(s)[0] ?? null;
    }
  };

  const drawPieces = (ctx: CanvasRenderingContext2D) => {
    const { now, board, time } = view;
    if (!now) {
      board.pieces.forEach((p, i) => {
        if (!p) return;
        const wiggle = view.hint?.includes(i) ? Math.sin(time * 9) * 2.6 : 0;
        const big = chosen.current === i ? 1.12 : 1;
        drawPiece(ctx, heads, p, cx(i) + wiggle, cy(i), big, time);
      });
      return;
    }
    const { step, from, t } = now;
    if (step.t === 'swap' && !step.ok) {
      const k = Math.sin(t * Math.PI) * 0.6;
      from.pieces.forEach((p, i) => {
        if (!p) return;
        const to = i === step.a ? step.b : i === step.b ? step.a : i;
        drawPiece(ctx, heads, p, cx(i) + (cx(to) - cx(i)) * k, cy(i) + (cy(to) - cy(i)) * k, 1, time);
      });
      return;
    }
    if (step.t === 'clear') {
      const kept = new Set(step.board.pieces.map(p => p?.id));
      from.pieces.forEach((p, i) => {
        if (p) drawPiece(ctx, heads, p, cx(i), cy(i), kept.has(p.id) ? 1 : 1 - smooth(t), time);
      });
      for (const i of step.born) drawPiece(ctx, heads, step.board.pieces[i]!, cx(i), cy(i), Math.min(1.15, t * 1.4), time);
      return;
    }
    const was = new Map(from.pieces.flatMap((p, i) => (p ? [[p.id, i] as const] : [])));
    const k = step.t === 'fall' ? t ** 1.5 : smooth(t);
    /** 新掉下来的从棋盘上面排着队进来 */
    const above = Array<number>(SIZE).fill(0);
    for (let i = step.board.pieces.length - 1; i >= 0; i--) {
      const p = step.board.pieces[i];
      if (!p) continue;
      const old = was.get(p.id);
      const x0 = old === undefined ? cx(i) : cx(old);
      const y0 = old === undefined ? -CELL * (0.5 + above[i % SIZE]!++) : cy(old);
      drawPiece(ctx, heads, p, x0 + (cx(i) - x0) * k, y0 + (cy(i) - y0) * k, 1, time);
    }
  };

  const draw = (ctx: CanvasRenderingContext2D) => {
    ctx.save();
    fx.offset(ctx);
    const cells = view.now && (view.now.step.t !== 'clear' || view.now.t > 0.5) ? view.now.step.board.cells : view.board.cells;
    cells.forEach((cell, i) => {
      if (cell.hole) return;
      roundRect(ctx, cx(i) - 21.8, cy(i) - 21.8, 43.6, 43.6, 8);
      ctx.fillStyle = (i + Math.floor(i / SIZE)) % 2 === 0 ? '#FFF4E4' : '#FFE8CE';
      ctx.fill();
    });
    if (chosen.current !== null && !busy()) {
      const i = chosen.current;
      roundRect(ctx, cx(i) - 21, cy(i) - 21, 42, 42, 8);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#F08A38';
      ctx.stroke();
    }
    drawPieces(ctx);
    cells.forEach((cell, i) => {
      if (!cell.hole) drawCover(ctx, cell, i);
    });
    if (view.now?.step.t === 'clear') for (const b of view.now.step.beams) drawBeam(ctx, b, view.now.t);
    fx.draw(ctx);
    if (s.ended && !busy()) {
      label(ctx, s.ended === 'won' ? '过关！' : '步数用完了', SPAN / 2, SPAN * 0.44, 44, s.ended === 'won' ? '#FFE27A' : '#fff');
      if (s.ended === 'won' && s.moves > 0) label(ctx, `剩 ${s.moves} 步 +${fmt(s.moves * MOVE_BONUS)}`, SPAN / 2, SPAN * 0.56, 22, '#fff');
    }
    ctx.restore();
  };

  const canvas = useCanvas({ w: SPAN, h: SPAN, paused, frame, draw });
  const cellAt = (e: PointerEvent): { cell: number; x: number; y: number } => {
    const { x, y } = pointIn(e, SPAN, SPAN);
    const col = Math.min(SIZE - 1, Math.max(0, Math.floor(x / CELL)));
    const row = Math.min(SIZE - 1, Math.max(0, Math.floor(y / CELL)));
    return { cell: row * SIZE + col, x, y };
  };

  return (
    <>
      <Hud>
        <div class="mzg-goals">
          {s.goals.map((g, i) => (
            <GoalChip key={i} goal={g} have={hud.goals[i]!} heads={heads} />
          ))}
        </div>
        <Stat label="步数" value={hud.moves} warn={hud.moves <= 5} />
      </Hud>
      <div class="mzg-field">
        <canvas
          ref={canvas}
          class="mzg-canvas board"
          aria-label="爪爪消消乐"
          style={{ '--ratio': 1 }}
          onPointerDown={e => {
            if (busy() || s.ended) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            view.idle = 0;
            view.hint = null;
            const at = cellAt(e);
            if (chosen.current !== null && neighbours(chosen.current).includes(at.cell)) tryMove(chosen.current, at.cell);
            else {
              chosen.current = at.cell;
              pick.current = { ...at, dragging: true };
            }
          }}
          onPointerMove={e => {
            const from = pick.current;
            if (!from?.dragging) return;
            const { x, y } = pointIn(e, SPAN, SPAN);
            const dx = x - from.x;
            const dy = y - from.y;
            if (Math.max(Math.abs(dx), Math.abs(dy)) < CELL * 0.42) return;
            const to = from.cell + (Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : Math.sign(dy) * SIZE);
            if (neighbours(from.cell).includes(to)) tryMove(from.cell, to);
            else pick.current = null;
          }}
          onPointerUp={() => (pick.current = null)}
          onPointerCancel={() => (pick.current = null)}
        />
      </div>
      <div class="mzg-tools mzg-tip">
        <b>第 {level} 关</b>
        <span>{NEW_THINGS[level] ?? `得分 ${fmt(hud.score)}`}</span>
      </div>
    </>
  );
}

function CoverIcon({ kind }: { kind: 'ice' | 'crate' }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      {kind === 'ice' ? (
        <g>
          <rect x="4" y="4" width="32" height="32" rx="7" fill="#BEE6FA" stroke="#5FB0DE" stroke-width="2.6" />
          <path d="M10 18 L18 10 M10 26 L26 10" stroke="#fff" stroke-width="3" stroke-linecap="round" />
        </g>
      ) : (
        <g stroke="#7C5029" stroke-width="2.4">
          <rect x="4" y="4" width="32" height="32" rx="5" fill="#D29A5C" />
          <path d="M4 15 H36 M4 26 H36" />
        </g>
      )}
    </svg>
  );
}

const GOAL_NAME = { score: '得分', collect: '收集', ice: '化冰', crate: '破箱' } as const;

function GoalChip({ goal, have, heads }: { goal: Pick<Goal, 'kind' | 'color' | 'target'>; have: number; heads: Sprite[] }) {
  const left = Math.max(0, goal.target - have);
  return (
    <span class={`mzg-goal${left === 0 ? ' done' : ''}`} aria-label={`${GOAL_NAME[goal.kind]}还差 ${left}`}>
      {goal.kind === 'collect' && <TokenIcon sprite={heads[goal.color!]!} color={PIECES[goal.color!]!.color} size={30} />}
      {(goal.kind === 'ice' || goal.kind === 'crate') && <CoverIcon kind={goal.kind} />}
      {goal.kind === 'score' && <em>还差</em>}
      <b>{left === 0 ? '✓' : goal.kind === 'score' ? `${fmt(left)} 分` : fmt(left)}</b>
    </span>
  );
}

/** 开始前看这一关要做什么 */
export function Match3Brief({ level }: { level: number }) {
  const heads = useSprites(SPECS);
  const setup: Match3Setup = match3Level(level);
  return (
    <div class="mzg-brief">
      <div class="mzg-goals">
        {heads && setup.goals.map((g, i) => g.kind === 'score' ? <span key={i} class="mzg-goal"><em>拿到</em><b>{fmt(g.target)} 分</b></span> : <GoalChip key={i} goal={g} have={0} heads={PIECES.map(p => heads[p.breed]!)} />)}
      </div>
      <span>{setup.moves} 步以内</span>
    </div>
  );
}
