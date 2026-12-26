export const COLS = 9;
export const ROWS = 11;

export interface Point {
  x: number;
  y: number;
}

/** 每张地图是一串拐点（列, 行），相邻两点在同一行或同一列。从上面进，走到最后一点的小鱼干 */
export const MAPS: readonly (readonly (readonly [number, number])[])[] = [
  [[1, 0], [1, 3], [7, 3], [7, 6], [1, 6], [1, 9], [7, 9]],
  [[4, 0], [4, 2], [1, 2], [1, 5], [7, 5], [7, 8], [4, 8], [4, 10]],
  [[7, 0], [7, 8], [4, 8], [4, 3], [1, 3], [1, 10]],
  [[0, 1], [6, 1], [6, 4], [2, 4], [2, 7], [6, 7], [6, 10]],
  [[1, 0], [1, 8], [7, 8], [7, 2], [4, 2], [4, 5]],
  [[4, 0], [4, 1], [7, 1], [7, 4], [1, 4], [1, 7], [5, 7], [5, 9], [2, 9]],
];

export const cellKey = (col: number, row: number): number => row * COLS + col;

interface Route {
  cells: ReadonlySet<number>;
  /** 每一格一个点，相邻两点距离正好 1 */
  points: Point[];
}

const routes: Route[] = MAPS.map(corners => {
  const points: Point[] = [{ x: corners[0]![0], y: corners[0]![1] }];
  for (const [x, y] of corners.slice(1)) {
    let last = points.at(-1)!;
    while (last.x !== x || last.y !== y) {
      last = { x: last.x + Math.sign(x - last.x), y: last.y + Math.sign(y - last.y) };
      points.push(last);
    }
  }
  return { points, cells: new Set(points.map(p => cellKey(p.x, p.y))) };
});

export function pathCells(map: number): ReadonlySet<number> {
  return routes[map]!.cells;
}

export function pathPoints(map: number): readonly Point[] {
  return routes[map]!.points;
}

/** 走完全程是几格 */
export function routeLength(map: number): number {
  return routes[map]!.points.length - 1;
}

/** 走了 at 格时在哪里；还没进场的在入口外面 */
export function pointAt(map: number, at: number): Point {
  const { points } = routes[map]!;
  const i = Math.min(points.length - 2, Math.max(0, Math.floor(at)));
  const a = points[i]!;
  const b = points[i + 1]!;
  const t = Math.min(1, at - i);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}
