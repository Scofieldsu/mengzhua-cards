import type { ComponentChildren } from 'preact';
import type { ItemKind } from '../../games/catch/logic';
import type { MouseId } from '../../games/defense/logic';
import type { FoeId } from '../../games/duel/roster';
import { STROKE } from '../../pets/poses';

/** 小游戏里新画的东西：敌人、老鼠、辣椒、闹钟。画法跟宠物一致：深棕描边、圆脸、小腮红 */
const ink = { stroke: STROKE, 'stroke-width': 3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' } as const;

function Face({ x, y, angry = true, scale = 1 }: { x: number; y: number; angry?: boolean; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <ellipse cx="-11" cy="0" rx="4.4" ry="5.4" fill={STROKE} />
      <ellipse cx="11" cy="0" rx="4.4" ry="5.4" fill={STROKE} />
      <circle cx="-9.6" cy="-2" r="1.6" fill="#fff" />
      <circle cx="12.4" cy="-2" r="1.6" fill="#fff" />
      {angry && <path d="M-18 -9 L-7 -6 M18 -9 L7 -6" fill="none" {...ink} />}
      <path d={angry ? 'M-5 11 Q0 7 5 11' : 'M-5 8 Q0 13 5 8'} fill="none" {...ink} stroke-width="2.4" />
      <ellipse cx="-19" cy="8" rx="4.6" ry="2.8" fill="#FF8FA0" opacity="0.6" />
      <ellipse cx="19" cy="8" rx="4.6" ry="2.8" fill="#FF8FA0" opacity="0.6" />
    </g>
  );
}

const FOE_ART: Record<FoeId, () => ComponentChildren> = {
  dust: () => (
    <g>
      <path d="M50 14 C58 6 70 12 69 22 C80 20 88 30 82 39 C93 44 93 58 83 62 C87 73 77 83 67 79 C62 90 48 91 43 82 C33 89 20 82 22 71 C10 69 6 55 15 48 C7 39 13 26 25 27 C26 14 41 8 50 14 Z" fill="#B7AFA8" {...ink} />
      <path d="M30 33 Q36 26 43 31 M60 72 Q68 72 71 65 M24 58 Q22 64 28 68" fill="none" {...ink} stroke="#8E857E" stroke-width="2.4" />
      <Face x={50} y={50} />
    </g>
  ),
  cucumber: () => (
    <g>
      <path d="M34 20 C38 6 62 6 66 20 C74 44 74 64 67 82 C62 94 38 94 33 82 C26 64 26 44 34 20 Z" fill="#7FB65A" {...ink} />
      <path d="M41 17 C37 36 37 68 42 86 M59 17 C63 36 63 68 58 86" fill="none" stroke="#A9D584" stroke-width="4" stroke-linecap="round" />
      <path d="M50 10 C48 3 56 0 60 3" fill="none" {...ink} stroke="#5C8A3C" />
      <g fill="#5C8A3C"><circle cx="37" cy="66" r="2" /><circle cx="63" cy="70" r="2" /><circle cx="50" cy="78" r="2" /></g>
      <Face x={50} y={44} scale={0.9} />
    </g>
  ),
  yarnball: () => (
    <g>
      <path d="M78 74 C92 78 96 88 84 92 C74 95 66 90 58 93" fill="none" stroke={STROKE} stroke-width="7" stroke-linecap="round" />
      <path d="M78 74 C92 78 96 88 84 92 C74 95 66 90 58 93" fill="none" stroke="#E2788F" stroke-width="3.6" stroke-linecap="round" />
      <circle cx="48" cy="50" r="36" fill="#E2788F" {...ink} />
      <path d="M18 34 Q46 20 74 28 M14 48 Q22 36 32 30 M16 66 Q46 84 80 64 M26 78 Q48 90 72 76 M68 20 Q86 40 82 62 M60 16 Q78 26 84 42" fill="none" stroke="#FFC2CF" stroke-width="3" stroke-linecap="round" />
      <Face x={47} y={50} />
    </g>
  ),
  vacuum: () => (
    <g>
      <path d="M70 46 C92 40 92 14 72 12 C60 11 54 18 52 26" fill="none" stroke={STROKE} stroke-width="12" stroke-linecap="round" />
      <path d="M70 46 C92 40 92 14 72 12 C60 11 54 18 52 26" fill="none" stroke="#93A0B4" stroke-width="6.5" stroke-linecap="round" />
      <path d="M14 78 V54 C14 34 30 26 46 26 C66 26 78 38 78 56 V78 Z" fill="#6D8FD0" {...ink} />
      <path d="M14 64 H78" fill="none" stroke="#A9C2F0" stroke-width="4" />
      <path d="M6 76 H86 V84 C86 88 82 90 78 90 H14 C10 90 6 88 6 84 Z" fill="#4C5F86" {...ink} />
      <circle cx="26" cy="90" r="6" fill="#39455F" {...ink} /><circle cx="66" cy="90" r="6" fill="#39455F" {...ink} />
      <Face x={46} y={48} />
    </g>
  ),
  clock: () => (
    <g>
      <path d="M22 26 C10 16 24 4 34 14 Z M78 26 C90 16 76 4 66 14 Z" fill="#F2C14E" {...ink} />
      <path d="M50 14 V6 M44 6 H56 M28 82 L20 93 M72 82 L80 93" fill="none" {...ink} stroke-width="5" />
      <circle cx="50" cy="52" r="36" fill="#E8614F" {...ink} />
      <circle cx="50" cy="52" r="28" fill="#FFF6E6" {...ink} stroke-width="2.4" />
      <path d="M50 28 V32 M50 72 V76 M26 52 H30 M70 52 H74" fill="none" {...ink} stroke-width="2.4" />
      <Face x={50} y={51} scale={0.86} />
    </g>
  ),
  shower: () => (
    <g>
      <path d="M50 54 V74 C50 90 70 90 76 80" fill="none" stroke={STROKE} stroke-width="14" stroke-linecap="round" />
      <path d="M50 54 V74 C50 90 70 90 76 80" fill="none" stroke="#C7D3DC" stroke-width="8" stroke-linecap="round" />
      <path d="M14 48 C14 24 30 12 50 12 C70 12 86 24 86 48 Z" fill="#8FC4DE" {...ink} />
      <rect x="9" y="46" width="82" height="12" rx="6" fill="#DCE8EF" {...ink} />
      <g fill="#6FB4DC" stroke={STROKE} stroke-width="1.8"><path d="M20 66 q-5 8 0 11 q5 -3 0 -11 Z" /><path d="M34 70 q-5 8 0 11 q5 -3 0 -11 Z" /><path d="M66 64 q-5 8 0 11 q5 -3 0 -11 Z" /><path d="M84 66 q-5 8 0 11 q5 -3 0 -11 Z" /></g>
      <Face x={50} y={32} scale={0.92} />
    </g>
  ),
};

export function FoeArt({ id, boss = false }: { id: FoeId; boss?: boolean }) {
  return (
    <svg viewBox={boss ? '-4 -16 108 116' : '0 0 100 100'} aria-hidden="true">
      {FOE_ART[id]()}
      {boss && <path d="M30 6 L26 -13 L40 -3 L50 -15 L60 -3 L74 -13 L70 6 Z" fill="#F2C14E" {...ink} />}
    </svg>
  );
}

const MOUSE_FUR: Record<MouseId, [string, string]> = {
  normal: ['#B4ADA8', '#E8DFD8'],
  fast: ['#8FB6D8', '#DDEBF7'],
  armor: ['#A89C92', '#E4DAD0'],
  swarm: ['#D8BE9A', '#F5E9D6'],
  boss: ['#9B86B8', '#E2D8EE'],
};

export function MouseArt({ kind }: { kind: MouseId }) {
  const [fur, belly] = MOUSE_FUR[kind];
  return (
    <svg viewBox={kind === 'boss' ? '-2 -14 104 114' : '0 0 100 100'} aria-hidden="true">
      <path d="M78 76 C96 74 96 54 86 50" fill="none" stroke={STROKE} stroke-width="8" stroke-linecap="round" />
      <path d="M78 76 C96 74 96 54 86 50" fill="none" stroke="#F2A9B4" stroke-width="3.6" stroke-linecap="round" />
      <ellipse cx="50" cy="74" rx="32" ry="19" fill={fur} {...ink} />
      <ellipse cx="50" cy="78" rx="18" ry="11" fill={belly} />
      <circle cx="22" cy="26" r="16" fill={fur} {...ink} /><circle cx="78" cy="26" r="16" fill={fur} {...ink} />
      <circle cx="22" cy="26" r="8.5" fill="#F2A9B4" /><circle cx="78" cy="26" r="8.5" fill="#F2A9B4" />
      <path d="M50 16 C74 16 84 34 80 50 C76 64 62 68 50 68 C38 68 24 64 20 50 C16 34 26 16 50 16 Z" fill={fur} {...ink} />
      {kind === 'fast' && <path d="M19 34 Q50 24 81 34 L80 43 Q50 34 20 43 Z" fill="#E8614F" {...ink} stroke-width="2.4" />}
      {kind === 'armor' && (
        <g>
          <path d="M18 40 C14 12 34 2 50 2 C66 2 86 12 82 40 C64 30 36 30 18 40 Z" fill="#B98250" {...ink} />
          <path d="M50 3 V31 M34 8 Q40 20 32 32 M66 8 Q60 20 68 32" fill="none" stroke="#8A5A30" stroke-width="2.6" stroke-linecap="round" />
        </g>
      )}
      {kind === 'boss' && <path d="M32 18 L28 -8 L42 4 L50 -11 L58 4 L72 -8 L68 18 Q50 12 32 18 Z" fill="#F2C14E" {...ink} />}
      <ellipse cx="38" cy="46" rx="4.4" ry="5.4" fill={STROKE} /><ellipse cx="62" cy="46" rx="4.4" ry="5.4" fill={STROKE} />
      <circle cx="39.4" cy="44" r="1.6" fill="#fff" /><circle cx="63.4" cy="44" r="1.6" fill="#fff" />
      <ellipse cx="50" cy="55" rx="4.6" ry="3.6" fill="#F07F93" />
      <path d="M46 61 H54 V67 H46 Z M50 61 V67" fill="#fff" {...ink} stroke-width="1.8" />
      <path d="M30 56 L18 53 M30 60 L19 62 M70 56 L82 53 M70 60 L81 62" fill="none" {...ink} stroke-width="1.8" />
    </svg>
  );
}

/** 不能接的两种；零食本身用 pets/outfits 里的图标 */
export function HazardArt({ kind }: { kind: Extract<ItemKind, 'chili' | 'clock'> }) {
  if (kind === 'clock') return <FoeArt id="clock" />;
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <path d="M66 26 C84 40 80 74 26 88 C20 90 16 84 22 81 C44 68 40 42 48 28 C52 21 60 21 66 26 Z" fill="#E5402F" {...ink} />
      <path d="M46 26 C50 14 68 14 72 26 C64 34 54 34 46 26 Z" fill="#6FA34A" {...ink} />
      <path d="M60 17 C60 9 66 6 72 8" fill="none" {...ink} stroke="#5C8A3C" stroke-width="4" />
      <path d="M66 40 C67 52 58 64 46 71" fill="none" stroke="#FF9C8A" stroke-width="4" stroke-linecap="round" />
    </svg>
  );
}

