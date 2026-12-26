import { getItem } from '../content/shop';
import { STROKE, type Pose } from './poses';

export type WearLayer = 'behind' | 'body' | 'neck' | 'head';

/** 披风挂在脖子上，但画在身体后面；其余身体衣服贴着身体轮廓裁剪 */
export function wearLayer(itemId: string): WearLayer {
  if (itemId === 'cape') return 'behind';
  const item = getItem(itemId);
  if (!item || item.kind !== 'wear' || !item.slot) throw new Error(`不是衣服：${itemId}`);
  if (item.slot === 'body') return 'body';
  if (item.slot === 'neck') return 'neck';
  return 'head';
}

/** 每个动作都能画出这件衣服：标记里带上挂点，动作一变位置就变 */
export function wearMark(itemId: string, pose: Pose): string {
  const layer = wearLayer(itemId);
  const anchor = layer === 'head' ? pose.head : layer === 'behind' || layer === 'neck' ? pose.neck : pose.body;
  return `${itemId}:${layer}@${anchor.x},${anchor.y},${anchor.rot}`;
}

const FILL: Record<string, string> = {
  bow: '#E2525C', beret: '#C94A5A', 'strawberry-hat': '#E2525C', 'duck-hat': '#F2C14E', 'wizard-hat': '#5B4B8A',
  'bell-collar': '#C98A3A', scarf: '#E2525C', bowtie: '#E04A4A', pearls: '#F7F1E8',
  sweater: '#D4534A', raincoat: '#6AA6D8', overalls: '#4E7A45', cape: '#D23A3A',
  crown: '#E2B23A', halo: '#F2D56B', 'astro-helmet': '#D5DDE6', 'top-hat': '#2A2728',
  'chef-hat': '#FFFEFB', 'bamboo-hat': '#C6A15B', tie: '#2A3A6A',
  'maine-crown': '#A88246', 'explorer-hat': '#74956B', 'moon-hat': '#D9D1A1',
  'shiba-scarf': '#5D8B69', 'corgi-cap': '#6790B4', 'sun-hat': '#E2BA57', 'snow-hat': '#A4C9DB',
  'cloud-hat': '#F5F3E9', 'biscuit-hat': '#C99562', 'disc-hat': '#5D9FCE',
  'bamboo-crown': '#7DAA62', 'ice-crown': '#95C8DA', 'carrot-hat': '#EE9A4D', 'seed-hat': '#F2C14E',
  'kungfu-band': '#D8453E', 'captain-hat': '#2E4A6B', 'swan-crown': '#FFFFFF', 'yuzu-hat': '#F6B93B', 'mayor-hat': '#5C4636', 'post-cap': '#4F6DB3',
  yarn: '#E8798A', wand: '#C98A3A', box: '#E0B070', laser: '#E23B3B', tower: '#C98A3A',
  fish: '#E0A060', stick: '#F2A3B5', 'freeze-dried': '#D8C3A5', can: '#E07A3A',
};

function swatch(itemId: string): string {
  return FILL[itemId] ?? '#E7C49C';
}

