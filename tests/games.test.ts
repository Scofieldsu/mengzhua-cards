import { readFileSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LEVEL_COUNT } from '../src/config/park';
import { PETS } from '../src/content';
import * as catchGame from '../src/games/catch/logic';
import { playDefenseBot } from '../src/games/defense/bot';
import { DEFENSE_LEVELS, GUARD_DEBUT, MOUSE_DEBUT } from '../src/games/defense/levels';
import * as defense from '../src/games/defense/logic';
import { COLS, MAPS, ROWS, pathCells, pointAt, routeLength } from '../src/games/defense/maps';
import { DUEL_LEVELS } from '../src/games/duel/levels';
import * as duel from '../src/games/duel/logic';
import { BREED_SKILLS, cardPower, elementFactor, teamBonus, type Recruit } from '../src/games/duel/roster';
import { MATCH3_LEVELS, match3Level, NEW_THINGS } from '../src/games/match3/levels';
import * as match3 from '../src/games/match3/logic';
import * as memory from '../src/games/memory/logic';
import * as merge from '../src/games/merge/logic';
import { roll, shuffled, starsFor, type Seeded } from '../src/games/random';

describe('小游戏的随机数', () => {
  it('种子一样结果一样，均匀落在 0 到 1；洗牌不丢不多', () => {
    const a: Seeded = { rng: 5 };
    const b: Seeded = { rng: 5 };
    const list = Array.from({ length: 2000 }, () => roll(a));
    expect(list).toEqual(Array.from({ length: 2000 }, () => roll(b)));
    expect(list.every(x => x >= 0 && x < 1)).toBe(true);
    expect(list.reduce((x, y) => x + y, 0) / list.length).toBeCloseTo(0.5, 1);
    expect(shuffled(a, [1, 2, 3, 4, 5]).sort()).toEqual([1, 2, 3, 4, 5]);
    expect([0, 10, 20, 30].map(s => starsFor(s, [10, 20, 30]))).toEqual([0, 1, 2, 3]);
  });

  it('规则文件不碰界面、存档和时钟，也不用 Math.random', () => {
    const files = readdirSync('src/games', { recursive: true }).map(f => `src/games/${f}`).filter(f => f.endsWith('.ts') && statSync(f).isFile());
    expect(files.length).toBeGreaterThan(10);
    for (const f of files) {
      const code = readFileSync(f, 'utf8');
      for (const [, from] of code.matchAll(/from '([^']+)'/g)) expect(from, f).toMatch(/^(\.\/|\.\.\/(random|\.\.\/(content|config)))/);
      expect(code, f).not.toMatch(/Math\.random|Date\.now|performance\.|document\.|window\./);
    }
  });
});

