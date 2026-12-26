/**
 * 给爪爪消消乐的每一关定难度：自动玩家不限步数玩很多局，太快过关就加障碍和目标，太慢就减，最后按它用的步数给步数。
 *   node scripts/tune-match3.ts
 * 改了 levels.ts 的出题方式或 logic.ts 的规则后重跑，结果写进 src/games/match3/tuned.json，每关 [步数, 多少]
 */
import { existsSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const FILE = 'src/games/match3/tuned.json';
const GAMES = 16;
if (!existsSync(FILE)) writeFileSync(FILE, `${JSON.stringify(Array(100).fill([30, 1]))}\n`);

const server = await createServer({ root: process.cwd(), configFile: false, server: { middlewareMode: true }, logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const { planLevel } = (await server.ssrLoadModule('/src/games/match3/levels.ts')) as typeof import('../src/games/match3/levels');
const { botMove, createMatch3, playMove } = (await server.ssrLoadModule('/src/games/match3/logic.ts')) as typeof import('../src/games/match3/logic');

function play(n: number, amount: number): number[] {
  const plan = planLevel(n, amount);
  const used: number[] = [];
  for (let g = 0; g < GAMES; g++) {
    const s = createMatch3({ ...plan, moves: 120 }, n * 1000 + g);
    while (!s.ended) {
      const m = botMove(s, 14);
      if (!m) break;
      playMove(s, m[0], m[1]);
    }
    used.push(120 - s.moves);
  }
  return used.sort((a, b) => a - b);
}

const table: [number, number][] = [];
for (let n = 1; n <= 100; n++) {
  const hard = (n - 1) / 99;
  /** 自动玩家的中位步数要落在这个范围里：越往后越长 */
  const lo = 9 + 7 * hard;
  const hi = 13 + 11 * hard;
  let amount = 1;
  let used = play(n, amount);
  let best = { amount, used, off: Infinity };
  for (let round = 0; round < 9; round++) {
    const middle = used[GAMES / 2]!;
    const off = middle < lo ? lo - middle : middle > hi ? middle - hi : 0;
    if (off < best.off) best = { amount, used, off };
    if (off === 0) break;
    amount = Math.round(Math.min(3, Math.max(0.3, amount * Math.min(1.4, Math.max(0.6, ((lo + hi) / 2 / middle) ** 0.7)))) * 100) / 100;
    used = play(n, amount);
  }
  // 自动玩家每步都算过，真人会漏看：前面按它较慢的一局再放宽，越往后越接近它的中位数
  const middle = best.used[GAMES / 2]!;
  const slow = best.used[Math.floor(GAMES * 0.85)]!;
  const moves = Math.min(45, Math.max(12, Math.round((slow * (1 - hard) + middle * hard) * (1.45 - 0.1 * hard)) + 2));
  table.push([moves, best.amount]);
  const passed = best.used.filter(u => u <= moves).length;
  console.log(`第 ${n} 关 ${planLevel(n, best.amount).goals.map(x => `${x.kind}${x.color ?? ''}×${x.target}`).join('、')}  机器人 ${best.used[0]}–${best.used.at(-1)}，中位 ${middle} → ${moves} 步（过 ${passed}/${GAMES}），多少 ${best.amount}`);
}
writeFileSync(FILE, `${JSON.stringify(table).replaceAll('],[', '],\n[')}\n`);
await server.close();