/** 一盘小鱼干：剩得越少盘子越空 */
export function FishPlate() {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <ellipse cx="50" cy="70" rx="44" ry="18" fill="#fff" {...ink} />
      <ellipse cx="50" cy="68" rx="32" ry="11" fill="#DCEBF5" stroke={STROKE} stroke-width="1.8" />
      {[[30, 54, -12], [56, 56, 10], [44, 40, -4]].map(([x, y, r]) => (
        <g key={x} transform={`translate(${x} ${y}) rotate(${r})`}>
          <path d="M16 0 L30 -10 Q26 0 30 10 Z" fill="#F0B25C" {...ink} stroke-width="2.4" />
          <path d="M-22 1 Q-4 -15 18 0 Q-4 15 -22 1 Z" fill="#F0B25C" {...ink} stroke-width="2.4" />
          <circle cx="-12" cy="-1" r="2" fill={STROKE} />
        </g>
      ))}
    </svg>
  );
}

export function StarShape({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <path
        d="M24 4 L30 17 L44 18.6 L33.6 28 L36.6 42 L24 35 L11.4 42 L14.4 28 L4 18.6 L18 17 Z"
        fill={on ? '#FFC940' : '#EADFD3'} stroke={on ? '#B9770E' : '#CDBCAA'} stroke-width="2.6" stroke-linejoin="round"
      />
      {on && <path d="M15 20 L20 19" stroke="#FFF3C4" stroke-width="3" stroke-linecap="round" />}
    </svg>
  );
}
