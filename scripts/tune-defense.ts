/**
 * 守护小鱼干定难度：让自动玩家守每一关，按剩下几条小鱼干调老鼠的血量。
 * 用法：node scripts/tune-defense.ts
 * 结果写进 src/games/defense/tuned.json，每关一个血量倍数
 */
import { existsSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const FILE = 'src/games/defense/tuned.json';
const GAMES = 6;
if (!existsSync(FILE)) writeFileSync(FILE, `${JSON.stringify(Array(30).fill(1))}\n`);

const server = await createServer({ configFile: false, logLevel: 'error', server: { middlewareMode: true }, optimizeDeps: { noDiscovery: true } });
const { playDefenseBot } = await server.ssrLoadModule('/src/games/defense/bot.ts') as typeof import('../src/games/defense/bot.ts');
const { planDefense } = await server.ssrLoadModule('/src/games/defense/levels.ts') as typeof import('../src/games/defense/levels.ts');

function play(n: number, hp: number, skill: number) {
  let fish = 0;
  let won = 0;
  for (let g = 0; g < GAMES; g++) {
    const s = playDefenseBot(n, n * 100 + g, skill, { ...planDefense(n), hp });
    fish += s.fish;
    if (s.ended === 'won') won += 1;
  }
  return { fish: fish / GAMES, won: won / GAMES };
}

const table: number[] = [];
for (let n = 1; n <= 30; n++) {
  /** 不太会玩的自动玩家（经常挑错地方）刚好还能守住的血量，再按关卡打折：前面宽松，后面吃紧 */
  let lo = 0.3;
  let hi = 6;
  for (let i = 0; i < 8; i++) {
    const mid = (lo + hi) / 2;
    if (play(n, mid, 0.4).fish >= 5) lo = mid;
    else hi = mid;
  }
  const ease = 0.68 + (0.27 * (n - 1)) / 29;
  const hp = Math.round(lo * ease * 100) / 100;
  table.push(hp);
  const casual = play(n, hp, 0.4);
  const best = play(n, hp, 1);
  console.log(`第 ${n} 关 图 ${planDefense(n).map + 1} ${planDefense(n).waves.map(w => w.map(g => `${g.kind}×${g.count}`).join('+')).join(' | ')}  极限 ×${lo.toFixed(2)} → ×${hp}  随手守：胜 ${casual.won.toFixed(2)} 剩 ${casual.fish.toFixed(1)} 条；认真守：胜 ${best.won.toFixed(2)} 剩 ${best.fish.toFixed(1)} 条`);
}
writeFileSync(FILE, `${JSON.stringify(table)}\n`);
await server.close();
