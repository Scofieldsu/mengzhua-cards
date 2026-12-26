import { useState } from 'preact/hooks';
import { getPet } from '../../content';
import { catchStars, createCatch, FEVER_AT, FEVER_SECONDS, FIELD, moveTo, ROUND_SECONDS, STAR_MARKS, STEP, stepCatch, type ItemKind } from '../../games/catch/logic';
import { fmt } from '../model/format';
import { Fx, label, pointIn, roundRect, stepper, useCanvas } from './canvas';
import { Hud, Loading, Stat, type PlayProps } from './kit';
import { petSprite, snackSprite, useSprites, type Sprite, type SpriteSpec } from './sprites';

const KINDS: readonly ItemKind[] = ['fish', 'stick', 'freeze-dried', 'can', 'gold', 'chili', 'clock'];
const SPARK: Record<ItemKind, string> = { fish: '#F0B25C', stick: '#E98CA0', 'freeze-dried': '#D9BE98', can: '#8FC4DE', gold: '#FFD75E', chili: '#E5402F', clock: '#93A0B4' };

/** 出场的是最近领养的那只，穿着它的衣服；还没有宠物时借橘子来接 */
export function CatchGame(props: PlayProps) {
  const pet = props.save.pets.adopted.at(-1);
  const breed = (pet && getPet(pet.seriesId)?.breed) ?? 'orange';
  const sprites = useSprites<string>({
    sit: petSprite(breed, 'sit', pet?.outfit),
    eat: petSprite(breed, 'play', pet?.outfit),
    ...(Object.fromEntries(KINDS.map(k => [k, snackSprite(k)])) as Record<ItemKind, SpriteSpec>),
  });
  return sprites ? <Play {...props} art={sprites} /> : <Loading />;
}

