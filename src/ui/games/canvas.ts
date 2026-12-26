import { useEffect, useRef } from 'preact/hooks';

export interface CanvasGame {
  /** 游戏里的坐标大小，和屏幕像素无关 */
  w: number;
  h: number;
  paused: boolean;
  /** 过了 dt 秒 */
  frame(dt: number): void;
  draw(ctx: CanvasRenderingContext2D): void;
}

/** 画面每帧一次；手机卡住很久时最多补这么多秒，不会一下子跳过去 */
const MAX_DT = 0.1;
const MAX_DENSITY = 2.5;

/** 一块按比例缩放的画布和它的每帧循环。暂停时停掉循环，只留最后一帧 */
export function useCanvas(game: CanvasGame): { current: HTMLCanvasElement | null } {
  const ref = useRef<HTMLCanvasElement>(null);
  const live = useRef(game);
  live.current = game;
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const { w, h } = live.current;
    const paint = () => {
      const px = Math.round(canvas.clientWidth * Math.min(MAX_DENSITY, devicePixelRatio || 1));
      if (px === 0) return;
      if (canvas.width !== px) {
        canvas.width = px;
        canvas.height = Math.round((px * h) / w);
      }
      const k = canvas.width / w;
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.clearRect(0, 0, w, h);
      live.current.draw(ctx);
    };
    let frame = 0;
    let last: number | null = null;
    const tick = (t: number): void => {
      if (last !== null) live.current.frame(Math.min(MAX_DT, Math.max(0, (t - last) / 1000)));
      last = t;
      paint();
      frame = requestAnimationFrame(tick);
    };
    if (live.current.paused) paint();
    else frame = requestAnimationFrame(tick);
    const observer = new ResizeObserver(paint);
    observer.observe(canvas);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [game.paused]);
  return ref;
}

/** 手指在游戏坐标里的位置 */
export function pointIn(e: PointerEvent, w: number, h: number): { x: number; y: number } {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * w, y: ((e.clientY - r.top) / r.height) * h };
}

/** 固定步长：攒够一步走一步，剩下的留到下一帧 */
export function stepper(step: number, run: () => void): (dt: number) => void {
  let left = 0;
  return dt => {
    left += dt;
    while (left >= step) {
      left -= step;
      run();
    }
  };
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
}

interface FloatText {
  x: number;
  y: number;
  text: string;
  color: string;
  size: number;
  life: number;
}

/** 飘字和小碎片。开了「减少动态效果」时只留飘字 */
export class Fx {
  private particles: Particle[] = [];
  private texts: FloatText[] = [];
  /** 震屏还剩多少 */
  private shaking = 0;

  constructor(private readonly reduced: boolean) {}

  text(x: number, y: number, text: string, color = '#fff', size = 20): void {
    this.texts.push({ x, y, text, color, size, life: 0.9 });
  }

  burst(x: number, y: number, color: string, count = 10, power = 130): void {
    if (this.reduced) return;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random();
      const v = power * (0.5 + Math.random() * 0.7);
      const max = 0.35 + Math.random() * 0.35;
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: max, max, size: 3 + Math.random() * 4, color });
    }
  }

  shake(power: number): void {
    if (!this.reduced) this.shaking = Math.max(this.shaking, power);
  }

  frame(dt: number): void {
    this.shaking = Math.max(0, this.shaking - dt * 26);
    for (const p of this.particles) {
      p.life -= dt;
      p.vy += 320 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (const t of this.texts) {
      t.life -= dt;
      t.y -= 42 * dt;
    }
    this.particles = this.particles.filter(p => p.life > 0);
    this.texts = this.texts.filter(t => t.life > 0);
  }

  /** 画之前先挪一下画布，画完由调用方 restore */
  offset(ctx: CanvasRenderingContext2D): void {
    if (this.shaking > 0) ctx.translate((Math.random() - 0.5) * this.shaking, (Math.random() - 0.5) * this.shaking);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      ctx.globalAlpha = Math.min(1, (p.life / p.max) * 1.6);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const t of this.texts) {
      ctx.globalAlpha = Math.min(1, t.life * 2.4);
      label(ctx, t.text, t.x, t.y, t.size, t.color);
    }
    ctx.globalAlpha = 1;
  }
}

/** 带深色描边的粗字，压在什么底色上都看得清 */
export function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, outline = '#5A3A22'): void {
  ctx.font = `900 ${size}px system-ui, "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(3, size * 0.2);
  ctx.strokeStyle = outline;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/** 圆底加宠物头：合成和消消乐里的一只 */
export function token(ctx: CanvasRenderingContext2D, sprite: HTMLCanvasElement, x: number, y: number, r: number, color: string, angle = 0): void {
  ctx.save();
  ctx.translate(x, y);
  if (angle) ctx.rotate(angle);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.save();
  ctx.clip();
  const w = r * 2.06;
  ctx.drawImage(sprite, -w / 2, -w / 2, w, w);
  ctx.restore();
  ctx.lineWidth = Math.max(1.6, r * 0.055);
  ctx.strokeStyle = 'rgba(90, 64, 54, 0.75)';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-r * 0.42, -r * 0.5, r * 0.2, Math.PI * 1.05, Math.PI * 1.6);
  ctx.lineWidth = Math.max(1.4, r * 0.07);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
