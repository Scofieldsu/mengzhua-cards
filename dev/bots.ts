import { playDefenseBot } from '../src/games/defense/bot';
import { createDefense } from '../src/games/defense/logic';
import { COLS, ROWS, pathCells } from '../src/games/defense/maps';
import { match3Level } from '../src/games/match3/levels';
import { botMove, createMatch3, playMove } from '../src/games/match3/logic';
import { createMemory } from '../src/games/memory/logic';

/**
 * 截图测试用：小游戏的种子写在 .mzg-play 上，规则又是定死的，所以能在外面把同一局先算一遍，再照着点。
 * 只在开发页里，不进正式包
 */
export const bots = {
  /** 消消乐一路的走法：每步换哪两格、动画大约多少段 */
  match3(level: number, seed: number): { a: number; b: number; steps: number }[] {
    const s = createMatch3(match3Level(level), seed);
    const out: { a: number; b: number; steps: number }[] = [];
    while (!s.ended) {
      const m = botMove(s, 20);
      if (!m) break;
      out.push({ a: m[0], b: m[1], steps: playMove(s, m[0], m[1]).length });
    }
    return out;
  },
  /** 翻卡：每一对在哪两格 */
  memory(level: number, seed: number): [number, number][] {
    const { cards } = createMemory(level, seed);
    return cards.flatMap((c, i) => {
      const j = cards.findIndex((x, k) => k > i && x.face === c.face);
      return j < 0 ? [] : [[i, j] as [number, number]];
    });
  },
  /** 塔防：自动玩家最后把谁放在了哪、几级 */
  defense(level: number, seed: number) {
    const s = playDefenseBot(level, seed);
    return { cols: COLS, rows: ROWS, coins: createDefense(level, seed).coins, won: s.ended === 'won', road: [...pathCells(s.level.map)], guards: s.guards.map(g => ({ kind: g.kind, col: g.col, row: g.row })) };
  },
};