/** 画在挂点局部坐标里的小图形。身体衣服另走裁剪 */
function glyph(itemId: string) {
  const fill = swatch(itemId);
  switch (itemId) {
    case 'bow':
      return <path d="M0 -4 L-18 -16 L-16 10 Z M0 -4 L18 -16 L16 10 Z M-4 -6 H4 V6 H-4 Z" fill={fill} stroke={STROKE} stroke-width="2" />;
    case 'beret':
      return <g><ellipse cx="0" cy="0" rx="28" ry="10" fill={fill} stroke={STROKE} stroke-width="2" /><circle cx="2" cy="-8" r="4" fill={fill} stroke={STROKE} stroke-width="2" /></g>;
    case 'strawberry-hat':
      return <g><path d="M-16 4 Q0 -22 16 4 Z" fill={fill} stroke={STROKE} stroke-width="2" /><path d="M-6 -8 Q0 -16 6 -8" fill="#7DAA62" /></g>;
    case 'duck-hat':
      return <g><ellipse cx="0" cy="0" rx="18" ry="12" fill={fill} stroke={STROKE} stroke-width="2" /><path d="M8 0 L20 4 L8 8 Z" fill="#E07A3A" /></g>;
    case 'top-hat':
      return <g stroke={STROKE} stroke-width="2"><ellipse cx="0" cy="6" rx="29" ry="7" fill={fill} /><path d="M-17 4 L-19 -27 Q0 -33 19 -27 L17 4 Q0 10 -17 4 Z" fill={fill} /><path d="M-17.6 -4 Q0 2 17.6 -4 L17 4 Q0 10 -17 4 Z" fill="#8A5BC7" /></g>;
    case 'wizard-hat':
      return <path d="M-22 8 H22 L14 -2 H-14 Z M-10 -2 L0 -28 L10 -2 Z" fill={fill} stroke={STROKE} stroke-width="2" />;
    case 'bell-collar':
      return <g stroke={STROKE} stroke-width="2"><path d="M-27 -4 Q0 12 27 -4 L26 4 Q0 20 -26 4 Z" fill="#D8453E" stroke-linejoin="round" /><circle cx="0" cy="15" r="8" fill="#F2C14E" /><path d="M-7 14 H7 M0 17 V22" stroke-width="1.8" /></g>;
    case 'scarf':
    case 'shiba-scarf':
      return <g><path d="M-26 -4 Q0 14 26 -4 L24 6 Q0 22 -24 6 Z" fill={fill} stroke={STROKE} stroke-width="2" /><path d="M10 6 L16 28 L6 26 Z" fill={fill} stroke={STROKE} stroke-width="2" /></g>;
    case 'tie':
      return <g stroke={STROKE} stroke-width="2" stroke-linejoin="round"><path d="M-20 -4 L-2 4 L-14 12 Z M20 -4 L2 4 L14 12 Z" fill="#FFFFFF" /><path d="M-5 10 L5 10 L9 32 L0 41 L-9 32 Z" fill={fill} /><path d="M-6 2 H6 L4 11 H-4 Z" fill={fill} /><path d="M-6 22 L6 17 M-7 30 L7 24" stroke="#8FA3DE" /></g>;
    case 'bowtie':
      return <path d="M0 0 L-16 -8 L-14 10 Z M0 0 L16 -8 L14 10 Z M-4 -4 H4 V6 H-4 Z" fill={fill} stroke={STROKE} stroke-width="2" />;
    case 'pearls':
      return <g fill={fill} stroke={STROKE} stroke-width="1.4">{[-18, -9, 0, 9, 18].map(x => <circle cx={x} cy={x === 0 ? 4 : 0} r="4" />)}</g>;
    case 'crown':
      return <path d="M-16 8 L-16 -2 L-8 6 L0 -10 L8 6 L16 -2 L16 8 Z" fill={fill} stroke={STROKE} stroke-width="2" />;
    case 'maine-crown':
      // 树枝编的王冠，插着三片叶子
      return <g stroke={STROKE} stroke-width="2"><path d="M-22 8 Q0 14 22 8 L20 0 Q0 6 -20 0 Z" fill={fill} /><path d="M-14 1 C-24 -10 -16 -20 -12 -22 C-6 -14 -8 -4 -14 1 Z M14 1 C24 -10 16 -20 12 -22 C6 -14 8 -4 14 1 Z" fill="#6F9B5C" /><path d="M0 3 C-9 -10 -4 -24 0 -28 C4 -24 9 -10 0 3 Z" fill="#8DB86F" /></g>;
    case 'bamboo-crown':
      return <g stroke={STROKE} stroke-width="2"><path d="M-22 8 Q0 14 22 8 L21 2 Q0 8 -21 2 Z" fill="#A9C97E" /><path d="M-6 3 C-22 -4 -28 -14 -28 -20 C-16 -18 -8 -8 -6 3 Z M6 3 C22 -4 28 -14 28 -20 C16 -18 8 -8 6 3 Z M0 4 C-6 -8 -4 -22 0 -28 C4 -22 6 -8 0 4 Z" fill={fill} /></g>;
    case 'ice-crown':
      return <g stroke={STROKE} stroke-width="2" stroke-linejoin="round"><path d="M-22 8 L-24 -8 L-16 -2 L-12 -18 L-5 -4 L0 -28 L5 -4 L12 -18 L16 -2 L24 -8 L22 8 Q0 14 -22 8 Z" fill={fill} /><path d="M0 -20 V2 M-12 -10 V4 M12 -10 V4" stroke="#FFFFFF" stroke-width="2" /></g>;
    case 'explorer-hat':
      return <g stroke={STROKE} stroke-width="2"><ellipse cx="0" cy="5" rx="34" ry="8" fill={fill} /><path d="M-19 4 C-20 -20 -8 -20 0 -15 C8 -20 20 -20 19 4 Q0 9 -19 4 Z" fill={fill} /><path d="M-19 -1 Q0 4 19 -1 L19 4 Q0 9 -19 4 Z" fill="#6B4A3A" /></g>;
    case 'corgi-cap':
      return <g stroke={STROKE} stroke-width="2"><path d="M12 2 C28 0 38 4 40 9 C30 12 18 10 10 8 Z" fill="#E2525C" /><path d="M-24 8 C-26 -20 22 -24 24 6 Q0 14 -24 8 Z" fill={fill} /><path d="M0 -15 V9" stroke-width="1.6" /><circle cx="0" cy="-16" r="3.2" fill="#E2525C" /></g>;
    case 'sun-hat':
      return <g stroke={STROKE} stroke-width="2"><ellipse cx="0" cy="6" rx="38" ry="9" fill={fill} /><path d="M-20 4 Q-18 -20 0 -20 Q18 -20 20 4 Q0 10 -20 4 Z" fill={fill} /><path d="M-20 -1 Q0 5 20 -1 L20 4 Q0 10 -20 4 Z" fill="#E2525C" /><g fill="#FFFFFF" stroke-width="1.2"><circle cx="14" cy="-6" r="4" /><circle cx="22" cy="-4" r="4" /><circle cx="17" cy="2" r="4" /></g><circle cx="18" cy="-3" r="2.6" fill="#F2C14E" stroke="none" /></g>;
    case 'snow-hat':
      return <g stroke={STROKE} stroke-width="2"><path d="M-25 4 C-24 -26 24 -26 25 4 Z" fill={fill} /><path d="M-10 -8 L10 -8 M-5 -15 L5 -1 M5 -15 L-5 -1" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" /><rect x="-28" y="0" width="56" height="11" rx="5.5" fill="#FFFFFF" /><circle cx="0" cy="-25" r="7" fill="#FFFFFF" /></g>;
    case 'cloud-hat':
      return <path d="M-24 9 C-36 9 -36 -6 -24 -6 C-24 -18 -10 -20 -5 -13 C0 -26 18 -22 17 -9 C30 -14 36 9 24 9 Z" fill={fill} stroke={STROKE} stroke-width="2" stroke-linejoin="round" />;
    case 'biscuit-hat':
      return <g stroke={STROKE} stroke-width="2"><path d="M-26 6 L-23 1 L-27 -4 L-20 -7 L-20 -14 L-12 -14 L-8 -20 L-1 -17 L6 -21 L11 -15 L19 -15 L19 -8 L26 -5 L23 1 L26 6 Q0 13 -26 6 Z" fill={fill} stroke-linejoin="round" /><g fill="#7A4F30" stroke="none"><circle cx="-11" cy="-5" r="2.6" /><circle cx="2" cy="-9" r="2.6" /><circle cx="12" cy="-3" r="2.6" /><circle cx="-1" cy="2" r="2.6" /></g></g>;
    case 'seed-hat':
      // 一朵小向日葵
      return <g stroke={STROKE} stroke-width="1.8"><g fill={fill}>{[0, 45, 90, 135, 180, 225, 270, 315].map(r => <ellipse key={r} cx="0" cy="-14" rx="6" ry="9" transform={`translate(0 -6) rotate(${r})`} />)}</g><circle cx="0" cy="-6" r="9" fill="#6B4A3A" /><path d="M-5 -9 L5 1 M-5 -1 L5 -11" stroke="#8F6B55" stroke-width="1.4" /></g>;
    case 'moon-hat':
      return <g stroke={STROKE} stroke-width="2"><path d="M-24 8 C-22 -8 -14 -26 12 -28 C18 -28 20 -22 16 -20 C10 -18 22 -4 24 8 Q0 14 -24 8 Z" fill="#5B5F94" /><path d="M4 -14 A8 8 0 1 0 8 0 A6.6 6.6 0 1 1 4 -14 Z" fill={fill} stroke-width="1.4" /><circle cx="17" cy="-25" r="4.4" fill={fill} /></g>;
    case 'disc-hat':
      return <g stroke={STROKE} stroke-width="2"><ellipse cx="0" cy="2" rx="32" ry="9" fill={fill} /><ellipse cx="0" cy="-2" rx="25" ry="7" fill="#8CC3E8" /><ellipse cx="0" cy="-3" rx="13" ry="3.4" fill="none" stroke="#FFFFFF" stroke-width="2" /></g>;
    case 'carrot-hat':
      return <g stroke={STROKE} stroke-width="2"><path d="M-2 -30 C-14 -40 -20 -34 -16 -26 M2 -30 C14 -40 20 -34 16 -26 M0 -28 C-6 -44 6 -44 0 -28" fill="#7DAA62" stroke-linejoin="round" /><path d="M-22 8 C-20 -14 -12 -28 0 -28 C12 -28 20 -14 22 8 Q0 14 -22 8 Z" fill={fill} /><path d="M-13 -8 H-3 M4 -14 H12 M-10 1 H2" stroke="#C9742E" stroke-linecap="round" /></g>;
    case 'kungfu-band':
      return <g stroke={STROKE} stroke-width="2" stroke-linejoin="round"><path d="M44 16 L62 10 L60 20 L68 28 L48 26 Z" fill={fill} /><path d="M-54 18 Q0 -8 54 18 L52 28 Q0 4 -52 28 Z" fill={fill} /><circle cx="0" cy="9" r="7" fill="#F2C14E" /><path d="M0 2.5 A3.2 3.2 0 0 1 0 9 A3.2 3.2 0 0 0 0 15.5" fill="none" stroke-width="1.6" /></g>;
    case 'captain-hat':
      return <g stroke={STROKE} stroke-width="2" stroke-linejoin="round"><path d="M-36 8 C-30 -14 -14 -26 0 -26 C14 -26 30 -14 36 8 C20 0 -20 0 -36 8 Z" fill={fill} /><path d="M-36 8 C-20 0 20 0 36 8" fill="none" stroke="#F2C14E" stroke-width="3" /><path d="M0 -20 V-6 M-6 -15 H6 M-8 -10 Q0 -2 8 -10" fill="none" stroke="#F2C14E" stroke-width="2.4" stroke-linecap="round" /></g>;
    case 'swan-crown':
      return <g stroke={STROKE} stroke-width="2" stroke-linejoin="round"><path d="M-4 2 C-26 0 -34 -14 -32 -22 C-20 -22 -8 -10 -4 2 Z M4 2 C26 0 34 -14 32 -22 C20 -22 8 -10 4 2 Z M0 2 C-10 -12 -6 -28 0 -32 C6 -28 10 -12 0 2 Z" fill={fill} /><path d="M-20 6 Q0 12 20 6" fill="none" stroke="#F2C14E" stroke-width="4" stroke-linecap="round" /><circle cx="0" cy="3" r="4.4" fill="#8CCBEC" /></g>;
    case 'yuzu-hat':
      return <g stroke={STROKE} stroke-width="2"><ellipse cx="0" cy="-6" rx="19" ry="16" fill={fill} /><path d="M1 -21 C8 -34 22 -30 24 -26 C18 -18 8 -18 1 -21 Z" fill="#6F9B5C" /><path d="M0 -21 V-26" stroke-linecap="round" /><path d="M-11 -10 Q-8 -15 -3 -16" fill="none" stroke="#FFF3C4" stroke-width="3" stroke-linecap="round" /></g>;
    case 'mayor-hat':
      return <g stroke={STROKE} stroke-width="2"><ellipse cx="0" cy="6" rx="30" ry="7" fill={fill} /><path d="M-18 4 L-20 -26 Q0 -32 20 -26 L18 4 Q0 10 -18 4 Z" fill={fill} /><path d="M-18.6 -4 Q0 2 18.6 -4 L18 4 Q0 10 -18 4 Z" fill="#B5483E" /><path d="M9 -8 C2 -16 8 -26 14 -28 C18 -20 16 -12 9 -8 Z" fill="#8DB86F" /></g>;
    case 'post-cap':
      return <g stroke={STROKE} stroke-width="2" stroke-linejoin="round"><path d="M-30 -6 C-30 -24 30 -24 30 -6 L22 2 H-22 Z" fill={fill} /><path d="M-23 0 H23 V7 H-23 Z" fill="#3A4F86" /><path d="M-20 7 Q0 18 20 7 Z" fill="#2B2F3A" /><rect x="-8" y="-15" width="16" height="11" rx="1.6" fill="#FFFFFF" /><path d="M-8 -14 L0 -8 L8 -14" fill="none" stroke-width="1.6" /></g>;
    case 'halo':
      return <ellipse cx="0" cy="-6" rx="22" ry="7" fill="none" stroke={fill} stroke-width="4" />;
    case 'astro-helmet':
      return <ellipse cx="0" cy="6" rx="34" ry="30" fill={fill} opacity="0.45" stroke={STROKE} stroke-width="2" />;
    case 'chef-hat':
      return <g fill={fill} stroke={STROKE} stroke-width="2" stroke-linejoin="round"><path d="M-18 -2 C-34 -4 -30 -26 -15 -23 C-10 -33 10 -33 15 -23 C30 -26 34 -4 18 -2 Z" /><path d="M-18 -4 H18 V9 Q0 13 -18 9 Z" /><path d="M-8 -5 V-14 M0 -5 V-16 M8 -5 V-14" stroke-width="1.4" /></g>;
    case 'bamboo-hat':
      return <path d="M-28 6 Q0 -16 28 6 Q0 12 -28 6 Z" fill={fill} stroke={STROKE} stroke-width="2" />;
    case 'cape':
      return <path d="M-26 0 Q0 16 26 0 L18 64 L-18 64 Z" fill={fill} stroke={STROKE} stroke-width="2" />;
    case 'yarn':
      return <g stroke={STROKE} stroke-width="2"><path d="M12 9 Q24 18 30 11" fill="none" stroke={fill} stroke-width="3" stroke-linecap="round" /><circle r="16" fill={fill} /><path d="M-14 -6 Q0 -12 12 -10 M-16 2 Q0 -5 16 1 M-12 10 Q0 3 14 8 M-6 -14 Q4 0 -4 15" fill="none" stroke="#FFC2CB" stroke-width="1.8" /></g>;
    case 'wand':
      return <g><line x1="-16" y1="12" x2="12" y2="-14" stroke={fill} stroke-width="4" stroke-linecap="round" /><circle cx="14" cy="-16" r="5" fill="#F2C14E" stroke={STROKE} stroke-width="1.5" /></g>;
    case 'box':
      return <g stroke={STROKE} stroke-width="2" stroke-linejoin="round"><path d="M-22 -4 L0 -12 L22 -4 L0 5 Z" fill="#9C7443" /><path d="M-22 -4 L0 5 V26 L-22 16 Z" fill={fill} /><path d="M22 -4 L0 5 V26 L22 16 Z" fill="#CD9C5E" /><path d="M-22 -4 L-31 3 L-9 13 L0 5 Z M22 -4 L31 3 L9 13 L0 5 Z" fill="#EBC48C" /></g>;
    case 'laser':
      return <g transform="rotate(-24)" stroke={STROKE} stroke-width="2"><path d="M17 0 L34 -7 V7 Z" fill="#FF9C9C" fill-opacity="0.6" stroke="none" /><rect x="-24" y="-6" width="36" height="12" rx="4" fill="#5B6472" /><rect x="10" y="-5" width="7" height="10" rx="2" fill="#C9D0D8" /><circle cx="-6" cy="0" r="3" fill="#E23B3B" stroke-width="1.4" /></g>;
    case 'tower':
      return <g stroke={STROKE} stroke-width="2" stroke-linejoin="round"><rect x="-24" y="17" width="48" height="7" rx="3" fill="#B98A62" /><rect x="-15" y="-12" width="8" height="29" fill="#EBD3AE" /><rect x="8" y="2" width="8" height="15" fill="#EBD3AE" /><path d="M-15 -7 H-7 M-15 -1 H-7 M-15 5 H-7 M-15 11 H-7 M8 7 H16 M8 12 H16" stroke-width="1.3" /><rect x="-2" y="-4" width="28" height="7" rx="3" fill={fill} /><rect x="-28" y="-19" width="32" height="8" rx="4" fill={fill} /><path d="M20 3 V9" stroke-width="1.6" /><circle cx="20" cy="12" r="3.6" fill="#E25B6A" /></g>;
    case 'sweater':
      return <g stroke={STROKE} stroke-width="2" stroke-linejoin="round"><path d="M-12 -18 Q0 -10 12 -18 L28 -6 L21 7 L15 3 V20 H-15 V3 L-21 7 L-28 -6 Z" fill={fill} /><path d="M-14 4 H14 M-14 11 H14" stroke="#F7E7C8" stroke-width="3.4" /></g>;
    case 'raincoat':
      return <g stroke={STROKE} stroke-width="2" stroke-linejoin="round"><path d="M-11 -12 C-12 -26 12 -26 11 -12 L28 -2 L22 10 L16 6 L19 22 H-19 L-16 6 L-22 10 L-28 -2 Z" fill={fill} /><path d="M-7 -12 Q0 -20 7 -12 Q0 -6 -7 -12 Z" fill="#CFE6F8" /><path d="M0 -8 V22" /><g fill="#F2C14E" stroke-width="1.4"><circle cx="5" cy="1" r="2.6" /><circle cx="5" cy="11" r="2.6" /></g></g>;
    case 'overalls':
      return <g stroke={STROKE} stroke-width="2" stroke-linejoin="round"><path d="M-13 -20 L-8 -8 M13 -20 L8 -8" stroke={fill} stroke-width="5" stroke-linecap="round" /><path d="M-10 -9 H10 V2 H17 L15 23 H3 L0 13 L-3 23 H-15 L-17 2 H-10 Z" fill={fill} /><rect x="-5" y="-4" width="10" height="7" rx="1.6" fill="#6E9B63" stroke-width="1.6" /><g fill="#F2D48A" stroke-width="1.2"><circle cx="-8" cy="-7" r="2.4" /><circle cx="8" cy="-7" r="2.4" /></g></g>;
    case 'fish':
      return <g stroke={STROKE} stroke-width="2" stroke-linejoin="round"><path d="M12 0 L26 -11 Q22 0 26 11 Z" fill={fill} /><path d="M-24 1 Q-6 -17 14 0 Q-6 17 -24 1 Z" fill={fill} /><circle cx="-14" cy="-1" r="1.8" fill={STROKE} stroke="none" /><path d="M-6 -7 Q-2 0 -6 7 M1 -5 Q4 0 1 5" fill="none" stroke-width="1.6" /></g>;
    case 'stick':
      return <g transform="rotate(-24)" stroke={STROKE} stroke-width="2" stroke-linejoin="round"><path d="M-22 -8 H16 L24 -4 V4 L16 8 H-22 Z" fill={fill} /><path d="M-22 -8 L-26 -11 V11 L-22 8 Z" fill="#FFFFFF" /><path d="M-8 0 Q-2 -6 4 0 Q-2 6 -8 0 Z M4 0 L9 -4 V4 Z" fill="#FFFFFF" stroke-width="1.4" /></g>;
    case 'freeze-dried':
      return <g fill={fill} stroke={STROKE} stroke-width="2" stroke-linejoin="round"><path d="M-22 2 L-10 -4 L2 1 L1 14 L-11 19 L-22 14 Z" /><path d="M0 4 L11 -2 L22 4 L21 15 L11 20 L1 15 Z" /><path d="M-10 -10 L1 -17 L12 -11 L11 0 L1 5 L-9 0 Z" /><g fill="#B99F7C" stroke="none"><circle cx="-14" cy="7" r="1.6" /><circle cx="-6" cy="11" r="1.6" /><circle cx="2" cy="-8" r="1.6" /><circle cx="10" cy="9" r="1.6" /><circle cx="15" cy="13" r="1.6" /></g></g>;
    case 'can':
      return <g stroke={STROKE} stroke-width="2"><path d="M-21 -7 V12 C-21 20 21 20 21 12 V-7 Z" fill={fill} /><path d="M-21 -2 C-21 6 21 6 21 -2 V8 C21 16 -21 16 -21 8 Z" fill="#FFF3DC" stroke-width="1.6" /><ellipse cx="0" cy="-7" rx="21" ry="7" fill="#E4E8EC" /><ellipse cx="0" cy="-7" rx="14" ry="4" fill="none" stroke-width="1.4" /><ellipse cx="4" cy="-10" rx="6" ry="3" fill="none" stroke-width="2" /><path d="M-7 9 Q0 3 6 9 Q0 15 -7 9 Z M6 9 L11 5 V13 Z" fill={fill} stroke-width="1.2" /></g>;
    default:
      return <rect x="-8" y="-10" width="16" height="18" rx="2" fill={fill} stroke={STROKE} stroke-width="1.6" />;
  }
}

