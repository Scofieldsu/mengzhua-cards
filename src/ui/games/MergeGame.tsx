import { useRef, useState } from 'preact/hooks';
import { aimAt, createMerge, drop, FIELD, mergeStars, OVER_LIMIT, STAR_MARKS, STEP, stepMerge, TIERS } from '../../games/merge/logic';
import { fmt } from '../model/format';
import { Fx, pointIn, roundRect, stepper, token, useCanvas } from './canvas';
import { Hud, Loading, Stat, TokenIcon, type PlayProps } from './kit';
import { headSprite, useSprites, type Sprite, type SpriteSpec } from './sprites';

const COLORS = ['#FFE9BF', '#DCC4A4', '#FFD9E2', '#FFF0A0', '#BFE0F5', '#FFC78F', '#FFDFA8', '#CFE3EA', '#E9CBA6', '#CFE8C4'];
const SPECS = Object.fromEntries(TIERS.map(t => [t.breed, headSprite(t.breed)])) as Record<string, SpriteSpec>;

export function MergeGame(props: PlayProps) {
  const sprites = useSprites(SPECS);
  return sprites ? <Play {...props} heads={TIERS.map(t => sprites[t.breed]!)} /> : <Loading />;
}

function Play({ seed, paused, reduced, onEnd, buzz, heads }: PlayProps & { heads: Sprite[] }) {
  const [s] = useState(() => createMerge(seed));
  const [fx] = useState(() => new Fx(reduced));
  const [run] = useState(() => stepper(STEP, () => stepMerge(s)));
  const [hud, setHud] = useState({ score: 0, next: s.next, best: 0 });
  const down = useRef(false);
  const overFor = useRef(0);

  const frame = (dt: number) => {
    fx.frame(dt);
    if (s.ended) {
      const before = overFor.current;
      overFor.current += dt;
      if (before < 1 && overFor.current >= 1) {
        const stars = mergeStars(s.score);
        onEnd({ score: s.score, stars, won: stars > 0, progress: Math.min(1, s.score / STAR_MARKS[0]) });
      }
      return;
    }
    run(dt);
    for (const e of s.events) {
      const color = e.tier < 0 ? '#FFD75E' : COLORS[e.tier]!;
      fx.burst(e.x, e.y, color, e.tier < 0 ? 26 : 8 + e.tier, 110 + e.tier * 14);
      fx.text(e.x, e.y - 10, e.combo > 1 ? `+${e.points} 连${e.combo}` : `+${e.points}`, '#FFF3C4', 16 + Math.min(12, e.points / 6));
      if (e.tier < 0 || e.tier >= 6) fx.shake(8);
      buzz(e.tier < 0 || e.tier >= 7 ? 'heavy' : e.tier >= 4 ? 'medium' : 'light');
    }
    s.events = [];
    if (s.ended) buzz('heavy');
    if (hud.score !== s.score || hud.next !== s.next || hud.best !== s.best) setHud({ score: s.score, next: s.next, best: s.best });
  };

  const draw = (ctx: CanvasRenderingContext2D) => {
    ctx.save();
    const sky = ctx.createLinearGradient(0, 0, 0, FIELD.h);
    sky.addColorStop(0, '#FFF9EE');
    sky.addColorStop(1, '#FFE9CC');
    roundRect(ctx, 0, 0, FIELD.w, FIELD.h, 18);
    ctx.fillStyle = sky;
    ctx.fill();
    ctx.clip();
    fx.offset(ctx);

    const danger = Math.min(1, s.over / OVER_LIMIT);
    ctx.setLineDash([9, 8]);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = danger > 0 ? `rgba(224, 62, 44, ${0.55 + 0.45 * danger})` : 'rgba(200, 140, 80, 0.5)';
    ctx.beginPath();
    ctx.moveTo(8, FIELD.line);
    ctx.lineTo(FIELD.w - 8, FIELD.line);
    ctx.stroke();

    if (!s.ended) {
      const tier = TIERS[s.hold]!;
      const ready = 1 - Math.min(1, s.wait / 0.5);
      ctx.lineWidth = 2;
      ctx.strokeStyle = `rgba(200, 140, 80, ${0.35 * ready})`;
      ctx.beginPath();
      ctx.moveTo(s.aim, FIELD.dropY + tier.r);
      ctx.lineTo(s.aim, FIELD.h - 6);
      ctx.stroke();
      ctx.setLineDash([]);
      token(ctx, heads[s.hold]!, s.aim, FIELD.dropY, tier.r * (0.4 + 0.6 * ready), COLORS[s.hold]!);
    }
    ctx.setLineDash([]);
    for (const b of s.bodies) token(ctx, heads[b.tier]!, b.x, b.y, b.r, COLORS[b.tier]!, b.a);
    if (danger > 0) {
      ctx.fillStyle = `rgba(224, 62, 44, ${0.12 * danger})`;
      ctx.fillRect(0, 0, FIELD.w, FIELD.h);
    }
    fx.draw(ctx);
    ctx.restore();
  };

  const canvas = useCanvas({ w: FIELD.w, h: FIELD.h, paused, frame, draw });
  const aim = (e: PointerEvent) => aimAt(s, pointIn(e, FIELD.w, FIELD.h).x);

  return (
    <>
      <Hud>
        <Stat label="得分" value={fmt(hud.score)} />
        <div class="mzg-next">
          <small>下一只</small>
          <TokenIcon sprite={heads[hud.next]!} color={COLORS[hud.next]!} size={38} />
        </div>
      </Hud>
      <div class="mzg-field">
        <canvas
          ref={canvas}
          class="mzg-canvas"
          aria-label="合成大萌宠"
          style={{ '--ratio': FIELD.w / FIELD.h }}
          onPointerDown={e => {
            down.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            aim(e);
          }}
          onPointerMove={e => {
            if (down.current) aim(e);
          }}
          onPointerUp={e => {
            if (!down.current) return;
            down.current = false;
            aim(e);
            if (drop(s)) buzz('light');
          }}
          onPointerCancel={() => (down.current = false)}
        />
      </div>
      <div class="mzg-tools mzg-chain" aria-hidden="true">
        {TIERS.map((t, i) => (
          <span key={t.breed} class={i <= hud.best ? 'got' : ''}>
            <TokenIcon sprite={heads[i]!} color={COLORS[i]!} size={22 + i * 1.4} />
          </span>
        ))}
      </div>
    </>
  );
}
