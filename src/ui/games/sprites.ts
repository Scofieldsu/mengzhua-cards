import { h, render, type ComponentChild } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { BreedId } from '../../content';
import type { ItemKind } from '../../games/catch/logic';
import type { MouseId } from '../../games/defense/logic';
import { ItemGlyph } from '../../pets/outfits';
import { PetView, type PetViewProps } from '../../pets/PetView';
import type { PoseId } from '../../pets/poses';
import { FishPlate, HazardArt, MouseArt } from './art';

/** 一张贴图：把 SVG 组件画进画布，游戏里每帧直接贴，不用每帧画矢量 */
export interface SpriteSpec {
  key: string;
  node: () => ComponentChild;
  /** 只截这一块；不给就是整张 */
  viewBox?: string;
  /** 画布的像素大小 */
  w: number;
  h: number;
}

export type Sprite = HTMLCanvasElement;

const cache = new Map<string, Promise<Sprite>>();

async function draw(spec: SpriteSpec): Promise<Sprite> {
  const host = document.createElement('div');
  render(spec.node(), host);
  const svg = host.querySelector('svg')!.cloneNode(true) as SVGSVGElement;
  render(null, host);
  svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  svg.setAttribute('width', String(spec.w));
  svg.setAttribute('height', String(spec.h));
  if (spec.viewBox) svg.setAttribute('viewBox', spec.viewBox);
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = spec.w;
  canvas.height = spec.h;
  canvas.getContext('2d')!.drawImage(img, 0, 0, spec.w, spec.h);
  return canvas;
}

export function loadSprite(spec: SpriteSpec): Promise<Sprite> {
  let sprite = cache.get(spec.key);
  if (!sprite) {
    sprite = draw(spec);
    cache.set(spec.key, sprite);
    // 失败的不留着，下次进来再试
    sprite.catch(() => cache.delete(spec.key));
  }
  return sprite;
}

/** 等一组贴图都画好；没好之前是 null。specs 只在第一次渲染时读 */
export function useSprites<K extends string>(specs: Record<K, SpriteSpec>): Record<K, Sprite> | null {
  const [ready, setReady] = useState<Record<K, Sprite> | null>(null);
  useEffect(() => {
    let alive = true;
    const names = Object.keys(specs) as K[];
    Promise.all(names.map(name => loadSprite(specs[name]))).then(
      list => {
        if (alive) setReady(Object.fromEntries(names.map((name, i) => [name, list[i]!])) as Record<K, Sprite>);
      },
      err => console.error('小游戏贴图画不出来', err),
    );
    return () => {
      alive = false;
    };
  }, []);
  return ready;
}

/** 宠物的头，正方形 */
export function headSprite(breed: BreedId, size = 220): SpriteSpec {
  return { key: `head:${breed}:${size}`, node: () => h(PetView, { breed, pose: 'sit' }), viewBox: '12 0 176 176', w: size, h: size };
}

/** 整只宠物，200×230 */
export function petSprite(breed: BreedId, pose: PoseId, outfit?: PetViewProps['outfit'], w = 260): SpriteSpec {
  const wear = outfit ? [outfit.head, outfit.neck, outfit.body].join(',') : '';
  return { key: `pet:${breed}:${pose}:${wear}:${w}`, node: () => h(PetView, { breed, pose, outfit }), w, h: Math.round((w * 230) / 200) };
}

export function snackSprite(kind: ItemKind, size = 140): SpriteSpec {
  if (kind === 'chili' || kind === 'clock') return { key: `item:${kind}`, node: () => h(HazardArt, { kind }), w: size, h: size };
  return { key: `item:${kind}`, node: () => h(ItemGlyph, { itemId: kind === 'gold' ? 'fish' : kind }), w: size, h: size };
}

export function mouseSprite(kind: MouseId, size = 130): SpriteSpec {
  return { key: `mouse:${kind}`, node: () => h(MouseArt, { kind }), w: size, h: size };
}

export function plateSprite(size = 150): SpriteSpec {
  return { key: 'plate', node: () => h(FishPlate, {}), w: size, h: size };
}
