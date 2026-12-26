import type { BreedLook } from './breeds';
import { STROKE, type PoseId } from './poses';

/** 10 级专属动作时飘在头边的小东西，画在头的局部坐标里 */
export function Specials({ look, pose }: { look: BreedLook; pose: PoseId }) {
  if (pose !== 'special') return null;
  const fill = look.pattern === 'solid' && !look.species ? look.eye : look.patternColor;
  if (look.special === 'stars') {
    return (
      <g fill={fill}>
        <circle cx="64" cy="28" r="4" />
        <circle cx="78" cy="48" r="2.5" />
        <circle cx="58" cy="52" r="2" />
      </g>
    );
  }
  if (look.special === 'feathers') {
    return (
      <g fill={fill}>
        <ellipse cx="66" cy="36" rx="3" ry="8" transform="rotate(-20 66 36)" />
        <ellipse cx="78" cy="52" rx="2.4" ry="7" transform="rotate(16 78 52)" />
      </g>
    );
  }
  if (look.special === 'bubbles') {
    return (
      <g fill="#D8F0FA" fill-opacity="0.7" stroke="#7FB6CE" stroke-width="2">
        <circle cx="68" cy="30" r="8" />
        <circle cx="82" cy="50" r="5" />
        <circle cx="62" cy="54" r="3.5" />
      </g>
    );
  }
  if (look.special === 'petals') {
    return (
      <g fill="#F7B7C6">
        <ellipse cx="68" cy="30" rx="4" ry="7" transform="rotate(-30 68 30)" />
        <ellipse cx="80" cy="48" rx="3.4" ry="6" transform="rotate(24 80 48)" />
        <ellipse cx="60" cy="54" rx="3" ry="5" transform="rotate(60 60 54)" />
      </g>
    );
  }
  if (look.special === 'snow') {
    return (
      <g stroke="#8FB8D8" stroke-width="2.4" stroke-linecap="round">
        <path d="M68 22 V38 M61 26 L75 34 M75 26 L61 34" />
        <path d="M82 46 V56 M77.6 48.5 L86.4 53.5 M86.4 48.5 L77.6 53.5" />
      </g>
    );
  }
  if (look.special === 'planets') return <circle cx="70" cy="40" r="7" fill={look.eye} />;
  if (look.special === 'cards') return <rect x="60" y="30" width="12" height="16" rx="2" fill="#F7F1E8" stroke={STROKE} stroke-width="1.5" />;
  if (look.special === 'cakes') return <rect x="58" y="34" width="16" height="12" rx="3" fill="#F3A3B5" stroke={STROKE} stroke-width="1.5" />;
  if (look.special === 'leaves') return <ellipse cx="70" cy="40" rx="5" ry="9" fill="#7DAA62" transform="rotate(-24 70 40)" />;
  return <rect x="58" y="32" width="16" height="12" rx="2" fill="#F4E2C4" stroke={STROKE} stroke-width="1.5" />;
}
