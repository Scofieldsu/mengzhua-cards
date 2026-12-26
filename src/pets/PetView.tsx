import { useState } from 'preact/hooks';
import type { BreedId } from '../content/pets';
import type { Slot } from '../content/shop';
import { breedLook, type BreedLook } from './breeds';
import { AnimalPetView } from './AnimalPetView';
import { cloud } from './animalShapes';
import { OutfitLayer } from './outfits';
import { Specials } from './specials';
import './pets.css';
import {
  BODY_PATH, EAR_L, EAR_R, HEAD_PATH, INNER_L, INNER_R, STROKE, TAIL_PATH, VIEW_H, VIEW_W,
  type Anchor, type PoseId, getPose,
} from './poses';

export interface PetViewProps {
  breed: BreedId;
  pose?: PoseId;
  /** 三个部位当前穿的衣服 id，没有就是 null */
  outfit?: Partial<Record<Slot, string | null>>;
  /** 1 朝右，-1 朝左 */
  facing?: 1 | -1;
  title?: string;
}

let seq = 0;

/** 左耳外廓、左耳里面；右耳左右翻过去 */
const EARS = {
  tall: ['M-58 -16 L-62 -80 Q-61 -89 -52 -84 L-10 -47 Z', 'M-50 -26 L-55 -72 L-24 -44 Z'],
  bat: ['M-65 8 L-88 -46 Q-90 -57 -78 -55 L-24 -47 Z', 'M-60 -4 L-78 -44 L-36 -40 Z'],
} as const;

function catEars(look: BreedLook) {
  if (look.ears !== 'tall' && look.ears !== 'bat') return { left: EAR_L, right: EAR_R, innerLeft: INNER_L, innerRight: INNER_R, mirror: undefined };
  const [outer, inner] = EARS[look.ears];
  return { left: outer, right: outer, innerLeft: inner, innerRight: inner, mirror: 'scale(-1 1)' };
}

function place(a: Anchor, extra = ''): string {
  return `translate(${a.x} ${a.y}) rotate(${a.rot}) ${extra}`;
}

function Pattern({ look, part }: { look: BreedLook; part: 'head' | 'body' }) {
  const c = look.patternColor;
  const c2 = look.patternColor2;
  if (look.pattern === 'stripes' && part === 'head') {
    return (
      <g stroke={c} stroke-width="5" stroke-linecap="round" fill="none">
        <line x1="0" y1="-48" x2="0" y2="-30" />
        <line x1="-14" y1="-44" x2="-12" y2="-30" />
        <line x1="14" y1="-44" x2="12" y2="-30" />
      </g>
    );
  }
  if (look.pattern === 'stripes' && part === 'body') {
    return (
      <g stroke={c} stroke-width="5" stroke-linecap="round">
        <line x1="-22" y1="-6" x2="-10" y2="-2" />
        <line x1="22" y1="-6" x2="10" y2="-2" />
      </g>
    );
  }
  if (look.pattern === 'patches' && part === 'head') {
    return (
      <g>
        <circle cx="-30" cy="-22" r="24" fill={c} />
        <circle cx="34" cy="-28" r="18" fill={c2} />
      </g>
    );
  }
  if (look.pattern === 'patches' && part === 'body') {
    return (
      <g>
        <ellipse cx="18" cy="4" rx="16" ry="14" fill={c} />
        <ellipse cx="-18" cy="14" rx="12" ry="10" fill={c2} />
      </g>
    );
  }
  if (look.pattern === 'tuxedo' && part === 'head') {
    return (
      <g>
        <rect x="-70" y="-56" width="140" height="40" fill={c} />
        <path d="M0 -42 C-10 -24 -14 -4 -16 8 L16 8 C14 -4 10 -24 0 -42 Z" fill={look.belly} />
      </g>
    );
  }
  if (look.pattern === 'tuxedo' && part === 'body') {
    return <ellipse cx="-14" cy="6" rx="16" ry="14" fill={c} />;
  }
  if (look.pattern === 'tabby' && part === 'head') {
    return (
      <g stroke={c} stroke-width="3.4" fill="none" stroke-linecap="round">
        <path d="M-10 -42 L0 -30 L10 -42" />
        <path d="M-20 -36 L-8 -26" />
        <path d="M20 -36 L8 -26" />
      </g>
    );
  }
  if (look.pattern === 'tabby' && part === 'body') {
    return (
      <g stroke={c} stroke-width="3" fill="none" stroke-linecap="round">
        <path d="M-14 -2 L0 8 L14 -2" />
        <path d="M-16 12 L0 20 L16 12" />
      </g>
    );
  }
  if (look.pattern === 'curls') {
    const d = part === 'head'
      ? 'M-34 -34 q5 -8 10 0 t10 0 M-12 -42 q5 -8 10 0 t10 0 M14 -34 q5 -8 10 0 t10 0'
      : 'M-26 -14 q5 -7 10 0 t10 0 M8 -14 q5 -7 10 0 t10 0 M-30 6 q4 -6 8 0 M22 6 q4 -6 8 0';
    return <path d={d} fill="none" stroke={c} stroke-width="3.4" stroke-linecap="round" />;
  }
  return null;
}