describe('合成大萌宠', () => {
  /** 自动玩家每隔 every 秒放一只，最多玩 seconds 秒 */
  function play(seed: number, every = 0.7, seconds = 600): merge.MergeState {
    const s = merge.createMerge(seed);
    let next = 0;
    while (!s.ended && s.time < seconds) {
      if (s.time >= next && s.wait === 0) {
        merge.aimAt(s, merge.botAim(s));
        merge.drop(s);
        next = s.time + every;
      }
      merge.stepMerge(s);
      s.events = [];
    }
    return s;
  }

  it('两只一样的合成大一号，得分；刚放下要等一会儿才能放下一只', () => {
    const s = merge.createMerge(1);
    s.hold = 0;
    s.next = 0;
    merge.aimAt(s, 100);
    expect(merge.drop(s)).toBe(true);
    expect(merge.drop(s)).toBe(false);
    for (let i = 0; i < 60; i++) merge.stepMerge(s);
    merge.aimAt(s, 100);
    expect(merge.drop(s)).toBe(true);
    for (let i = 0; i < 90; i++) merge.stepMerge(s);
    expect(s.bodies.map(b => b.tier)).toEqual([1]);
    expect(s.score).toBe(3);
    expect(s.events).toMatchObject([{ tier: 1, points: 3, combo: 1 }]);
  });

  it('两只大熊猫碰到一起升天，另外给 120 分', () => {
    const s = merge.createMerge(2);
    const top = merge.TIERS.length - 1;
    const { r } = merge.TIERS[top]!;
    for (const x of [100, 260]) s.bodies.push({ id: s.nextId++, tier: top, x, y: 380, vx: x < 180 ? 200 : -200, vy: 0, a: 0, r, age: 1 });
    for (let i = 0; i < 60 && s.score === 0; i++) merge.stepMerge(s);
    expect(s.score).toBe(120);
    expect(s.bodies).toEqual([]);
    expect(s.events[0]!.tier).toBe(-1);
  });

  it('全程不出边界、不穿到地板下、数字不坏；一直乱放会堆过线结束', () => {
    const s = merge.createMerge(3);
    while (!s.ended && s.time < 300) {
      if (s.wait === 0) {
        merge.aimAt(s, (s.drops * 97) % 360);
        merge.drop(s);
      }
      merge.stepMerge(s);
      for (const b of s.bodies) {
        expect(Number.isFinite(b.x + b.y + b.vx + b.vy)).toBe(true);
        expect(b.x).toBeGreaterThanOrEqual(b.r - 0.01);
        expect(b.x).toBeLessThanOrEqual(merge.FIELD.w - b.r + 0.01);
        expect(b.y).toBeLessThanOrEqual(merge.FIELD.h - b.r + 0.01);
      }
    }
    expect(s.ended).toBe(true);
    expect(merge.drop(s)).toBe(false);
  });

  it('种子和操作一样，结果一样；认真放能拿到星', () => {
    expect(play(11)).toEqual(play(11));
    const stars = [21, 22, 23, 24].map(seed => merge.mergeStars(play(seed).score));
    expect(Math.min(...stars)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...stars)).toBeGreaterThanOrEqual(2);
  });
});

describe('接零食大作战', () => {
  const play = (seed: number, skill: number) => {
    const s = catchGame.createCatch(seed);
    while (!s.ended) {
      catchGame.moveTo(s, catchGame.botTarget(s, skill));
      catchGame.stepCatch(s);
    }
    return s;
  };
  const put = (s: catchGame.CatchState, kind: catchGame.ItemKind) =>
    s.items.push({ id: s.nextId++, kind, x: s.x, y: catchGame.FIELD.petY, v: 0, spin: 0 });

  it('连着接 10 个进狂欢，得分翻倍；辣椒扣 3 秒、断连击，闹钟让人变慢', () => {
    const s = catchGame.createCatch(1);
    for (let i = 0; i < 10; i++) {
      put(s, 'fish');
      catchGame.stepCatch(s);
    }
    expect(s.score).toBe(100);
    expect(s.fever).toBe(catchGame.FEVER_SECONDS);
    put(s, 'fish');
    catchGame.stepCatch(s);
    expect(s.score).toBe(120);
    const t = catchGame.createCatch(1);
    t.combo = 6;
    put(t, 'chili');
    catchGame.stepCatch(t);
    expect(t.combo).toBe(0);
    expect(t.left).toBeCloseTo(57 - catchGame.STEP);
    put(t, 'clock');
    catchGame.stepCatch(t);
    expect(t.slow).toBeGreaterThan(1);
  });

  it('站着不动拿不到一颗星；反应慢的能过，认真接有两星以上；一局不超过 60 秒', () => {
    const idle = catchGame.createCatch(5);
    while (!idle.ended) catchGame.stepCatch(idle);
    expect(catchGame.catchStars(idle.score)).toBe(0);
    for (const seed of [1, 2, 3, 4]) {
      const good = play(seed, 1);
      expect(good.played).toBeLessThanOrEqual(60 + 0.1);
      expect(catchGame.catchStars(good.score), String(seed)).toBeGreaterThanOrEqual(2);
    }
    expect(play(9, 1)).toEqual(play(9, 1));
  });
});

