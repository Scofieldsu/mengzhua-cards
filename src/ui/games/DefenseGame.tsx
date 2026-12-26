import { useState } from 'preact/hooks';
import type { BreedId } from '../../content';
import { defenseLevel, GUARD_DEBUT, MOUSE_DEBUT, type WaveGroup } from '../../games/defense/levels';
import {
  canPlace, createDefense, defenseProgress, defenseScore, defenseStars, FISH, GUARDS, MICE, place, recall, refundOf, startWave, STEP, stepDefense, upgrade, upgradeCost,
  type Guard, type GuardId, type MouseId,
} from '../../games/defense/logic';
import { COLS, pathCells, pathPoints, pointAt, ROWS, type Point } from '../../games/defense/maps';
import { PetView } from '../../pets/PetView';
import { MouseArt } from './art';
import { Fx, label, pointIn, roundRect, stepper, useCanvas } from './canvas';
import { Hud, Loading, Stat, type PlayProps } from './kit';
import { mouseSprite, petSprite, plateSprite, useSprites, type Sprite, type SpriteSpec } from './sprites';

const CELL = 40;
const W = COLS * CELL;
const H = ROWS * CELL;
const GUARD_IDS = GUARD_DEBUT.map(([, id]) => id);
const MOUSE_IDS = MOUSE_DEBUT.map(([, id]) => id);
const GUARD_TINT: Record<GuardId, string> = { orange: '#FFD9A6', penguin: '#CFE6F8', shiba: '#FFE1B8', hedgehog: '#DDE6B8', otter: '#C9E7EC', capybara: '#EBD2B4' };
const MOUSE_SIZE: Record<MouseId, number> = { normal: 32, fast: 30, armor: 36, swarm: 21, boss: 54 };

const SPECS: Record<string, SpriteSpec> = {
  ...Object.fromEntries(GUARD_IDS.map(id => [id, petSprite(id as BreedId, 'sit', undefined, 170)])),
  ...Object.fromEntries(MOUSE_IDS.map(id => [`m-${id}`, mouseSprite(id)])),
  plate: plateSprite(),
};

export function DefenseGame(props: PlayProps) {
  const sprites = useSprites(SPECS);
  return sprites ? <Play {...props} art={sprites} /> : <Loading />;
}

/** 飞在路上的冰球、贝壳，或者一圈声波 */
interface Flying {
  kind: GuardId;
  from: Point;
  to: Point | null;
  range: number;
  t: number;
}

const px = (cell: number): number => cell * CELL + CELL / 2;