const BODY_COLOR: Record<string, string> = { sweater: '#D4534A', raincoat: '#6AA6D8', overalls: '#4E7A45' };

export function OutfitLayer({ itemId, pose, where, clipId }: { itemId: string | null | undefined; pose: Pose; where: WearLayer; clipId: string }) {
  if (!itemId || wearLayer(itemId) !== where) return null;
  if (where === 'body') {
    const fill = BODY_COLOR[itemId] ?? '#D4534A';
    return (
      <g clip-path={`url(#${clipId})`} data-wear={itemId}>
        {/* 比任何身体都大，由身体轮廓来裁：每个品种胖瘦不一样 */}
        <rect x="-90" y="-60" width="180" height="120" fill={fill} opacity="0.92" />
        {itemId === 'sweater' && <path d="M-20 8 H20 M-20 16 H20" stroke="#F7E7C8" stroke-width="3" />}
        {itemId === 'overalls' && <path d="M-8 -20 V8 M8 -20 V8" stroke="#F2D48A" stroke-width="3" />}
      </g>
    );
  }
  const anchor = where === 'head' ? pose.head : pose.neck;
  const lift = where === 'head' ? 'translate(0 -52)' : '';
  return (
    <g data-wear={itemId} transform={`translate(${anchor.x} ${anchor.y}) rotate(${anchor.rot}) ${lift}`}>
      {glyph(itemId)}
    </g>
  );
}

/** 商店和换装格子上的小图标，画在展示台上 */
export function ItemIcon({ itemId }: { itemId: string }) {
  return (
    <svg class="mzp-icon" viewBox="0 0 64 64" data-item={itemId} aria-hidden="true">
      <ellipse cx="32" cy="54" rx="18" ry="5" fill="#E7C49C" />
      <g transform={itemId === 'cape' ? 'translate(32 10) scale(0.62)' : 'translate(32 32) scale(0.8)'}>{glyph(itemId)}</g>
    </svg>
  );
}

/** 不带展示台的图标：小游戏里掉下来的零食用 */
export function ItemGlyph({ itemId }: { itemId: string }) {
  return (
    <svg viewBox="-32 -32 64 64" data-item={itemId} aria-hidden="true">
      {glyph(itemId)}
    </svg>
  );
}

export function iconMark(itemId: string): string {
  return `${itemId}:${swatch(itemId)}`;
}
