import { useEffect, useMemo, useState } from 'preact/hooks';
import { resolveAsset } from '../../cards/assets';
import { createMemory, flip, memoryLevel, memoryScore, memoryStars, settle, usePeek as spendPeek } from '../../games/memory/logic';
import { PetView } from '../../pets/PetView';
import { Paw } from '../components/icons';
import { memoryFaces, type MemoryFace } from '../model/park';
import { Hud, Stat, useLatest, useTimers, type PlayProps } from './kit';

/** 翻错后亮多久、偷看多久、换位置多久 */
const SHOW_MS = 750;
const PEEK_MS = 1300;

function Face({ face }: { face: MemoryFace }) {
  return face.kind === 'card' ? (
    <img src={resolveAsset(face.image)} alt={face.name} draggable={false} />
  ) : (
    <span class="pet">
      <PetView breed={face.breed} title={face.name} />
    </span>
  );
}

export function MemoryGame({ save, level, seed, onEnd, buzz }: PlayProps) {
  const [s] = useState(() => createMemory(level, seed));
  const faces = useMemo(() => memoryFaces(save, memoryLevel(level), seed), []);
  const [, redraw] = useState(0);
  const [peeking, setPeeking] = useState(false);
  const [swapped, setSwapped] = useState<readonly number[]>([]);
  const later = useTimers();
  const end = useLatest(onEnd);
  const refresh = () => redraw(n => n + 1);

  // 牌翻开的那一下图要已经在手里
  useEffect(() => {
    for (const f of faces) if (f.kind === 'card') new Image().src = resolveAsset(f.image);
  }, [faces]);

  const finish = () => {
    if (!s.ended) return;
    buzz('heavy');
    later(() => end.current({ score: memoryScore(s), stars: memoryStars(s), won: s.ended === 'won', progress: (s.matched * 2) / s.cards.length }), 900);
  };

  const tap = (index: number) => {
    if (peeking) return;
    const result = flip(s, index);
    if (result === 'ignored') return;
    buzz(result === 'match' ? 'medium' : 'light');
    refresh();
    if (result === 'match') finish();
    if (result !== 'miss') return;
    later(() => {
      const pair = settle(s);
      if (pair) {
        setSwapped(pair.map(i => s.cards[i]!.id));
        later(() => setSwapped([]), 700);
      }
      refresh();
      finish();
    }, SHOW_MS);
  };

  const peek = () => {
    if (peeking || !spendPeek(s)) return;
    setPeeking(true);
    later(() => setPeeking(false), PEEK_MS);
  };

  const { cols, rows, limit, swapEvery } = s.level;
  const left = limit - s.turns;
  return (
    <>
      <Hud>
        <Stat label="找到" value={`${s.matched} / ${s.cards.length / 2}`} />
        <Stat label="还能翻" value={`${left} 回`} warn={left <= 4} />
      </Hud>
      <div class="mzg-field">
        <div class="mzg-table" style={{ '--cols': cols, '--rows': rows, '--ratio': (cols * 3) / (rows * 4) }} aria-label="翻卡对对碰">
          {s.cards.map((card, i) => ({ card, i })).sort((a, b) => a.card.id - b.card.id).map(({ card, i }) => {
            const open = card.up || card.gone || (peeking && !card.gone);
            return (
              <button
                key={card.id}
                class={`mzg-flip${open ? ' open' : ''}${card.gone ? ' gone' : ''}${swapped.includes(card.id) ? ' swap' : ''}`}
                style={{ left: `${((i % cols) / cols) * 100}%`, top: `${(Math.floor(i / cols) / rows) * 100}%` }}
                data-cell={i}
                aria-label={open ? faces[card.face]!.name : `第 ${i + 1} 张，盖着`}
                disabled={card.gone}
                onClick={() => tap(i)}
              >
                <span class="in">
                  <span class="cover"><Paw /></span>
                  <span class="face">{open && <Face face={faces[card.face]!} />}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <div class="mzg-tools mzg-tip">
        <b>第 {level} 关</b>
        <span>{s.ended === 'won' ? '全部找到了！' : s.ended === 'lost' ? '次数用完了' : swapEvery > 0 ? `每翻错 ${swapEvery} 次，有两张会换位置` : '翻开两张一样的就收走'}</span>
        {s.level.peeks > 0 && (
          <button class="mzg-mini" disabled={s.peeks < 1 || peeking || s.open.length > 1 || s.ended !== null} onClick={peek}>
            偷看 ×{s.peeks}
          </button>
        )}
      </div>
    </>
  );
}

export function MemoryBrief({ level }: { level: number }) {
  const spec = memoryLevel(level);
  const extra = [spec.swapEvery > 0 && '会换位置', spec.peeks > 0 && `能偷看 ${spec.peeks} 次`].filter(Boolean).join('，');
  return (
    <div class="mzg-brief">
      <span>{(spec.cols * spec.rows) / 2} 对牌，最多翻 {spec.limit} 回</span>
      {extra && <span>{extra}</span>}
    </div>
  );
}