function Play({ seed, paused, reduced, onEnd, buzz, art }: PlayProps & { art: Record<string, Sprite> }) {
  const [s] = useState(() => createCatch(seed));
  const [fx] = useState(() => new Fx(reduced));
  const [run] = useState(() => stepper(STEP, () => stepCatch(s)));
  /** 接到之后高兴一下，还剩多久 */
  const [mood] = useState({ happy: 0, hurt: 0, end: 0 });
  const [hud, setHud] = useState({ score: 0, left: ROUND_SECONDS, combo: 0, fever: false });

  const frame = (dt: number) => {
    fx.frame(dt);
    mood.happy = Math.max(0, mood.happy - dt);
    mood.hurt = Math.max(0, mood.hurt - dt);
    if (s.ended) {
      const before = mood.end;
      mood.end += dt;
      if (before < 0.9 && mood.end >= 0.9) {
        const stars = catchStars(s.score);
        onEnd({ score: s.score, stars, won: stars > 0, progress: Math.min(1, s.score / STAR_MARKS[0]) });
      }
      return;
    }
    run(dt);
    for (const e of s.events) {
      if (e.kind === 'fever') {
        fx.text(FIELD.w / 2, 190, '狂欢时间！', '#FFE27A', 38);
        fx.burst(e.x, e.y - 30, '#FFD75E', 26, 240);
        buzz('heavy');
      } else if (e.kind === 'chili' || e.kind === 'clock') {
        mood.hurt = 0.5;
        fx.text(e.x, e.y - 40, e.kind === 'chili' ? '−3 秒' : '变慢了', '#FF9C8A', 24);
        fx.burst(e.x, e.y, SPARK[e.kind], 12);
        fx.shake(9);
        buzz('medium');
      } else {
        mood.happy = 0.25;
        fx.text(e.x, e.y - 42, `+${e.points}`, e.kind === 'gold' ? '#FFE27A' : '#fff', e.kind === 'gold' ? 28 : 20);
        fx.burst(e.x, e.y - 10, SPARK[e.kind], 7);
        buzz('light');
      }
    }
    s.events = [];
    const left = Math.max(0, Math.ceil(s.left));
    const fever = s.fever > 0;
    const combo = s.combo % FEVER_AT;
    if (hud.score !== s.score || hud.left !== left || hud.combo !== combo || hud.fever !== fever) setHud({ score: s.score, left, combo, fever });
  };

  const draw = (ctx: CanvasRenderingContext2D) => {
    const fever = s.fever > 0;
    ctx.save();
    roundRect(ctx, 0, 0, FIELD.w, FIELD.h, 18);
    ctx.clip();
    const sky = ctx.createLinearGradient(0, 0, 0, FIELD.h);
    sky.addColorStop(0, fever ? '#FFD98A' : '#CFEAF7');
    sky.addColorStop(1, fever ? '#FFF0C2' : '#F2FAE8');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, FIELD.w, FIELD.h);
    if (fever && !reduced) {
      ctx.save();
      ctx.translate(FIELD.w / 2, FIELD.h * 0.85);
      ctx.rotate((s.played * 0.5) % (Math.PI * 2));
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      for (let i = 0; i < 12; i++) {
        ctx.rotate(Math.PI / 6);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-44, -640);
        ctx.lineTo(44, -640);
        ctx.fill();
      }
      ctx.restore();
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      for (const [x, y, r] of [[70, 84, 24], [98, 78, 31], [128, 88, 21], [256, 150, 20], [282, 143, 27], [309, 153, 18]] as const) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = fever ? '#F2C76A' : '#A9D68B';
    ctx.beginPath();
    ctx.ellipse(FIELD.w / 2, FIELD.h + 34, 290, 74, 0, 0, Math.PI * 2);
    ctx.fill();
    fx.offset(ctx);

    for (const it of s.items) {
      ctx.save();
      ctx.translate(it.x, it.y);
      ctx.rotate(it.kind === 'chili' || it.kind === 'clock' ? Math.sin(it.y / 26) * 0.25 : it.spin * it.y * 0.008);
      if (it.kind === 'gold') {
        ctx.shadowColor = '#FFC400';
        ctx.shadowBlur = 22;
      }
      const size = it.kind === 'chili' || it.kind === 'clock' ? 46 : 54;
      ctx.drawImage(art[it.kind]!, -size / 2, -size / 2, size, size);
      ctx.restore();
    }

    ctx.fillStyle = 'rgba(70, 90, 40, 0.18)';
    ctx.beginPath();
    ctx.ellipse(s.x, FIELD.petY + 42, 36, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(s.x + (mood.hurt > 0 ? Math.sin(mood.hurt * 60) * 4 : 0), FIELD.petY + 44);
    const lean = Math.max(-0.16, Math.min(0.16, (s.target - s.x) / 260));
    ctx.rotate(lean);
    const hop = mood.happy > 0 ? 1 + 0.12 * Math.sin((mood.happy / 0.25) * Math.PI) : 1;
    ctx.scale(2 - hop, hop);
    if (s.slow > 0) ctx.globalAlpha = 0.65;
    ctx.drawImage(mood.happy > 0 ? art.eat! : art.sit!, -46, -104, 92, 106);
    ctx.restore();
    if (s.slow > 0) label(ctx, '走不快…', s.x, FIELD.petY - 74, 15, '#DCE8FF');
    fx.draw(ctx);
    if (s.ended) label(ctx, '时间到！', FIELD.w / 2, 220, 42, '#FFF3C4');
    else if (s.left <= 5) label(ctx, String(Math.ceil(s.left)), FIELD.w / 2, 90, 54, '#FF9C8A');
    ctx.restore();
  };

  const canvas = useCanvas({ w: FIELD.w, h: FIELD.h, paused, frame, draw });
  const move = (e: PointerEvent) => moveTo(s, pointIn(e, FIELD.w, FIELD.h).x);

  return (
    <>
      <Hud>
        <Stat label="得分" value={fmt(hud.score)} />
        <Stat label="还剩" value={`${hud.left} 秒`} warn={hud.left <= 10} />
      </Hud>
      <div class="mzg-field">
        <canvas
          ref={canvas}
          class="mzg-canvas"
          aria-label="接零食大作战"
          style={{ '--ratio': FIELD.w / FIELD.h }}
          onPointerDown={e => {
            e.currentTarget.setPointerCapture(e.pointerId);
            move(e);
          }}
          onPointerMove={e => {
            if (e.buttons > 0 || e.pointerType === 'mouse') move(e);
          }}
        />
      </div>
      <div class={`mzg-tools mzg-combo${hud.fever ? ' fever' : ''}`}>
        <span>{hud.fever ? `狂欢 ${FEVER_SECONDS} 秒，得分翻倍` : `再接 ${FEVER_AT - hud.combo} 个进入狂欢`}</span>
        <div>
          {Array.from({ length: FEVER_AT }, (_, i) => (
            <i key={i} class={hud.fever || i < hud.combo ? 'on' : ''} />
          ))}
        </div>
      </div>
    </>
  );
}
