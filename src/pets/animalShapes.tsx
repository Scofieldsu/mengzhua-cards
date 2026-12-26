import type { ComponentChildren } from 'preact';
import type { BreedId } from '../content/pets';
import type { BreedLook } from './breeds';
import { BODY_PATH, STROKE } from './poses';

/**
 * 狗和其他动物的造型。每个品种自己的头型、耳朵、尾巴、花纹，缩到房间里那么小也要一眼认得出是谁。
 * 坐标都是局部的：头中心 (0, 0)，头顶在 -52 左右（帽子挂在那里）；身体中心 (0, 0)；尾巴从根部 (0, 0) 画出去。
 */
export type AnimalBreed = Exclude<BreedId, 'orange' | 'ragdoll' | 'british' | 'siamese' | 'calico' | 'lihua' | 'tuxedo' | 'maine' | 'abyssinian' | 'devon'>;

export interface AnimalShape {
  head: string;
  body: string;
  /** 画在头后面：竖耳、刺 */
  behindHead?: ComponentChildren;
  /** 裁在头轮廓里的花纹 */
  marks?: ComponentChildren;
  /** 画在头轮廓上面：垂耳、头顶的毛 */
  frontHead?: ComponentChildren;
  /** 口鼻 */
  face: ComponentChildren;
  /** 画在身体后面：背上的刺 */
  behindBody?: ComponentChildren;
  /** 裁在身体轮廓里的花纹；不写就是一块浅色肚皮 */
  bodyMarks?: ComponentChildren;
  /** 画在身体轮廓上面：翅膀、鳍 */
  frontBody?: ComponentChildren;
  tail?: ComponentChildren;
  /** 左眼的位置，右眼对称 */
  eye: { x: number; y: number; rx: number; ry: number; kind: 'dark' | 'iris' | 'sleepy' };
  /** 腮红的位置；null 不画 */
  blush: { x: number; y: number } | null;
  paw: { rx: number; ry: number; fill: string };
}

const LINE = { stroke: STROKE, 'stroke-width': 3, 'stroke-linejoin': 'round' } as const;
const NOSE = '#3A302C';

const r1 = (n: number) => Math.round(n * 10) / 10;

export function oval(rx: number, ry: number, cy = 0): string {
  return `M${-rx} ${cy} A${rx} ${ry} 0 1 1 ${rx} ${cy} A${rx} ${ry} 0 1 1 ${-rx} ${cy} Z`;
}

/** 云朵边：沿椭圆一圈小圆弧，萨摩耶和比熊的蓬毛 */
export function cloud(rx: number, ry: number, bumps: number, cy = 0): string {
  const at = (i: number): [number, number] => {
    const t = (i / bumps) * Math.PI * 2 - Math.PI / 2;
    return [Math.cos(t) * rx, Math.sin(t) * ry + cy];
  };
  const [x0, y0] = at(0);
  let d = `M${r1(x0)} ${r1(y0)}`;
  for (let i = 1; i <= bumps; i++) {
    const [px, py] = at(i - 1);
    const [x, y] = at(i);
    const r = r1(Math.hypot(x - px, y - py) * 0.56);
    d += ` A${r} ${r} 0 0 1 ${r1(x)} ${r1(y)}`;
  }
  return `${d} Z`;
}

/** 刺边：在 from 到 to（角度，0 朝右，-90 朝上）之间一圈尖刺 */
export function spikes(rx: number, ry: number, count: number, length: number, from: number, to: number, cy = 0): string {
  const point = (deg: number, out: number) => {
    const t = (deg * Math.PI) / 180;
    return `${r1(Math.cos(t) * (rx + out))} ${r1(Math.sin(t) * (ry + out) + cy)}`;
  };
  const step = (to - from) / count;
  let d = `M${point(from, 0)}`;
  for (let i = 0; i < count; i++) d += ` L${point(from + step * (i + 0.5), length)} L${point(from + step * (i + 1), 0)}`;
  return `${d} Z`;
}

const FOX_HEAD = 'M-62 -2 C-65 -38 -38 -54 0 -54 C38 -54 65 -38 62 -2 C60 24 34 52 0 52 C-34 52 -60 24 -62 -2 Z';
const LONG_HEAD = 'M-54 -8 C-56 -40 -34 -54 0 -54 C34 -54 56 -40 54 -8 C54 22 38 55 0 55 C-38 55 -54 22 -54 -8 Z';
const HAMSTER_HEAD = 'M-52 -16 C-52 -42 -28 -54 0 -54 C28 -54 52 -42 52 -16 C74 -2 74 46 36 51 C18 54 -18 54 -36 51 C-74 46 -74 -2 -52 -16 Z';
const CAPY_HEAD = 'M-50 -24 C-48 -46 -28 -52 0 -52 C28 -52 48 -46 50 -24 L58 18 C60 46 36 54 0 54 C-36 54 -60 46 -58 18 Z';

