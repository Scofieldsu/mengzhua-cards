import { getSeries, seriesOfAnimal } from '../../content';
import type { Series } from '../../content/types';
import { isSeriesOpen } from '../../engine/collection';
import { useServices, useSnapshot } from '../hooks';
import { seriesShortName } from '../model/format';

interface Props {
  animalId?: string;
  /** 标签角上的小字（第 6 阶段的 Q 版系列传「Q版」） */
  badgeOf?: (series: Series) => string | null;
}

/** 系列标签行：横向滑动，按 7 个以上系列设计；开盒页和图鉴共用选中的系列 */
export function SeriesTabs({ animalId, badgeOf }: Props) {
  const { store } = useServices();
  const { seriesId, game } = useSnapshot();
  const selectedAnimal = animalId ?? getSeries(seriesId)?.animalId ?? 'cat';
  return (
    <div class="mz-series" role="tablist" aria-label="系列">
      {seriesOfAnimal(selectedAnimal).map(s => {
        const badge = badgeOf?.(s);
        const locked = !isSeriesOpen(game, s);
        return (
          <button
            key={s.id}
            role="tab"
            aria-selected={s.id === seriesId}
            class={s.id === seriesId ? 'on' : locked ? 'locked' : ''}
            aria-disabled={locked || undefined}
            style={{ '--c': s.color }}
            data-series={s.id}
            onClick={() => (locked ? store.toast(`乐园升到 ${s.parkLevel} 级解锁「${seriesShortName(s)}」，去玩小游戏攒经验`) : store.selectSeries(s.id))}
          >
            {locked && <span class="lock" aria-hidden="true">🔒</span>}
            {seriesShortName(s)}
            {badge && <span class="badge">{badge}</span>}
          </button>
        );
      })}
    </div>
  );
}
