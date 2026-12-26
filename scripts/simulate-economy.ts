/**
 * 模拟玩 30 天，看挂机和小游戏各赚多少、多久升几级、集到多少。改了 park.ts 或 economy.ts 的数值后跑一遍。
 *   node scripts/simulate-economy.ts [每天玩几局，默认 12，约半小时]
 */
import { createServer } from 'vite';

const server = await createServer({ configFile: false, logLevel: 'error', server: { middlewareMode: true }, optimizeDeps: { noDiscovery: true } });
const { simulate } = await server.ssrLoadModule('/tests/economy-sim.ts') as typeof import('../tests/economy-sim.ts');
const plays = Number(process.argv[2] ?? 12);
for (const [name, n] of [['只收币', 0], [`每天 ${plays} 局`, plays]] as const) {
  console.log(`\n${name}`);
  console.log('  天   挂机    小游戏  其他    开盒  卡（款）  集齐  乐园等级  倍率');
  for (const d of simulate({ days: 30, plays: n, seed: 7 })) {
    if (d.day <= 7 || d.day % 5 === 0) {
      console.log(`  ${String(d.day).padEnd(4)} ${String(d.idle).padEnd(7)} ${String(d.games).padEnd(7)} ${String(d.other).padEnd(7)} ${String(d.boxes).padEnd(5)} ${String(`${d.cards}（${d.styles}）`).padEnd(10)} ${String(d.sets).padEnd(5)} ${String(d.level).padEnd(9)} ${d.multiplier.toFixed(2)}`);
    }
  }
}
await server.close();
