import { useState } from 'preact/hooks';
import type { BreedId } from '../content/pets';
import type { Slot } from '../content/shop';
import { animalShape, type AnimalShape } from './animalShapes';
import { breedLook, type BreedLook } from './breeds';
import { OutfitLayer } from './outfits';
import { STROKE, VIEW_H, VIEW_W, getPose, type Anchor, type PoseId } from './poses';
import { Specials } from './specials';

let nextId = 0;

function place(a: Anchor, extra = ''): string {
  return `translate(${a.x} ${a.y}) rotate(${a.rot}) ${extra}`;
}

function Eyes({ look, eye, open }: { look: BreedLook; eye: AnimalShape['eye']; open: number }) {
  const ry = eye.ry * open;
  const awake = open > 0.5;
  return (
    <g class="mzp-blink">
      {[-1, 1].map(s => (
        <g key={s}>
          <ellipse cx={s * eye.x} cy={eye.y} rx={eye.rx} ry={ry} fill={look.eye} stroke={eye.kind === 'iris' ? STROKE : 'none'} stroke-width="2" />
          {eye.kind === 'iris' && awake && <ellipse cx={s * eye.x} cy={eye.y} rx={eye.rx * 0.5} ry={ry * 0.6} fill="#2B2526" />}
          {awake && <circle cx={s * eye.x + 2.6} cy={eye.y - ry * 0.34} r="2.9" fill="#fff" />}
          {awake && <circle cx={s * eye.x - 2.6} cy={eye.y + ry * 0.38} r="1.4" fill="#fff" opacity="0.8" />}
          {eye.kind === 'sleepy' && (
            <path d={`M${s * eye.x - eye.rx - 2} ${eye.y - 1} A${eye.rx + 2} ${eye.ry + 2} 0 0 1 ${s * eye.x + eye.rx + 2} ${eye.y - 1} Z`} fill={look.base} stroke={STROKE} stroke-width="2" stroke-linejoin="round" />
          )}
        </g>
      ))}
    </g>
  );
}

/** 狗和其他动物。动作模板和衣服挂点与猫共用，造型见 animalShapes */
export function AnimalPetView({ breed, pose, outfit, facing, title }: {
  breed: BreedId; pose: PoseId; outfit?: Partial<Record<Slot, string | null>>;
  facing: 1 | -1; title?: string;
}) {
  const look = breedLook(breed);
  const shape = animalShape(look);
  const p = getPose(pose);
  const [id] = useState(() => `animal-pet-${++nextId}`);
  return (
    <svg class={`mzp-pet${pose === 'special' ? ' mzp-hop' : ''}`} viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} role="img" aria-label={title ?? breed} data-breed={breed} data-pose={pose}>
      <defs>
        <clipPath id={`${id}-head`}><path d={shape.head} /></clipPath>
        <clipPath id={`${id}-body`}><path d={shape.body} /></clipPath>
      </defs>
      <g transform={facing < 0 ? `translate(${VIEW_W} 0) scale(-1 1)` : undefined}>
        {shape.tail && <g transform={place(p.tail)}><g class="mzp-wag">{shape.tail}</g></g>}
        <OutfitLayer itemId={outfit?.body} pose={p} where="behind" clipId={`${id}-body`} />
        <g transform={place(p.body, `scale(${p.body.sx} ${p.body.sy})`)}>
          <g class="mzp-breathe">
            {shape.behindBody}
            <path d={shape.body} fill={look.base} />
            <g clip-path={`url(#${id}-body)`}>{shape.bodyMarks ?? <ellipse cx="0" cy="9" rx="24" ry="28" fill={look.belly} />}</g>
            <OutfitLayer itemId={outfit?.body} pose={p} where="body" clipId={`${id}-body`} />
            <path d={shape.body} fill="none" stroke={STROKE} stroke-width="3" />
            {shape.frontBody}
          </g>
        </g>
        {p.paws.map((paw, i) => <ellipse key={i} cx={paw.x} cy={paw.y} rx={shape.paw.rx} ry={shape.paw.ry} fill={shape.paw.fill} stroke={STROKE} stroke-width="3" />)}
        <g transform={place(p.head)}>
          {shape.behindHead && <g class="mzp-ear">{shape.behindHead}</g>}
          <path d={shape.head} fill={look.base} />
          {shape.marks && <g clip-path={`url(#${id}-head)`}>{shape.marks}</g>}
          <path d={shape.head} fill="none" stroke={STROKE} stroke-width="3" stroke-linejoin="round" />
          {shape.frontHead}
          {shape.blush && [-1, 1].map(s => <ellipse key={s} cx={s * shape.blush!.x} cy={shape.blush!.y} rx="9" ry="5" fill="#FF8FA0" opacity="0.5" />)}
          {shape.face}
          <Eyes look={look} eye={shape.eye} open={p.eyes} />
          {pose === 'sleep' && <text x="62" y="-20" fill={STROKE} font-size="16" font-weight="700">Zzz</text>}
          <Specials look={look} pose={pose} />
        </g>
        <OutfitLayer itemId={outfit?.neck} pose={p} where="neck" clipId={`${id}-body`} />
        <OutfitLayer itemId={outfit?.head} pose={p} where="head" clipId={`${id}-body`} />
      </g>
    </svg>
  );
}