function Play({ level, seed, paused, reduced, onEnd, buzz, art }: PlayProps & { art: Record<string, Sprite> }) {
  const [s] = useState(() => createDefense(level, seed));
  const [fx] = useState(() => new Fx(reduced));
  const [run] = useState(() => stepper(STEP, () => stepDefense(s)));
  const [scene] = useState(() => ({ flying: [] as Flying[], time: 0, end: 0, kick: new Map<number, number>() }));
  const [kind, setKind] = useState<GuardId | null>('orange');
  const [picked, setPicked] = useState<number | null>(null);
  const [fast, setFast] = useState(false);
  const [, redraw] = useState(0);
  const [seen] = useState({ text: '' });
  const refresh = () => redraw(n => n + 1);

  const frame = (dt: number) => {
    scene.time += dt;
    fx.frame(dt);
    for (const f of scene.flying) f.t += dt * (fast ? 2 : 1) * (f.to ? 6 : 3.2);
    scene.flying = scene.flying.filter(f => f.t < 1);
    for (const [id, left] of scene.kick) scene.kick.set(id, Math.max(0, left - dt));
    if (s.ended) {
      const before = scene.end;
      scene.end += dt;
      if (before === 0) buzz('heavy');
      if (before < 1.2 && scene.end >= 1.2) onEnd({ score: defenseScore(s), stars: defenseStars(s), won: s.ended === 'won', progress: defenseProgress(s) });
      return;
    }
    run(fast ? dt * 2 : dt);
    for (const e of s.events) {
      if (e.kind === 'shot') {
        const from = { x: e.guard.col, y: e.guard.row };
        scene.kick.set(e.guard.id, 0.16);
        scene.flying.push({ kind: e.guard.kind, from, to: e.to, range: GUARDS[e.guard.kind].range[e.guard.tier - 1]!, t: 0 });
      } else if (e.kind === 'pop') {
        fx.burst(px(e.at.x), px(e.at.y), '#FFE9C4', e.mouse === 'boss' ? 24 : 7, e.mouse === 'boss' ? 200 : 90);
        fx.text(px(e.at.x), px(e.at.y) - 14, `+${e.coins}`, '#FFE27A', e.mouse === 'boss' ? 26 : 15);
        buzz(e.mouse === 'boss' ? 'heavy' : 'light');
      } else if (e.kind === 'steal') {
        const last = pathPoints(s.level.map).at(-1)!;
        fx.text(px(last.x), px(last.y) - 26, `少了 ${e.count} 条`, '#FF9C8A', 20);
        fx.shake(10);
        buzz('medium');
      } else fx.text(W / 2, H * 0.42, `守住了！+${e.bonus}`, '#FFE27A', 30);
    }
    s.events = [];
    const text = `${s.coins}|${s.fish}|${s.wave}|${s.running}`;
    if (text !== seen.text) {
      seen.text = text;
      refresh();
    }
  };

  const drawGuard = (ctx: CanvasRenderingContext2D, g: Guard) => {
    const x = px(g.col);
    const y = px(g.row);
    roundRect(ctx, x - 18, y - 18, 36, 36, 10);
    ctx.fillStyle = GUARD_TINT[g.kind];
    ctx.fill();
    ctx.lineWidth = picked === g.id ? 3 : 1.6;
    ctx.strokeStyle = picked === g.id ? '#F08A38' : 'rgba(110, 80, 50, 0.55)';
    ctx.stroke();
    const kick = (scene.kick.get(g.id) ?? 0) / 0.16;
    const k = 1 + kick * 0.14;
    const bob = g.kind === 'capybara' && !reduced ? Math.sin(scene.time * 2) * 1 : 0;
    ctx.drawImage(art[g.kind]!, x - 19 * k, y + 17 - 44 * k + bob, 38 * k, 44 * k);
    for (let i = 1; i < g.tier; i++) label(ctx, '★', x + 13 - (i - 1) * 11, y - 15, 10, '#FFD75E');
  };

  const draw = (ctx: CanvasRenderingContext2D) => {
    ctx.save();
    roundRect(ctx, 0, 0, W, H, 16);
    ctx.clip();
    fx.offset(ctx);
    ctx.fillStyle = '#CDE6AE';
    ctx.fillRect(-20, -20, W + 40, H + 40);
    const road = pathCells(s.level.map);
    for (let i = 0; i < COLS * ROWS; i++) {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      if ((col + row) % 2 === 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.fillRect(col * CELL, row * CELL, CELL, CELL);
      }
    }
    const points = pathPoints(s.level.map);
    const start = points[0]!;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const [w, color] of [[36, '#C89B63'], [30, '#F0D5A6']] as const) {
      ctx.lineWidth = w;
      ctx.strokeStyle = color;
      ctx.beginPath();
      // 入口从画面外面接进来
      const second = points[1]!;
      ctx.moveTo(px(start.x - (second.x - start.x)), px(start.y - (second.y - start.y)));
      for (const p of points) ctx.lineTo(px(p.x), px(p.y));
      ctx.stroke();
    }
    const last = points.at(-1)!;
    ctx.drawImage(art.plate!, px(last.x) - 25, px(last.y) - 29, 50, 50);
    label(ctx, String(s.fish), px(last.x) + 17, px(last.y) + 14, 16, s.fish <= 3 ? '#FF9C8A' : '#fff');

    if (kind && !picked && s.coins >= GUARDS[kind].cost[0]) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
      for (let i = 0; i < COLS * ROWS; i++) {
        const col = i % COLS;
        const row = Math.floor(i / COLS);
        if (road.has(i) || !canPlace(s, col, row)) continue;
        ctx.beginPath();
        ctx.arc(px(col), px(row), 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const chosen = s.guards.find(g => g.id === picked);
    if (chosen) {
      ctx.beginPath();
      ctx.arc(px(chosen.col), px(chosen.row), GUARDS[chosen.kind].range[chosen.tier - 1]! * CELL, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(240, 138, 56, 0.16)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(240, 138, 56, 0.7)';
      ctx.stroke();
    }
    for (const g of [...s.guards].sort((a, b) => a.row - b.row)) drawGuard(ctx, g);

    for (const m of [...s.mice].sort((a, b) => a.at - b.at)) {
      const p = pointAt(s.level.map, m.at);
      const ahead = pointAt(s.level.map, m.at + 0.3);
      const size = MOUSE_SIZE[m.kind];
      const hop = reduced ? 0 : Math.abs(Math.sin(scene.time * 9 + m.id)) * 3;
      ctx.save();
      ctx.translate(px(p.x), px(p.y) - hop);
      if (ahead.x > p.x) ctx.scale(-1, 1);
      if (m.slowLeft > 0) {
        ctx.shadowColor = '#4F8FE0';
        ctx.shadowBlur = 12;
      }
      ctx.drawImage(art[`m-${m.kind}`]!, -size / 2, -size / 2, size, size);
      ctx.restore();
      if (m.hp < m.maxHp) {
        const w = Math.max(20, size * 0.8);
        ctx.fillStyle = 'rgba(70, 45, 30, 0.6)';
        ctx.fillRect(px(p.x) - w / 2, px(p.y) - size / 2 - 7, w, 4);
        ctx.fillStyle = '#EE5A44';
        ctx.fillRect(px(p.x) - w / 2, px(p.y) - size / 2 - 7, (w * m.hp) / m.maxHp, 4);
      }
    }
    for (const f of scene.flying) {
      const x = px(f.from.x);
      const y = px(f.from.y);
      if (!f.to) {
        ctx.beginPath();
        ctx.arc(x, y, f.range * CELL * f.t, 0, Math.PI * 2);
        ctx.lineWidth = 5 * (1 - f.t) + 1;
        ctx.strokeStyle = f.kind === 'shiba' ? `rgba(79, 143, 224, ${1 - f.t})` : `rgba(140, 104, 60, ${1 - f.t})`;
        ctx.stroke();
        continue;
      }
      const tx = x + (px(f.to.x) - x) * f.t;
      const ty = y + (px(f.to.y) - y) * f.t;
      if (f.kind === 'orange') {
        ctx.lineWidth = 3;
        ctx.strokeStyle = `rgba(255, 255, 255, ${1 - f.t * 0.6})`;
        for (const d of [-6, 0, 6]) {
          ctx.beginPath();
          ctx.moveTo(px(f.to.x) + d - 5, px(f.to.y) - 9);
          ctx.lineTo(px(f.to.x) + d + 5, px(f.to.y) + 9);
          ctx.stroke();
        }
        continue;
      }
      ctx.beginPath();
      ctx.arc(tx, ty, f.kind === 'otter' ? 6.5 : 5, 0, Math.PI * 2);
      ctx.fillStyle = f.kind === 'otter' ? '#F4C9A8' : '#DDF3FF';
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = f.kind === 'otter' ? '#8A5A3C' : '#5FA8D8';
      ctx.stroke();
    }
    fx.draw(ctx);
    if (s.ended) label(ctx, s.ended === 'won' ? '守住了！' : '小鱼干没了', W / 2, H * 0.45, 42, s.ended === 'won' ? '#FFE27A' : '#fff');
    ctx.restore();
  };

  const canvas = useCanvas({ w: W, h: H, paused, frame, draw });

  const tap = (e: PointerEvent) => {
    if (s.ended) return;
    const p = pointIn(e, W, H);
    const col = Math.floor(p.x / CELL);
    const row = Math.floor(p.y / CELL);
    const there = s.guards.find(g => g.col === col && g.row === row);
    if (there) setPicked(picked === there.id ? null : there.id);
    else if (picked) setPicked(null);
    else if (kind && place(s, kind, col, row)) {
      buzz('light');
      fx.burst(px(col), px(row), GUARD_TINT[kind], 10);
      refresh();
    } else if (kind && canPlace(s, col, row)) fx.text(px(col), px(row), '币不够', '#FF9C8A', 16);
  };

  const guard = s.guards.find(g => g.id === picked);
  const price = guard ? upgradeCost(guard) : null;
  const total = s.level.waves.length;
  return (
    <>
      <Hud>
        <Stat label="小鱼干" value={`${s.fish} / ${FISH}`} warn={s.fish <= 3} />
        <Stat label="币" value={s.coins} />
        <Stat label="波数" value={`${Math.min(total, s.wave + 1)} / ${total}`} />
      </Hud>
      <div class="mzg-field">
        <canvas ref={canvas} class="mzg-canvas" aria-label="守护小鱼干" style={{ '--ratio': W / H }} onPointerDown={tap} />
      </div>
      <div class="mzg-tools mzg-camp">
        {guard ? (
          <div class="info">
            <span class="art"><PetView breed={guard.kind as BreedId} /></span>
            <span class="text">
              <b>{GUARDS[guard.kind].name} {guard.tier} 级</b>
              <small>{GUARDS[guard.kind].text}</small>
            </span>
            <button
              class="mzg-mini"
              disabled={price === null || s.coins < price}
              onClick={() => {
                if (!upgrade(s, guard.id)) return;
                buzz('medium');
                fx.burst(px(guard.col), px(guard.row), '#FFD75E', 14);
                refresh();
              }}
            >
              {price === null ? '满级' : `升级 ${price}`}
            </button>
            <button
              class="mzg-mini"
              onClick={() => {
                recall(s, guard.id);
                setPicked(null);
              }}
            >
              收回 {refundOf(s, guard)}
            </button>
          </div>
        ) : (
          <div class="shop">
            {s.level.guards.map(id => (
              <button key={id} data-guard={id} class={`${kind === id ? 'on' : ''}${s.coins < GUARDS[id].cost[0] ? ' poor' : ''}`} onClick={() => setKind(id)}>
                <span class="art"><PetView breed={id as BreedId} title={GUARDS[id].name} /></span>
                <b>{GUARDS[id].cost[0]}</b>
              </button>
            ))}
          </div>
        )}
        <div class="go">
          <span class="wave">
            {s.running ? '老鼠来了！' : <>下一波 <Wave groups={s.level.waves[s.wave] ?? []} /></>}
          </span>
          <button class="mzg-mini" aria-pressed={fast} onClick={() => setFast(!fast)}>{fast ? '2 倍速' : '1 倍速'}</button>
          <button
            class="mz-btn pri"
            disabled={s.running || s.ended !== null}
            onClick={() => {
              if (startWave(s)) refresh();
            }}
          >
            {s.running ? '进行中' : '开始这一波'}
          </button>
        </div>
        {!guard && !s.running && kind && <p>{GUARDS[kind].name}：{GUARDS[kind].text}</p>}
      </div>
    </>
  );
}

function Wave({ groups }: { groups: readonly WaveGroup[] }) {
  return (
    <span class="mzg-wave">
      {groups.map(g => (
        <span key={g.kind} aria-label={`${MICE[g.kind].name} ${g.count} 只`}>
          <MouseArt kind={g.kind} />×{g.count}
        </span>
      ))}
    </span>
  );
}

/** 开始前：这一关会来哪些老鼠、有几波，以及新出现的 */
export function DefenseBrief({ level }: { level: number }) {
  const spec = defenseLevel(level);
  const total = new Map<MouseId, number>();
  for (const g of spec.waves.flat()) total.set(g.kind, (total.get(g.kind) ?? 0) + g.count);
  const guard = level > 1 ? GUARD_DEBUT.find(([from]) => from === level)?.[1] : undefined;
  const mouse = level > 1 ? MOUSE_DEBUT.find(([from]) => from === level)?.[1] : undefined;
  return (
    <div class="mzg-brief">
      <span>{spec.waves.length} 波</span>
      <Wave groups={[...total].map(([kind, count]) => ({ kind, count }))} />
      {guard && <span class="new">新伙伴「{GUARDS[guard].name}」：{GUARDS[guard].text}</span>}
      {mouse && <span class="new">新老鼠「{MICE[mouse].name}」：{MICE[mouse].text}</span>}
    </div>
  );
}