const CHUBBY = 'M-40 -36 C-64 -8 -62 34 -24 37 L24 37 C62 34 64 -8 40 -36 Z';
/** 柯基：宽而矮，肚子快贴到地 */
const LOW = 'M-40 -36 C-68 -10 -68 35 -28 37 L28 37 C68 35 68 -10 40 -36 Z';
const SEAL_BODY = 'M-38 -36 C-62 -10 -70 30 -34 38 L34 38 C70 30 62 -10 38 -36 Z';

/** 竖耳一对。cx 是耳朵中线，w 半宽，h 高，lean 往外撇多少 */
function pricks(look: BreedLook, cx: number, w: number, h: number, lean = 6, fill = look.base): ComponentChildren {
  const y0 = -20;
  const top = y0 - h;
  const outer = (s: 1 | -1) =>
    `M${s * (cx + w)} ${y0 + 8} C${s * (cx + w + lean)} ${y0 - h * 0.5} ${s * (cx + lean + 6)} ${top} ${s * (cx + lean)} ${top} C${s * (cx + lean - 8)} ${top} ${s * (cx - w * 0.6)} ${y0 - h * 0.55} ${s * (cx - w)} ${y0 - 16} Z`;
  const inner = (s: 1 | -1) =>
    `M${s * (cx + w * 0.55)} ${y0} C${s * (cx + w * 0.55 + lean * 0.8)} ${y0 - h * 0.45} ${s * (cx + lean + 2)} ${top + 12} ${s * (cx + lean)} ${top + 12} C${s * (cx + lean - 5)} ${top + 14} ${s * (cx - w * 0.3)} ${y0 - h * 0.45} ${s * (cx - w * 0.5)} ${y0 - 14} Z`;
  return (
    <g>
      <path d={outer(-1)} fill={fill} {...LINE} />
      <path d={outer(1)} fill={fill} {...LINE} />
      <path d={`${inner(-1)} ${inner(1)}`} fill={look.innerEar} />
    </g>
  );
}

function roundEars(x: number, y: number, r: number, fill: string, inner: string | null): ComponentChildren {
  return (
    <g>
      <circle cx={-x} cy={y} r={r} fill={fill} {...LINE} />
      <circle cx={x} cy={y} r={r} fill={fill} {...LINE} />
      {inner && <circle cx={-x} cy={y} r={r * 0.52} fill={inner} />}
      {inner && <circle cx={x} cy={y} r={r * 0.52} fill={inner} />}
    </g>
  );
}

const Mouth = ({ y, w = 9 }: { y: number; w?: number }) => (
  <path d={`M${-w} ${y} Q${-w / 2} ${y + 6} 0 ${y} Q${w / 2} ${y + 6} ${w} ${y}`} fill="none" stroke={STROKE} stroke-width="2.4" stroke-linecap="round" />
);

/** 狗的口鼻：浅色嘴套、大鼻头，开心的品种吐舌头 */
function dogFace(muzzle: string | null, tongue: boolean, noseW = 8.5): ComponentChildren {
  return (
    <g>
      {muzzle && <ellipse cx="0" cy="25" rx="25" ry="18" fill={muzzle} />}
      {tongue && <path d="M-7 31 Q0 34 7 31 L6 41 Q0 48 -6 41 Z" fill="#F28C98" stroke={STROKE} stroke-width="2" />}
      <path d="M0 20 V29" stroke={STROKE} stroke-width="2.2" />
      <Mouth y={29} w={11} />
      <ellipse cx="0" cy="16" rx={noseW} ry={noseW * 0.7} fill={NOSE} />
      <ellipse cx="-2.6" cy="13.8" rx="2.4" ry="1.4" fill="#fff" opacity="0.7" />
    </g>
  );
}

function belly(look: BreedLook, rx = 26, ry = 28, cy = 10): ComponentChildren {
  return <ellipse cx="0" cy={cy} rx={rx} ry={ry} fill={look.belly} />;
}

function plume(look: BreedLook, d: string, width: number, tip?: ComponentChildren): ComponentChildren {
  return (
    <g>
      <path d={d} fill="none" stroke={STROKE} stroke-width={width + 6} stroke-linecap="round" stroke-linejoin="round" />
      <path d={d} fill="none" stroke={look.base} stroke-width={width} stroke-linecap="round" stroke-linejoin="round" />
      {tip}
    </g>
  );
}

const whiskers = (x: number, y: number, len = 20): ComponentChildren => (
  <path
    d={`M${-x} ${y} L${-x - len} ${y - 4} M${-x} ${y + 6} L${-x - len} ${y + 7} M${x} ${y} L${x + len} ${y - 4} M${x} ${y + 6} L${x + len} ${y + 7}`}
    stroke={STROKE} stroke-width="1.6" stroke-linecap="round" opacity="0.65"
  />
);

