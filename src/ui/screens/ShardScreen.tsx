import { useState } from 'preact/hooks';
import { CardView } from '../../cards/CardView';
import { styleNoLabel } from '../../cards/text';
import { PARK } from '../../config/park';
import { TopBar } from '../components/TopBar';
import { useServices, useSnapshot } from '../hooks';
import { seriesShortName } from '../model/format';
import { shardShelf } from '../model/park';
import './park.css';

/** 碎片换卡：还没有的普通款、稀有款日常版，自己挑（0.4.0 设计文档 §3.3） */
export function ShardScreen() {
  const { store, haptics } = useServices();
  const { game } = useSnapshot();
  const shelf = shardShelf(game);
  const [picked, setPicked] = useState<string | null>(null);
  const current = shelf.find(x => x.series.id === picked) ?? shelf[0];
  const { exchange, perDay } = PARK.shards;
  const enough = game.park.shards >= exchange;

  const swap = async (styleId: string, name: string) => {
    if (!(await store.confirm(`换「${name}」？`, `用掉 ${exchange} 片碎片，得到一张日常版。`, '换这张'))) return;
    const r = await store.dispatch({ type: 'exchangeShards', styleId });
    if (!r.ok) return;
    if (game.settings.haptics) haptics.impact('medium');
    store.toast(`换到了「${name}」`);
  };

  return (
    <section class="mz-screen" data-screen="shards">
      <TopBar title="碎片换卡" onBack={() => store.go({ name: 'park' })} />
      <div class="mz-scroll">
        <div class="mz-shard-have">
          <b>{game.park.shards}</b>
          <p>
            {enough ? '够换一张了，挑一款吧' : `再攒 ${exchange - game.park.shards} 片就能换一张`}
            <small>赢一局小游戏 1 片，三星 2 片，每天最多 {perDay} 片</small>
          </p>
        </div>
        {current ? (
          <>
            <div class="mz-series" role="tablist">
              {shelf.map(({ series, styles }) => (
                <button
                  key={series.id}
                  role="tab"
                  aria-selected={series.id === current.series.id}
                  class={series.id === current.series.id ? 'on' : ''}
                  style={{ '--c': series.color }}
                  onClick={() => setPicked(series.id)}
                >
                  {seriesShortName(series)} {styles.length}
                </button>
              ))}
            </div>
            <div class="mz-shard-grid">
              {current.styles.map(style => (
                <button key={style.id} data-style={style.id} disabled={!enough} onClick={() => void swap(style.id, style.name)}>
                  <CardView face={{ kind: 'card', styleId: style.id, variant: 'daily' }} width="100%" effects={false} />
                  <span>{styleNoLabel(style)} {style.name}</span>
                </button>
              ))}
            </div>
          </>
        ) : (
          <p class="mz-soon">开放的系列都集齐了，等下一个系列解锁再来</p>
        )}
      </div>
    </section>
  );
}