/** 一只 Q 版宠物：品种参数 + 动作模板 + 按挂点穿上的衣服 */
export function PetView({ breed, pose = 'sit', outfit, facing = 1, title }: PetViewProps) {
  const look = breedLook(breed);
  const [id] = useState(() => `pet${++seq}`);
  if (look.species) return <AnimalPetView breed={breed} pose={pose} outfit={outfit} facing={facing} title={title} />;
  const p = getPose(pose);
  const headWear = outfit?.head ?? null;
  const neckWear = outfit?.neck ?? null;
  const bodyWear = outfit?.body ?? null;
  const earFill = look.pattern === 'points' ? look.patternColor : look.base;
  const tailColor = look.pattern === 'points' || look.pattern === 'tuxedo' ? look.patternColor : look.base;
  const eyeH = 12 * p.eyes;
  const ears = catEars(look);
  return (
    <svg class={`mzp-pet${pose === 'special' ? ' mzp-hop' : ''}`} viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} role="img" aria-label={title ?? look.id} data-breed={breed} data-pose={pose}>
      <defs>
        <clipPath id={`${id}-head`}><path d={HEAD_PATH} /></clipPath>
        <clipPath id={`${id}-body`}><path d={BODY_PATH} /></clipPath>
      </defs>
      <g transform={facing < 0 ? `translate(${VIEW_W} 0) scale(-1 1)` : undefined}>
        <g transform={place(p.tail)}>
          <g class="mzp-wag">
            {look.fluff && <path d={TAIL_PATH} fill="none" stroke={look.base} stroke-width="26" stroke-linecap="round" />}
            <path d={TAIL_PATH} fill="none" stroke={STROKE} stroke-width="18" stroke-linecap="round" />
            <path d={TAIL_PATH} fill="none" stroke={tailColor} stroke-width="12" stroke-linecap="round" />
          </g>
        </g>
        <OutfitLayer itemId={bodyWear} pose={p} where="behind" clipId={`${id}-body`} />
        <g transform={place(p.body, `scale(${p.body.sx} ${p.body.sy})`)}>
          <g class="mzp-breathe">
            <path d={BODY_PATH} fill={look.base} />
            <g clip-path={`url(#${id}-body)`}>
              <ellipse cx="0" cy="8" rx="22" ry="18" fill={look.belly} />
              <Pattern look={look} part="body" />
            </g>
            <OutfitLayer itemId={bodyWear} pose={p} where="body" clipId={`${id}-body`} />
            <path d={BODY_PATH} fill="none" stroke={STROKE} stroke-width="3.2" />
          </g>
        </g>
        {p.paws.map((paw, i) => (
          <ellipse key={i} cx={paw.x} cy={paw.y} rx="15" ry="9" fill={look.belly} stroke={STROKE} stroke-width="3" />
        ))}
        <g transform={place(p.head)}>
          {look.ears === 'tuft' && <path d={cloud(46, 26, 10, 46)} fill={look.belly} stroke={STROKE} stroke-width="3" stroke-linejoin="round" />}
          <g class="mzp-ear">
            {look.ears === 'tuft' && <path d="M-52 -66 L-58 -86 L-46 -72 M52 -66 L58 -86 L46 -72" fill={look.patternColor} stroke={STROKE} stroke-width="2.4" stroke-linejoin="round" />}
            <path d={ears.left} fill={earFill} />
            <path d={ears.right} transform={ears.mirror} fill={earFill} />
            <path d={ears.innerLeft} fill={look.innerEar} />
            <path d={ears.innerRight} transform={ears.mirror} fill={look.innerEar} />
          </g>
          <path d={HEAD_PATH} fill={look.base} />
          <g clip-path={`url(#${id}-head)`}>
            <ellipse cx="0" cy="18" rx="24" ry="16" fill={look.belly} />
            {look.fluff && (
              <g>
                <circle cx="-36" cy="16" r="14" fill={look.base} />
                <circle cx="36" cy="16" r="14" fill={look.base} />
              </g>
            )}
            <Pattern look={look} part="head" />
          </g>
          <path d={HEAD_PATH} fill="none" stroke={STROKE} stroke-width="3.2" />
          <path d={ears.left} fill="none" stroke={STROKE} stroke-width="3.2" />
          <path d={ears.right} transform={ears.mirror} fill="none" stroke={STROKE} stroke-width="3.2" />
          <g class="mzp-blink">
            <ellipse cx="-26" cy="7" rx="10" ry={eyeH} fill={look.eye} stroke={STROKE} stroke-width="2" />
            <ellipse cx="26" cy="7" rx="10" ry={eyeH} fill={look.eye} stroke={STROKE} stroke-width="2" />
            <circle cx="-23" cy="3" r="3.2" fill="#fff" />
            <circle cx="29" cy="3" r="3.2" fill="#fff" />
          </g>
          <ellipse cx="-43" cy="26" rx="11" ry="6" fill="#FF8FA0" opacity="0.55" />
          <ellipse cx="43" cy="26" rx="11" ry="6" fill="#FF8FA0" opacity="0.55" />
          <path d="M-5 21 Q0 18 5 21 Q0 27 -5 21 Z" fill="#F07F93" />
          <path d="M-9 28 Q-4.5 33 0 28 Q4.5 33 9 28" fill="none" stroke={STROKE} stroke-width="2.4" stroke-linecap="round" />
          {pose === 'sleep' && (
            <text x="62" y="-20" fill={STROKE} font-size="16" font-weight="700">Zzz</text>
          )}
          <Specials look={look} pose={pose} />
        </g>
        <OutfitLayer itemId={neckWear} pose={p} where="neck" clipId={`${id}-body`} />
        <OutfitLayer itemId={headWear} pose={p} where="head" clipId={`${id}-body`} />
      </g>
    </svg>
  );
}
