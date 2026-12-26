import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import type { HapticKind } from '../../native/haptics';
import type { SaveState } from '../../engine/state';
import type { TeamMember } from '../model/park';
import { token } from './canvas';

export interface Outcome {
  score: number;
  stars: number;
  won: boolean;
  /** 做到几成，0 到 1；输了按它给安慰奖 */
  progress: number;
}

/** 每个小游戏的画面都收这些；存档只在翻卡里读（用自己的卡面），发奖由外壳做 */
export interface PlayProps {
  save: SaveState;
  level: number;
  seed: number;
  paused: boolean;
  /** 系统开了「减少动态效果」 */
  reduced: boolean;
  /** 萌宠小队上场的三只，别的游戏是空的 */
  team: readonly TeamMember[];
  onEnd(o: Outcome): void;
  buzz(kind: HapticKind): void;
}

/** 顶上一排：左边留给外壳的暂停按钮 */
export function Hud({ children }: { children: ComponentChildren }) {
  return <div class="mzg-hud">{children}</div>;
}

export function Stat({ label, value, warn = false }: { label: string; value: ComponentChildren; warn?: boolean }) {
  return (
    <div class={`mzg-stat${warn ? ' warn' : ''}`}>
      <small>{label}</small>
      <b>{value}</b>
    </div>
  );
}

export function Loading() {
  return <div class="mzg-loading">正在准备…</div>;
}

/** 圆底宠物头的小图标，和游戏里画的一样 */
export function TokenIcon({ sprite, color, size }: { sprite: HTMLCanvasElement; color: string; size: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const px = Math.round(size * Math.min(2.5, devicePixelRatio || 1));
    canvas.width = px;
    canvas.height = px;
    token(ctx, sprite, px / 2, px / 2, px / 2 - 1.5, color);
  }, [sprite, color, size]);
  return <canvas ref={ref} class="mzg-token" style={{ width: `${size}px`, height: `${size}px` }} />;
}

/** 总是调用最新的那个函数，给定时器和画布循环用 */
export function useLatest<T>(value: T): { readonly current: T } {
  const ref = useRef(value);
  ref.current = value;
  return ref;
}

/** 组件还在时才会响的定时器；离开页面全部取消 */
export function useTimers(): (run: () => void, ms: number) => void {
  const ids = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => () => {
    for (const id of ids.current) clearTimeout(id);
  }, []);
  return (run, ms) => {
    const id = setTimeout(() => {
      ids.current.delete(id);
      run();
    }, ms);
    ids.current.add(id);
  };
}