const paw = (fill: string, rx = 15, ry = 9) => ({ rx, ry, fill });

const BUILD: Record<AnimalBreed, (look: BreedLook) => AnimalShape> = {
  // 小三角耳、豆豆眉、白脸颊、卷在背上的尾巴
  shiba: look => ({
    head: FOX_HEAD,
    body: BODY_PATH,
    behindHead: pricks(look, 38, 17, 36, 2),
    marks: (
      <g fill={look.belly}>
        <path d="M-66 8 C-50 -4 -34 14 -20 6 C-10 0 10 0 20 6 C34 14 50 -4 66 8 L66 60 L-66 60 Z" />
        <ellipse cx="-22" cy="-20" rx="7.5" ry="5" transform="rotate(-14 -22 -20)" />
        <ellipse cx="22" cy="-20" rx="7.5" ry="5" transform="rotate(14 22 -20)" />
      </g>
    ),
    face: dogFace(null, false),
    bodyMarks: belly(look, 25, 32, 6),
    tail: (
      <g>
        <path d="M-6 0 C26 6 44 -14 36 -34 C28 -52 2 -46 6 -28 C9 -17 24 -20 22 -30" fill="none" stroke={STROKE} stroke-width="21" stroke-linecap="round" />
        <path d="M-6 0 C26 6 44 -14 36 -34 C28 -52 2 -46 6 -28 C9 -17 24 -20 22 -30" fill="none" stroke={look.base} stroke-width="15" stroke-linecap="round" />
        <path d="M31 -41 C20 -48 4 -42 6 -28 C9 -17 24 -20 22 -30" fill="none" stroke={look.belly} stroke-width="8" stroke-linecap="round" />
      </g>
    ),
    eye: { x: 24, y: 1, rx: 8, ry: 9, kind: 'dark' },
    blush: { x: 43, y: 21 },
    paw: paw(look.belly),
  }),
  // 特别大的耳朵、白鼻梁、矮胖身子，没有尾巴
  corgi: look => ({
    head: FOX_HEAD,
    body: LOW,
    behindHead: pricks(look, 41, 21, 56, 9),
    marks: <path d="M-7 -58 C-5 -30 -12 -8 -30 8 C-44 24 -26 60 0 60 C26 60 44 24 30 8 C12 -8 5 -30 7 -58 Z" fill={look.belly} />,
    face: dogFace(null, true),
    bodyMarks: (
      <g fill={look.belly}>
        <path d="M-26 -40 L26 -40 C34 -8 30 18 0 24 C-30 18 -34 -8 -26 -40 Z" />
        <rect x="-70" y="26" width="140" height="14" />
      </g>
    ),
    eye: { x: 27, y: -1, rx: 8, ry: 9.5, kind: 'dark' },
    blush: { x: 45, y: 20 },
    paw: paw(look.belly, 13, 7),
  }),
  // 垂在两边的长耳朵、长脸、胸前一片蓬毛、大羽毛尾巴
  golden: look => ({
    head: LONG_HEAD,
    body: BODY_PATH,
    marks: <ellipse cx="0" cy="30" rx="34" ry="27" fill={look.belly} />,
    frontHead: (
      <g fill={look.patternColor} {...LINE}>
        <path d="M-40 -40 C-62 -44 -76 -20 -74 8 C-73 28 -60 34 -52 22 C-44 8 -46 -14 -36 -28 Z" />
        <path d="M40 -40 C62 -44 76 -20 74 8 C73 28 60 34 52 22 C44 8 46 -14 36 -28 Z" />
      </g>
    ),
    face: dogFace(null, true, 9.5),
    bodyMarks: <path d="M-30 -38 L30 -38 C34 -14 24 -10 26 0 C16 -2 14 10 8 12 C4 8 2 18 0 20 C-2 18 -4 8 -8 12 C-14 10 -16 -2 -26 0 C-24 -10 -34 -14 -30 -38 Z" fill={look.belly} />,
    tail: plume(look, 'M0 0 C32 4 48 -18 44 -46', 20, <path d="M40 -28 L52 -20 M42 -40 L55 -34" stroke={look.patternColor} stroke-width="4" stroke-linecap="round" />),
    eye: { x: 21, y: -6, rx: 8, ry: 9.5, kind: 'dark' },
    blush: { x: 36, y: 14 },
    paw: paw(look.base),
  }),
  // 灰头盖、白色心形脸、冰蓝眼睛
  husky: look => ({
    head: FOX_HEAD,
    body: BODY_PATH,
    behindHead: pricks(look, 38, 17, 46, 3, look.patternColor),
    marks: (
      <g>
        <rect x="-70" y="-60" width="140" height="120" fill={look.patternColor} />
        <path d="M0 -8 C-6 -36 -44 -34 -52 -6 C-58 22 -40 60 0 62 C40 60 58 22 52 -6 C44 -34 6 -36 0 -8 Z" fill={look.belly} />
        <path d="M0 -44 L5 -14 L0 4 L-5 -14 Z" fill={look.base} />
      </g>
    ),
    face: dogFace(null, false),
    bodyMarks: belly(look, 24, 34, 4),
    tail: plume(look, 'M0 0 C36 6 52 -22 34 -48', 18, <path d="M42 -36 C41 -42 38 -46 34 -48" fill="none" stroke={look.belly} stroke-width="14" stroke-linecap="round" />),
    eye: { x: 25, y: -2, rx: 9, ry: 10, kind: 'iris' },
    blush: { x: 41, y: 20 },
    paw: paw(look.belly),
  }),
  // 一圈蓬毛、小圆耳朵、招牌微笑
  samoyed: look => ({
    head: cloud(64, 54, 15),
    body: cloud(50, 37, 12),
    behindHead: pricks(look, 36, 15, 40, 1),
    face: (
      <g>
        <path d="M-22 25 Q-11 39 0 28 Q11 39 22 25" fill="none" stroke={STROKE} stroke-width="2.6" stroke-linecap="round" />
        <path d="M-6 33 Q0 36 6 33 L5 41 Q0 46 -5 41 Z" fill="#F28C98" stroke={STROKE} stroke-width="1.8" />
        <path d="M0 18 V28" stroke={STROKE} stroke-width="2.2" />
        <ellipse cx="0" cy="14" rx="8.5" ry="6" fill={NOSE} />
        <ellipse cx="-2.6" cy="12" rx="2.4" ry="1.4" fill="#fff" opacity="0.7" />
      </g>
    ),
    bodyMarks: <path d="M-24 -10 Q-12 2 0 -8 Q12 2 24 -10 M-20 12 Q-10 22 0 14 Q10 22 20 12" fill="none" stroke={look.patternColor} stroke-width="3" stroke-linecap="round" />,
    tail: (
      <g>
        <path d={cloud(21, 21, 9)} transform="translate(24 -28)" fill={look.base} {...LINE} />
      </g>
    ),
    eye: { x: 23, y: -1, rx: 8, ry: 9, kind: 'dark' },
    blush: { x: 41, y: 18 },
    paw: paw(look.base),
  }),
  // 爆炸头比脸还大，耳朵藏在毛里
  bichon: look => ({
    head: cloud(70, 60, 13, -4),
    body: cloud(46, 34, 11, 2),
    frontHead: (
      <g>
        <path d={cloud(17, 25, 8)} transform="translate(-58 14)" fill={look.base} {...LINE} />
        <path d={cloud(17, 25, 8)} transform="translate(58 14)" fill={look.base} {...LINE} />
        <path d="M-26 -34 Q-16 -24 -6 -34 Q4 -24 14 -34 Q22 -26 28 -34" fill="none" stroke={look.patternColor} stroke-width="3.4" stroke-linecap="round" />
      </g>
    ),
    face: (
      <g>
        <path d={cloud(22, 14, 8, 24)} fill="#FFFFFF" stroke={look.patternColor} stroke-width="2" />
        <Mouth y={28} w={8} />
        <ellipse cx="0" cy="17" rx="7.5" ry="5.6" fill={NOSE} />
      </g>
    ),
    bodyMarks: <path d="M-20 -4 Q-10 6 0 -2 Q10 6 20 -4 M-16 16 Q-8 24 0 18 Q8 24 16 16" fill="none" stroke={look.patternColor} stroke-width="3" stroke-linecap="round" />,
    tail: <path d={cloud(15, 15, 8)} transform="translate(18 -14)" fill={look.base} {...LINE} />,
    eye: { x: 20, y: 0, rx: 7.5, ry: 8.5, kind: 'dark' },
    blush: { x: 34, y: 17 },
    paw: paw(look.base, 14, 9),
  }),
  // 黑白分明，耳尖折下来，白鼻梁一直到头顶
  border: look => ({
    head: LONG_HEAD,
    body: BODY_PATH,
    behindHead: (
      <g>
        {pricks(look, 38, 17, 36, 6)}
        <path d="M-50 -52 L-28 -52 L-52 -34 Z M50 -52 L28 -52 L52 -34 Z" fill={look.patternColor} {...LINE} />
      </g>
    ),
    marks: <path d="M-9 -58 C-7 -30 -10 -10 -28 10 C-40 26 -26 62 0 62 C26 62 40 26 28 10 C10 -10 7 -30 9 -58 Z" fill={look.belly} />,
    face: dogFace(null, true),
    bodyMarks: <path d="M-34 -38 L34 -38 C38 -16 24 -14 24 0 C14 0 12 14 0 22 C-12 14 -14 0 -24 0 C-24 -14 -38 -16 -34 -38 Z" fill={look.belly} />,
    tail: plume(look, 'M0 0 C34 8 54 -16 42 -42', 18, <path d="M47 -28 C46 -34 45 -38 42 -42" fill="none" stroke={look.belly} stroke-width="14" stroke-linecap="round" />),
    eye: { x: 25, y: -5, rx: 8.5, ry: 9.5, kind: 'iris' },
    blush: { x: 40, y: 15 },
    paw: paw(look.belly),
  }),
  // 白耳朵边、白眉毛、眼下两道泪痕、一圈圈的大尾巴
  'red-panda': look => ({
    head: FOX_HEAD,
    body: CHUBBY,
    behindHead: (
      <g>
        <path d="M-60 -14 C-72 -46 -60 -68 -46 -66 C-34 -62 -24 -50 -20 -42 Z" fill={look.patternColor} {...LINE} />
        <path d="M60 -14 C72 -46 60 -68 46 -66 C34 -62 24 -50 20 -42 Z" fill={look.patternColor} {...LINE} />
        <path d="M-55 -22 C-62 -42 -54 -56 -47 -54 C-40 -51 -32 -44 -28 -38 Z M55 -22 C62 -42 54 -56 47 -54 C40 -51 32 -44 28 -38 Z" fill={look.belly} />
      </g>
    ),
    marks: (
      <g>
        <g fill={look.patternColor}>
          <ellipse cx="-27" cy="-23" rx="12" ry="7" transform="rotate(-18 -27 -23)" />
          <ellipse cx="27" cy="-23" rx="12" ry="7" transform="rotate(18 27 -23)" />
          <ellipse cx="-50" cy="16" rx="21" ry="17" />
          <ellipse cx="50" cy="16" rx="21" ry="17" />
          <ellipse cx="0" cy="30" rx="25" ry="20" />
        </g>
        <path d="M-26 8 Q-31 26 -22 44 M26 8 Q31 26 22 44" fill="none" stroke="#8E4A2A" stroke-width="7" stroke-linecap="round" />
      </g>
    ),
    face: dogFace(null, false, 7.5),
    bodyMarks: belly(look, 34, 34, 12),
    tail: (
      <g>
        <path d="M0 0 C46 16 68 -14 50 -60" fill="none" stroke={STROKE} stroke-width="34" stroke-linecap="round" />
        <path d="M0 0 C46 16 68 -14 50 -60" fill="none" stroke={look.base} stroke-width="28" stroke-linecap="round" />
        <path d="M0 0 C46 16 68 -14 50 -60" fill="none" stroke={look.patternColor} stroke-width="28" stroke-dasharray="10 16" stroke-dashoffset="-14" />
      </g>
    ),
    eye: { x: 24, y: -1, rx: 7.5, ry: 8.5, kind: 'dark' },
    blush: null,
    paw: paw(look.belly),
  }),
  // 帝企鹅宝宝：黑脑袋、白色面罩、灰绒毛身子、小翅膀
  penguin: look => ({
    head: oval(57, 53),
    body: CHUBBY,
    marks: <path d="M0 -10 C-10 -36 -46 -32 -47 0 C-48 28 -26 42 -14 26 C-8 18 8 18 14 26 C26 42 48 28 47 0 C46 -32 10 -36 0 -10 Z" fill={look.belly} />,
    face: <path d="M-11 13 Q0 6 11 13 Q8 24 0 28 Q-8 24 -11 13 Z" fill="#6B625E" stroke={STROKE} stroke-width="2.4" stroke-linejoin="round" />,
    bodyMarks: (
      <g>
        <rect x="-80" y="-60" width="160" height="120" fill={look.patternColor} />
        <ellipse cx="0" cy="12" rx="32" ry="30" fill={look.patternColor2} />
      </g>
    ),
    frontBody: (
      <g fill={look.patternColor} {...LINE}>
        <path d="M-42 -28 C-66 -14 -72 10 -62 20 C-54 20 -46 2 -40 -10 Z" />
        <path d="M42 -28 C66 -14 72 10 62 20 C54 20 46 2 40 -10 Z" />
      </g>
    ),
    eye: { x: 24, y: 0, rx: 7.5, ry: 9, kind: 'dark' },
    blush: { x: 36, y: 16 },
    paw: paw('#6B625E', 16, 7),
  }),
  // 垂耳兔：两只长耳朵从头顶垂到下巴，额头一道白，门牙，毛球尾巴
  rabbit: look => ({
    head: oval(56, 52),
    body: CHUBBY,
    marks: (
      <g fill={look.belly}>
        <path d="M-6 -58 L6 -58 L3 -26 Q0 -20 -3 -26 Z" />
        <ellipse cx="0" cy="34" rx="36" ry="24" />
      </g>
    ),
    frontHead: (
      <g>
        <path d="M-26 -48 C-52 -58 -74 -34 -79 0 C-83 30 -78 48 -67 48 C-55 48 -47 26 -46 4 C-45 -14 -38 -28 -26 -34 Z" fill={look.patternColor} {...LINE} />
        <path d="M26 -48 C52 -58 74 -34 79 0 C83 30 78 48 67 48 C55 48 47 26 46 4 C45 -14 38 -28 26 -34 Z" fill={look.patternColor} {...LINE} />
        <path d="M-66 -10 C-71 12 -70 34 -66 38 C-60 34 -56 14 -57 -6 Z M66 -10 C71 12 70 34 66 38 C60 34 56 14 57 -6 Z" fill={look.innerEar} />
      </g>
    ),
    face: (
      <g>
        <path d="M-5 27 H5 V35 Q0 38 -5 35 Z" fill="#FFFFFF" stroke={STROKE} stroke-width="1.6" />
        <path d="M0 20 V27" stroke={STROKE} stroke-width="2.2" />
        <Mouth y={25} w={11} />
        <path d="M-6 13 Q0 10 6 13 Q4 20 0 21 Q-4 20 -6 13 Z" fill="#E58E9B" />
      </g>
    ),
    bodyMarks: belly(look, 30, 32, 8),
    tail: <path d={cloud(15, 15, 8)} transform="translate(12 -10)" fill={look.belly} {...LINE} />,
    eye: { x: 24, y: 0, rx: 9, ry: 10.5, kind: 'dark' },
    blush: { x: 36, y: 20 },
    paw: paw(look.belly),
  }),
  // 腮帮子鼓得比头顶宽，背上一道深色条纹
  hamster: look => ({
    head: HAMSTER_HEAD,
    body: CHUBBY,
    behindHead: roundEars(38, -42, 15, look.base, look.innerEar),
    marks: (
      <g>
        <path d="M-80 12 C-52 -6 -36 14 -20 2 C-10 -8 10 -8 20 2 C36 14 52 -6 80 12 L80 60 L-80 60 Z" fill={look.belly} />
        <path d="M-7 -60 L7 -60 L4 -22 Q0 -16 -4 -22 Z" fill={look.patternColor} />
      </g>
    ),
    face: (
      <g>
        <path d="M-4 25 H4 V31 Q0 34 -4 31 Z" fill="#FFFFFF" stroke={STROKE} stroke-width="1.5" />
        <Mouth y={23} w={8} />
        <ellipse cx="0" cy="16" rx="5" ry="3.8" fill="#D98A8A" />
        {whiskers(30, 20, 18)}
      </g>
    ),
    bodyMarks: belly(look, 36, 34, 12),
    frontBody: (
      <g>
        <path d="M0 -10 C8 -2 8 12 0 18 C-8 12 -8 -2 0 -10 Z" fill="#5A4A40" stroke={STROKE} stroke-width="2" />
        <path d="M-2.5 -4 V12 M2.5 -4 V12" stroke="#EFE6D8" stroke-width="1.8" stroke-linecap="round" />
        <ellipse cx="-11" cy="6" rx="8" ry="6" fill="#F3C4B8" stroke={STROKE} stroke-width="2.4" />
        <ellipse cx="11" cy="6" rx="8" ry="6" fill="#F3C4B8" stroke={STROKE} stroke-width="2.4" />
      </g>
    ),
    tail: <circle cx="6" cy="-6" r="7" fill="#F3C4B8" {...LINE} />,
    eye: { x: 23, y: -4, rx: 8, ry: 9, kind: 'dark' },
    blush: { x: 48, y: 22 },
    paw: paw('#F3C4B8', 12, 7),
  }),
  // 黑耳朵、黑眼圈、黑手脚
  panda: look => ({
    head: oval(64, 54),
    body: CHUBBY,
    behindHead: roundEars(46, -42, 18, look.patternColor, null),
    marks: (
      <g fill={look.patternColor}>
        <ellipse cx="-27" cy="3" rx="15" ry="19" transform="rotate(28 -27 3)" />
        <ellipse cx="27" cy="3" rx="15" ry="19" transform="rotate(-28 27 3)" />
      </g>
    ),
    face: (
      <g>
        <path d="M0 24 V29" stroke={STROKE} stroke-width="2.2" />
        <Mouth y={29} w={9} />
        <ellipse cx="0" cy="20" rx="8" ry="5.4" fill={NOSE} />
        <ellipse cx="-2.4" cy="18.2" rx="2.2" ry="1.3" fill="#fff" opacity="0.7" />
      </g>
    ),
    bodyMarks: <path d="M-70 -44 L70 -44 L70 -14 Q0 -4 -70 -14 Z" fill={look.patternColor} />,
    frontBody: (
      <g fill={look.patternColor} {...LINE}>
        <path d="M-44 -24 C-66 -8 -64 16 -46 20 C-34 18 -34 0 -34 -14 Z" />
        <path d="M44 -24 C66 -8 64 16 46 20 C34 18 34 0 34 -14 Z" />
      </g>
    ),
    tail: <circle cx="8" cy="-6" r="11" fill={look.belly} {...LINE} />,
    eye: { x: 25, y: 1, rx: 6.5, ry: 7.5, kind: 'iris' },
    blush: { x: 46, y: 24 },
    paw: paw(look.patternColor, 17, 10),
  }),
  // 扁圆脑袋、贴着头的小耳朵、奶油色脸、长胡子、粗尾巴，抱着贝壳
  otter: look => ({
    head: oval(64, 51),
    body: BODY_PATH,
    behindHead: roundEars(57, -20, 10, look.base, look.innerEar),
    marks: <path d="M-70 4 C-52 -22 -30 -26 0 -20 C30 -26 52 -22 70 4 L70 60 L-70 60 Z" fill={look.belly} />,
    face: (
      <g>
        <ellipse cx="-10" cy="25" rx="13" ry="10" fill="#FFF8EC" />
        <ellipse cx="10" cy="25" rx="13" ry="10" fill="#FFF8EC" />
        <Mouth y={31} w={10} />
        <path d="M-10 13 Q0 7 10 13 Q8 21 0 22 Q-8 21 -10 13 Z" fill={NOSE} />
        {whiskers(24, 22, 24)}
      </g>
    ),
    bodyMarks: belly(look, 27, 32, 6),
    frontBody: (
      <g>
        <path d="M-16 -2 C-14 -18 14 -18 16 -2 C16 8 8 14 0 15 C-8 14 -16 8 -16 -2 Z" fill="#F4C7B4" stroke={STROKE} stroke-width="2.4" />
        <path d="M0 14 L-9 -9 M0 14 L0 -13 M0 14 L9 -9" stroke="#D99A85" stroke-width="2" stroke-linecap="round" />
        <ellipse cx="-18" cy="3" rx="9" ry="7" fill={look.base} stroke={STROKE} stroke-width="2.4" />
        <ellipse cx="18" cy="3" rx="9" ry="7" fill={look.base} stroke={STROKE} stroke-width="2.4" />
      </g>
    ),
    tail: <path d="M-8 10 C24 16 56 4 62 -20 C64 -30 56 -34 50 -26 C40 -12 22 -10 -6 -10 Z" fill={look.base} {...LINE} />,
    eye: { x: 27, y: -1, rx: 7, ry: 8, kind: 'dark' },
    blush: { x: 45, y: 16 },
    paw: paw(look.base),
  }),
  // 圆头、扁嘴、头顶一撮毛、翘屁股
  duck: look => ({
    head: oval(53, 50),
    body: 'M-36 -34 C-58 -12 -62 30 -28 37 L30 37 C60 32 72 2 60 -18 C52 -10 46 -18 36 -34 Z',
    behindHead: <path d="M-4 -44 C-18 -62 -10 -74 -2 -66 C-2 -80 14 -78 10 -64 C20 -68 22 -56 8 -44 Z" fill={look.base} {...LINE} />,
    face: (
      <g>
        <path d="M-25 15 C-14 5 14 5 25 15 C30 22 20 31 0 31 C-20 31 -30 22 -25 15 Z" fill={look.patternColor} stroke={STROKE} stroke-width="2.6" stroke-linejoin="round" />
        <path d="M-22 19 Q0 27 22 19" fill="none" stroke={STROKE} stroke-width="2" stroke-linecap="round" />
        <path d="M-5 12.5 V14.5 M5 12.5 V14.5" stroke={STROKE} stroke-width="2" stroke-linecap="round" />
      </g>
    ),
    bodyMarks: <ellipse cx="0" cy="20" rx="30" ry="16" fill={look.belly} />,
    frontBody: (
      <g fill={look.belly} {...LINE}>
        <path d="M-40 -20 C-66 -8 -62 20 -44 22 C-40 16 -34 18 -34 10 C-30 2 -32 -12 -40 -20 Z" />
        <path d="M40 -20 C66 -8 62 20 44 22 C40 16 34 18 34 10 C30 2 32 -12 40 -20 Z" />
      </g>
    ),
    eye: { x: 25, y: -5, rx: 6.5, ry: 8, kind: 'dark' },
    blush: { x: 37, y: 11 },
    paw: paw(look.patternColor, 16, 7),
  }),
  // 方脸、小耳朵、半睁的眼睛，对什么都无所谓
  capybara: look => ({
    head: CAPY_HEAD,
    body: CHUBBY,
    behindHead: roundEars(41, -44, 12, look.patternColor, look.innerEar),
    marks: <path d="M-40 6 C-34 -8 34 -8 40 6 L58 60 L-58 60 Z" fill={look.belly} />,
    face: (
      <g>
        <path d="M-17 15 Q0 7 17 15 Q15 27 0 28 Q-15 27 -17 15 Z" fill={look.patternColor} stroke={STROKE} stroke-width="2.4" />
        <ellipse cx="-7.5" cy="18.5" rx="2.6" ry="3.6" fill={NOSE} />
        <ellipse cx="7.5" cy="18.5" rx="2.6" ry="3.6" fill={NOSE} />
        <path d="M0 28 V35 M-13 35 Q0 43 13 35" fill="none" stroke={STROKE} stroke-width="2.4" stroke-linecap="round" />
      </g>
    ),
    bodyMarks: belly(look, 32, 26, 18),
    eye: { x: 35, y: -14, rx: 7.5, ry: 8.5, kind: 'sleepy' },
    blush: { x: 46, y: 8 },
    paw: paw(look.patternColor),
  }),
  // 一圈刺，奶油色小脸，尖鼻头
  hedgehog: look => ({
    head: 'M-54 -6 C-54 -38 -30 -50 0 -50 C30 -50 54 -38 54 -6 C54 26 26 50 0 50 C-26 50 -54 26 -54 -6 Z',
    body: CHUBBY,
    behindHead: <path d={spikes(62, 54, 17, 17, -205, 25)} fill={look.patternColor} {...LINE} />,
    marks: (
      <path d="M-64 -4 L-46 -20 L-40 -12 L-30 -30 L-22 -20 L-10 -36 L0 -22 L10 -36 L22 -20 L30 -30 L40 -12 L46 -20 L64 -4 L64 -64 L-64 -64 Z" fill={look.patternColor2} />
    ),
    frontHead: roundEars(47, -18, 11, look.base, look.innerEar),
    face: (
      <g>
        <Mouth y={27} w={9} />
        <ellipse cx="0" cy="17" rx="8" ry="6.6" fill={NOSE} />
        <ellipse cx="-2.4" cy="14.6" rx="2.4" ry="1.5" fill="#fff" opacity="0.75" />
      </g>
    ),
    behindBody: <path d={spikes(56, 34, 15, 14, -215, 35)} fill={look.patternColor} {...LINE} />,
    bodyMarks: belly(look, 34, 34, 10),
    eye: { x: 23, y: 2, rx: 7.5, ry: 8.5, kind: 'dark' },
    blush: { x: 37, y: 19 },
    paw: paw(look.base, 13, 8),
  }),
  // 一整团白，乌黑的大眼睛，鳍当手，尾巴是两片
  seal: look => ({
    head: oval(67, 53),
    body: SEAL_BODY,
    marks: (
      <g fill={look.patternColor}>
        <ellipse cx="-19" cy="-26" rx="5" ry="3.4" />
        <ellipse cx="19" cy="-26" rx="5" ry="3.4" />
      </g>
    ),
    face: (
      <g>
        <ellipse cx="-10" cy="24" rx="13" ry="10.5" fill={look.belly} stroke={look.patternColor} stroke-width="1.6" />
        <ellipse cx="10" cy="24" rx="13" ry="10.5" fill={look.belly} stroke={look.patternColor} stroke-width="1.6" />
        <path d="M-7 12 Q0 9 7 12 Q5 18 0 19 Q-5 18 -7 12 Z" fill={NOSE} />
        <Mouth y={27} w={7} />
        <g fill={STROKE} opacity="0.7">
          <circle cx="-15" cy="22" r="1.3" /><circle cx="-12" cy="27" r="1.3" /><circle cx="15" cy="22" r="1.3" /><circle cx="12" cy="27" r="1.3" />
        </g>
        {whiskers(25, 22, 18)}
      </g>
    ),
    bodyMarks: belly(look, 34, 26, 16),
    frontBody: (
      <g fill={look.base} {...LINE}>
        <path d="M-44 -10 C-66 2 -80 22 -72 30 C-60 34 -46 20 -38 8 Z" />
        <path d="M44 -10 C66 2 80 22 72 30 C60 34 46 20 38 8 Z" />
      </g>
    ),
    tail: (
      <path d="M-6 6 C8 8 14 0 18 -10 C22 -28 38 -34 42 -28 C44 -22 36 -14 34 -8 C42 -12 56 -10 56 -2 C54 8 28 14 12 14 Z" fill={look.base} {...LINE} />
    ),
    eye: { x: 27, y: 1, rx: 9.5, ry: 11.5, kind: 'dark' },
    blush: { x: 47, y: 18 },
    paw: paw(look.base, 18, 7),
  }),
};

const cache = new Map<BreedId, AnimalShape>();

export function animalShape(look: BreedLook): AnimalShape {
  let shape = cache.get(look.id);
  if (!shape) {
    const build = BUILD[look.id as AnimalBreed];
    if (!build) throw new Error(`没有这个品种的造型：${look.id}`);
    shape = build(look);
    cache.set(look.id, shape);
  }
  return shape;
}