describe('爪爪消消乐', () => {
  it('100 关都有目标、步数在 12 到 45 之间；新花样按关卡出现', () => {
    expect(MATCH3_LEVELS).toHaveLength(LEVEL_COUNT.match3);
    MATCH3_LEVELS.forEach((l, i) => {
      const n = `第 ${i + 1} 关`;
      expect(l.map, n).toHaveLength(8);
      expect(l.map.every(row => /^[.#12xXco]{8}$/.test(row)), n).toBe(true);
      expect(l.goals.length, n).toBeGreaterThan(0);
      expect(l.goals.every(g => g.target > 0), n).toBe(true);
      expect(l.moves, n).toBeGreaterThanOrEqual(12);
      expect(l.moves, n).toBeLessThanOrEqual(45);
      const s = match3.createMatch3(l, i);
      // 目标里的冰和箱子不能比棋盘上的多，不然永远做不完
      for (const g of l.goals) {
        if (g.kind === 'ice') expect(s.cells.filter(c => c.ice > 0).length, n).toBeGreaterThanOrEqual(g.target);
        if (g.kind === 'crate') expect(s.cells.filter(c => c.crate > 0).length, n).toBeGreaterThanOrEqual(g.target);
        if (g.kind === 'collect') expect(g.color, n).toBeLessThan(l.colors);
      }
    });
    expect(Object.keys(NEW_THINGS).length).toBeGreaterThan(4);
  });

  it('换不成会弹回来，不扣步数；换成了扣一步、没有留下三连、空格都补上', () => {
    const s = match3.createMatch3(match3Level(1), 7);
    const good = match3.findMoves(s);
    expect(good.length).toBeGreaterThan(0);
    let bad: [number, number] | null = null;
    for (let i = 0; i < 63 && !bad; i++) if (i % 8 < 7 && !match3.canSwap(s, i, i + 1)) bad = [i, i + 1];
    const { moves } = s;
    expect(match3.playMove(s, ...bad!)).toMatchObject([{ t: 'swap', ok: false }]);
    expect(match3.playMove(s, 0, 9)).toEqual([]);
    expect(s.moves).toBe(moves);
    const steps = match3.playMove(s, ...good[0]!);
    expect(steps[0]).toMatchObject({ t: 'swap', ok: true });
    expect(steps[1]!.t).toBe('clear');
    expect(steps[2]!.t).toBe('fall');
    expect(s.moves).toBe(moves - 1);
    expect(s.cells.every(c => c.hole || c.crate > 0 || c.p)).toBe(true);
    expect(new Set(s.cells.flatMap(c => (c.p ? [c.p.id] : []))).size).toBe(s.cells.filter(c => c.p).length);
  });

  /** 按字母摆一个棋盘：a–f 是六种图案 */
  function board(rows: string[], moves = 9): match3.Match3State {
    const s = match3.createMatch3({ colors: 6, moves, goals: [{ kind: 'score', target: 1e6 }], map: Array(8).fill('........') }, 1);
    rows.join('').split('').forEach((ch, i) => (s.cells[i]!.p = { id: 1000 + i, c: ch.charCodeAt(0) - 97, s: 0 }));
    return s;
  }
  const QUIET = ['abcdefab', 'cdefabcd', 'efabcdef', 'abcdefab', 'cdefabcd', 'efabcdef', 'abcdefab', 'cdefabcd'];
  const withRow = (r: number, text: string, r2: number, text2: string) => QUIET.map((row, i) => (i === r ? text : i === r2 ? text2 : row));

  it('四连出一行的，五连出彩球；彩球换谁就消光谁', () => {
    const four = board(withRow(3, 'aabafcde', 4, 'cdafebcd'));
    match3.playMove(four, 26, 34);
    expect(four.cells.some(c => c.p?.s === 1)).toBe(true);
    const five = board(withRow(3, 'aabaafcd', 4, 'cdafebcd'));
    match3.playMove(five, 26, 34);
    const ball = five.cells.findIndex(c => c.p?.s === 4);
    expect(ball).toBeGreaterThanOrEqual(0);
    const other = match3.neighbours(ball).find(i => five.cells[i]!.p && five.cells[i]!.p!.s === 0)!;
    const steps = match3.playMove(five, ball, other);
    const clear = steps.find(x => x.t === 'clear');
    expect(clear?.t === 'clear' && clear.beams[0]!.kind).toBe('rainbow');
  });

  it('自动玩家能过每一关；同样的种子和走法结果一样', () => {
    for (let n = 1; n <= LEVEL_COUNT.match3; n++) {
      let won = 0;
      for (let seed = 1; seed <= 8 && won === 0; seed++) {
        const s = match3.createMatch3(match3Level(n), n * 31 + seed);
        while (!s.ended) match3.playMove(s, ...match3.botMove(s, 14)!);
        if (s.ended === 'won') {
          won++;
          expect(match3.match3Stars(s, match3Level(n).moves)).toBeGreaterThanOrEqual(1);
          expect(match3.match3Progress(s)).toBe(1);
        }
      }
      expect(won, `第 ${n} 关`).toBe(1);
    }
    const run = () => {
      const s = match3.createMatch3(match3Level(50), 5);
      for (let i = 0; i < 10 && !s.ended; i++) match3.playMove(s, ...match3.findMoves(s)[0]!);
      return s;
    };
    expect(run()).toEqual(run());
  }, 60_000);
});

describe('翻卡对对碰', () => {
  it('翻开两张一样就收走，不一样盖回去；翻开两张之后不能翻第三张', () => {
    const s = memory.createMemory(1, 3);
    const mate = s.cards.findIndex((c, i) => i > 0 && c.face === s.cards[0]!.face);
    const other = s.cards.findIndex((c, i) => i > 0 && c.face !== s.cards[0]!.face);
    expect(memory.flip(s, 0)).toBe('first');
    expect(memory.flip(s, 0)).toBe('ignored');
    expect(memory.flip(s, other)).toBe('miss');
    expect(memory.flip(s, mate)).toBe('ignored');
    expect(memory.settle(s)).toBeNull();
    expect(s.cards.every(c => !c.up)).toBe(true);
    memory.flip(s, 0);
    expect(memory.flip(s, mate)).toBe('match');
    expect(s).toMatchObject({ matched: 1, turns: 2, misses: 1 });
  });

  it('偷看：翻开一张之后也能用，翻错两张还亮着时不能用，用完就没了', () => {
    const s = memory.createMemory(8, 3);
    expect(s.peeks).toBe(1);
    const other = s.cards.findIndex((c, i) => i > 0 && c.face !== s.cards[0]!.face);
    memory.flip(s, 0);
    memory.flip(s, other);
    expect(memory.usePeek(s)).toBe(false);
    memory.settle(s);
    memory.flip(s, 0);
    expect(memory.usePeek(s)).toBe(true);
    expect(memory.usePeek(s)).toBe(false);
  });

  it('会换位置的关：每翻错几次换两张，牌不多不少', () => {
    const s = memory.createMemory(12, 9);
    const every = s.level.swapEvery;
    expect(every).toBeGreaterThan(0);
    const before = s.cards.map(c => c.id);
    let swapped: [number, number] | null = null;
    while (s.misses < every) {
      const a = s.cards.findIndex(c => !c.gone);
      const b = s.cards.findIndex((c, i) => i > a && !c.gone && c.face !== s.cards[a]!.face);
      memory.flip(s, a);
      memory.flip(s, b);
      swapped = memory.settle(s);
    }
    expect(swapped).not.toBeNull();
    expect(s.cards.map(c => c.id)).not.toEqual(before);
    expect(s.cards.map(c => c.id).sort((a, b) => a - b)).toEqual(before.sort((a, b) => a - b));
  });

  it('30 关：记性一般的也能过，记性好的拿三星；次数用完算输', () => {
    expect(memory.MEMORY_LEVELS).toHaveLength(LEVEL_COUNT.memory);
    let casual = 0;
    for (let n = 1; n <= LEVEL_COUNT.memory; n++) {
      const good = memory.playMemoryBot(n, n * 7, 1);
      expect(good.ended, `第 ${n} 关`).toBe('won');
      expect(memory.memoryStars(good), `第 ${n} 关`).toBeGreaterThanOrEqual(2);
      const s = memory.playMemoryBot(n, n * 7, 0.6);
      if (s.ended === 'won') casual++;
    }
    expect(casual).toBeGreaterThanOrEqual(28);
    const s = memory.createMemory(1, 1);
    const other = s.cards.findIndex((c, i) => i > 0 && c.face !== s.cards[0]!.face);
    while (!s.ended) {
      memory.flip(s, 0);
      memory.flip(s, other);
      memory.settle(s);
    }
    expect(s.ended).toBe('lost');
    expect(memory.memoryStars(s)).toBe(0);
  });
});

describe('萌宠小队', () => {
  const recruit = (breed: Recruit['breed'], seriesId = breed as string, power = 1): Recruit => ({ breed, seriesId, power });
  const plain = [recruit('orange'), recruit('rabbit'), recruit('penguin')];

  it('每种动物都有属性和技能；克制是一个圈', () => {
    for (const p of PETS) expect(BREED_SKILLS[p.breed], p.breed).toBeDefined();
    expect([elementFactor('soft', 'lively'), elementFactor('lively', 'smart'), elementFactor('smart', 'soft')]).toEqual([1.5, 1.5, 1.5]);
    expect(elementFactor('lively', 'soft')).toBe(0.75);
    expect(elementFactor('soft', 'soft')).toBe(1);
    expect(cardPower('n', 'daily')).toBe(1);
    expect(cardPower('sp', 'tr_one')).toBeGreaterThan(cardPower('sp', 'daily'));
  });

  it('队伍加成：同系列、同属性、三种属性', () => {
    expect(teamBonus([recruit('orange', 'a'), recruit('orange', 'a'), recruit('orange', 'a')])).toBe('series');
    expect(teamBonus([recruit('orange'), recruit('lihua'), recruit('corgi')])).toBe('element');
    expect(teamBonus(plain)).toBe('mixed');
    expect(duel.createDuel(1, plain, 1).points).toBe(4);
    expect(teamBonus([recruit('orange'), recruit('lihua'), recruit('rabbit')])).toBeNull();
  });

  it('同一只再动一次多花 1 点；点数不够做不了；技能用过要歇', () => {
    const s = duel.createDuel(1, plain, 1);
    s.points = 6;
    expect(duel.actionCost(s, 0, 'attack')).toBe(1);
    expect(duel.act(s, { who: 0, kind: 'skill', target: 0 })).not.toBeNull();
    expect(s.points).toBe(4);
    expect(duel.actionCost(s, 0, 'attack')).toBe(2);
    expect(duel.canAct(s, { who: 0, kind: 'skill', target: 0 })).toBe(false);
    s.points = 1;
    expect(duel.act(s, { who: 0, kind: 'guard' })).toBeNull();
    expect(duel.act(s, { who: 1, kind: 'guard' })).not.toBeNull();
  });

  it('敌人照着亮出来的打算做；有伙伴挡着时由它接，少掉六成血', () => {
    const open = duel.createDuel(5, plain, 4);
    const guarded = duel.cloneDuel(open);
    const hits = (events: duel.DuelEvent[]) => events.filter(e => e.kind === 'hit' && e.to.side === 'pet');
    const told = open.foes.filter(f => f.intent && ['hit', 'heavy', 'tangle'].includes(f.intent.move));
    const first = duel.endTurn(open);
    expect(hits(first).length).toBeGreaterThanOrEqual(told.length);
    duel.act(guarded, { who: 1, kind: 'guard' });
    const second = hits(duel.endTurn(guarded));
    expect(second.every(e => e.kind === 'hit' && e.to.index === 1)).toBe(true);
    const lost = (s: duel.DuelState) => s.pets.reduce((n, p) => n + p.maxHp - p.hp, 0);
    expect(lost(guarded)).toBeLessThan(lost(open));
  });

  it('40 关：全是普通卡、随便组的队伍，认真打每一关都赢过；每十关一个首领', () => {
    expect(DUEL_LEVELS).toHaveLength(LEVEL_COUNT.duel);
    for (let n = 1; n <= LEVEL_COUNT.duel; n++) {
      expect(DUEL_LEVELS[n - 1]!.foes.some(f => f.boss), `第 ${n} 关`).toBe(n % 10 === 0);
      let won = false;
      for (let g = 0; g < 6 && !won; g++) {
        const team = shuffled({ rng: n * 77 + g }, PETS).slice(0, 3).map(p => recruit(p.breed, p.seriesId));
        const s = duel.playDuelBot(n, team, n * 13 + g);
        expect(s.turn).toBeLessThanOrEqual(duel.BASE.maxTurns + 1);
        won = s.ended === 'won' && duel.duelStars(s) >= 1 && duel.duelProgress(s) === 1;
      }
      expect(won, `第 ${n} 关`).toBe(true);
    }
  }, 60_000);

  it('一直不动会输，不会没完没了', () => {
    const s = duel.createDuel(3, plain, 2);
    for (let i = 0; i < 30 && !s.ended; i++) duel.endTurn(s);
    expect(s.ended).toBe('lost');
    expect(duel.duelStars(s)).toBe(0);
  });
});

describe('守护小鱼干', () => {
  it('六张地图的路都连着、不出界、终点前不断', () => {
    expect(MAPS).toHaveLength(6);
    MAPS.forEach((_, m) => {
      const cells = pathCells(m);
      expect(cells.size, String(m)).toBeGreaterThan(20);
      expect(COLS * ROWS - cells.size, String(m)).toBeGreaterThan(30);
      let last = pointAt(m, 0);
      for (let at = 0.1; at < routeLength(m); at += 0.1) {
        const p = pointAt(m, at);
        expect(Math.hypot(p.x - last.x, p.y - last.y)).toBeLessThan(0.15);
        last = p;
      }
    });
  });

  it('不能放在路上、叠着放、没钱放；升级要币；两波之间收回全退，打的时候退七成', () => {
    const s = defense.createDefense(1, 1);
    const onRoad = [...pathCells(s.level.map)][3]!;
    expect(defense.place(s, 'orange', onRoad % COLS, Math.floor(onRoad / COLS))).toBeNull();
    const free = Array.from({ length: COLS * ROWS }, (_, i) => i).filter(i => !pathCells(s.level.map).has(i));
    const [a, b] = free.map(i => [i % COLS, Math.floor(i / COLS)] as const);
    s.coins = 100;
    const g = defense.place(s, 'orange', ...a!)!;
    expect(defense.place(s, 'orange', ...a!)).toBeNull();
    expect(defense.upgrade(s, g.id)).toBe(true);
    expect(s.coins).toBe(5);
    expect(defense.place(s, 'orange', ...b!)).toBeNull();
    expect(defense.place(s, 'capybara', ...b!)).toBeNull();
    defense.startWave(s);
    expect(defense.refundOf(s, g)).toBe(66);
    s.running = false;
    expect(defense.recall(s, g.id)).toBe(true);
    expect(s.coins).toBe(100);
  });

  it('一只都不放：小鱼干被偷光，算输', () => {
    const s = defense.createDefense(3, 1);
    for (let i = 0; i < 30 * 600 && !s.ended; i++) {
      if (!s.running) defense.startWave(s);
      defense.stepDefense(s);
    }
    expect(s).toMatchObject({ ended: 'lost', fish: 0 });
    expect(defense.defenseStars(s)).toBe(0);
  });

  it('30 关：随手放的和认真放的都守得住；新伙伴和新老鼠按关卡出现', () => {
    expect(DEFENSE_LEVELS).toHaveLength(LEVEL_COUNT.defense);
    for (let n = 1; n <= LEVEL_COUNT.defense; n++) {
      const l = DEFENSE_LEVELS[n - 1]!;
      expect(l.guards, `第 ${n} 关`).toEqual(GUARD_DEBUT.filter(([from]) => from <= n).map(([, id]) => id));
      for (const g of l.waves.flat()) expect(MOUSE_DEBUT.find(([, id]) => id === g.kind)![0], `第 ${n} 关`).toBeLessThanOrEqual(n);
      for (const skill of [1, 0.5]) {
        let won = false;
        for (let seed = 1; seed <= 4 && !won; seed++) won = playDefenseBot(n, seed, skill).ended === 'won';
        expect(won, `第 ${n} 关，水平 ${skill}`).toBe(true);
      }
    }
    expect(playDefenseBot(9, 2)).toEqual(playDefenseBot(9, 2));
  }, 60_000);
});
