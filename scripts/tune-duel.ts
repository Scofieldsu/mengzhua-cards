/**
 * 萌宠小队对战定难度：全用普通款日常版的队伍，让自动玩家打每一关，按胜率和倒下的只数调敌人的血量和攻击。
 * 用法：node scripts/tune-duel.ts
 * 结果写进 src/games/duel/tuned.json，每关 [血量倍数, 攻击倍数]
 */
import { existsSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const FILE = 'src/games/duel/tuned.json';
const GAMES = 24;
if (!existsSync(FILE)) writeFileSync(FILE, `${JSON.stringify(Array(40).fill([1, 1]))}\n`);

const server = await createServer({ configFile: false, logLevel: 'error', server: { middlewareMode: true }, optimizeDeps: { noDiscovery: true } });
const { playDuelBot, duelStars } = await server.ssrLoadModule('/src/games/duel/logic.ts') as typeof import('../src/games/duel/logic.ts');
const { duelFoes } = await server.ssrLoadModule('/src/games/duel/levels.ts') as typeof import('../src/games/duel/levels.ts');
const { PETS } = await server.ssrLoadModule('/src/content/index.ts') as typeof import('../src/content/index.ts');
const { shuffled } = await server.ssrLoadModule('/src/games/random.ts') as typeof import('../src/games/random.ts');

function play(n: number, scale: number, skill: number) {
  // 血量涨得快、攻击涨得慢：后面的关打得更久，而不是一下被打倒
  const spec = { foes: duelFoes(n), hp: scale, atk: Math.round((0.75 + (scale - 0.6) * 0.62) * 100) / 100 };
  let won = 0;
  let stars = 0;
  let turns = 0;
  for (let g = 0; g < GAMES; g++) {
    const team = shuffled({ rng: n * 100 + g }, PETS).slice(0, 3).map(p => ({ breed: p.breed, seriesId: p.seriesId, power: 1 }));
    const s = playDuelBot(n, team, n * 1000 + g, skill, spec);
    if (s.ended === 'won') won += 1;
    stars += duelStars(s);
    turns += s.turn;
  }
  return { won: won / GAMES, stars: stars / GAMES, turns: turns / GAMES, spec };
}

const table: number[][] = [];
for (let n = 1; n <= 40; n++) {
  /** 随便组的普通队、每五回合乱出一次招，平均拿几颗星：第一关几乎满星，最后一关 1 颗多一点 */
  const boss = n % 10 === 0;
  const want = 2.95 - 1.45 * ((n - 1) / 39) ** 0.8 - (boss ? 0.2 : 0);
  let lo = 0.5;
  let hi = 3;
  for (let i = 0; i < 7; i++) {
    const mid = (lo + hi) / 2;
    if (play(n, mid, 0.8).stars >= want) lo = mid;
    else hi = mid;
  }
  const scale = Math.round(lo * 100) / 100;
  const casual = play(n, scale, 0.8);
  const best = play(n, scale, 1);
  table.push([scale, casual.spec.atk]);
  console.log(`第 ${n} 关 ${casual.spec.foes.map(f => (f.boss ? '★' : '') + f.id).join('+')}  ×${scale}  随手打：胜 ${(casual.won * 100).toFixed(0)}% ${casual.stars.toFixed(2)} 星 ${casual.turns.toFixed(1)} 回合；认真打：胜 ${(best.won * 100).toFixed(0)}% ${best.stars.toFixed(2)} 星 ${best.turns.toFixed(1)} 回合`);
}
writeFileSync(FILE, `${JSON.stringify(table).replaceAll('],[', '],\n[')}\n`);
await server.close();
