/**
 * 사진을 자르지 않고 대체로 순서대로, 크기가 다양한 사진들이 빈틈없이 맞물리는 모자이크를 만든다.
 *
 * 연속한 사진 몇 장을 한 묶음으로 삼아 아래 모양 가운데 하나로 놓는다. 묶음의 너비는 늘 전체 너비와 같다.
 * 사진의 비율과 간격이 정해져 있으므로 모든 위치와 크기는 전체 너비 W에 대한 일차식 a·W + b가 되고,
 * 너비가 얼마든 가장자리와 간격이 정확히 맞는다.
 */
export type Line = readonly [a: number, b: number];
export interface Tile {
  x: Line;
  y: Line;
  width: Line;
}
/** 숫자는 묶음 안에서 몇 번째 사진인지, 배열은 늘어놓은 것이다. 바깥 배열은 가로로, 그 안은 세로로, 다시 그 안은 가로로 놓는다. */
type Shape = number | Shape[];

/** 전체 너비(100cqw)에 대한 일차식을 CSS로 옮긴다. */
export const css = ([a, b]: Line) => `calc(${+(a * 100).toFixed(4)}cqw + ${+b.toFixed(3)}px)`;
export const gap = 10;
/** 크기를 따질 때 기준으로 삼는 전체 너비 */
const full = 1200;

const shapes: Shape[][] = [
  [0],
  [0, 1],
  [0, 1, 2],
  [0, 1, 2, 3],
  [0, [1, 2]],
  [[0, 1], 2],
  [0, [1, 2, 3]],
  [[0, 1, 2], 3],
  [0, 1, [2, 3]],
  [[0, 1], 2, 3],
  [0, [1, 2], 3],
  [
    [0, 1],
    [2, 3],
  ],
  [0, [1, [2, 3]]],
  [0, [[1, 2], 3]],
  [[0, [1, 2]], 3],
  [[[0, 1], 2], 3],
  [[0, 1], 2, [3, 4]],
  [0, [1, 2], [3, 4]],
  [[0, 1], [2, 3], 4],
  [
    [0, 1],
    [2, 3, 4],
  ],
  [
    [0, 1, 2],
    [3, 4],
  ],
  [
    0,
    [
      [1, 2],
      [3, 4],
    ],
  ],
  [
    [
      [0, 1],
      [2, 3],
    ],
    4,
  ],
  [0, [1, [2, 3, 4]]],
  [[[0, 1, 2], 3], 4],
  // 같은 비율이 되풀이되면 바둑판처럼 보이므로 두 번째 짝의 순서를 뒤집은 모양도 둔다.
  [
    [0, 1],
    [3, 2],
  ],
  [[0, 1], [3, 2], 4],
  [0, [1, 2], [4, 3]],
  [[0, 1], 2, [4, 3]],
  [
    0,
    [
      [1, 2],
      [4, 3],
    ],
  ],
  [
    [
      [0, 1],
      [3, 2],
    ],
    4,
  ],
];
const count = (shape: Shape): number =>
  typeof shape === 'number' ? 1 : shape.reduce<number>((sum, each) => sum + count(each), 0);
const at = ([a, b]: Line, width = full) => a * width + b;
const plus = (p: Line, q: Line): Line => [p[0] + q[0], p[1] + q[1]];
const of = ([a, b]: Line, inner: Line): Line => [a * inner[0], a * inner[1] + b];

/** 너비가 w일 때의 높이를 w에 대한 일차식으로 구한다. */
function height(shape: Shape, ratios: number[], across = true): Line {
  if (typeof shape === 'number') return [1 / ratios[shape], 0];
  const parts = shape.map((each) => height(each, ratios, !across));
  const gaps = gap * (parts.length - 1);
  if (!across) return parts.reduce(plus, [0, gaps]);
  // 가로로 놓은 것들은 높이 h가 같고 너비 (h - b) / a의 합이 w - gaps이다.
  const a = 1 / parts.reduce((sum, part) => sum + 1 / part[0], 0);
  return [a, a * (parts.reduce((sum, part) => sum + part[1] / part[0], 0) - gaps)];
}
/** tiles[사진 번호]에 자리를 적는다. */
function place(
  shape: Shape,
  ratios: number[],
  x: Line = [0, 0],
  y: Line = [0, 0],
  width: Line = [1, 0],
  across = true,
  tiles: Tile[] = [],
) {
  if (typeof shape === 'number') {
    tiles[shape] = { x, y, width };
    return tiles;
  }
  const tall = of(height(shape, ratios, across), width);
  for (const each of shape) {
    const line = height(each, ratios, !across);
    const wide: Line = across ? [tall[0] / line[0], (tall[1] - line[1]) / line[0]] : width;
    place(each, ratios, x, y, wide, !across, tiles);
    if (across) x = plus(x, plus(wide, [0, gap]));
    else y = plus(y, plus(of(line, width), [0, gap]));
  }
  return tiles;
}

/** 두 선이 이만큼 가까우면 한 줄로 이어져 보인다. */
const near = (a: number, b: number) => Math.abs(a - b) < 30;
/** 가로와 세로 틈이 십자로 만나는 곳의 수와, 위아래 가장자리에 닿는 세로 틈의 자리 */
function seams(tiles: Tile[], ratios: number[], tall: number) {
  const boxes = tiles.map(({ x, y, width }, i) => {
    const [left, top, w] = [at(x), at(y), at(width)];
    return { left, top, right: left + w, bottom: top + w / ratios[i] };
  });
  const inner = boxes.filter(({ right }) => right < full - 1);
  const crosses = inner.filter(
    (a) =>
      a.bottom < tall - 1 &&
      boxes.some((b) => near(b.left, a.right + gap) && near(b.bottom, a.bottom)) &&
      inner.some((b) => near(b.top, a.bottom + gap) && near(b.right, a.right)),
  ).length;
  return {
    crosses,
    top: inner.filter((a) => a.top < 1).map((a) => a.right),
    bottom: inner.filter((a) => a.bottom > tall - 1).map((a) => a.right),
  };
}

/** 0에 가까울수록 좋은 묶음이다. */
function cost(tiles: Tile[], ratios: number[], tall: number) {
  const sizes = tiles.map(({ width }, i) => {
    const w = at(width);
    return { w, h: w / ratios[i], area: (w * w) / ratios[i] };
  });
  const areas = sizes.map(({ area }) => area);
  const mean = areas.reduce((sum, area) => sum + area, 0) / areas.length;
  // 평균 크기는 비슷하게 유지하면서, 한 묶음 안에서는 큰 사진과 작은 사진의 넓이가 세 배쯤 차이 나게 한다.
  let sum = Math.log(mean / 140_000) ** 2;
  sum += Math.max(0, 1.1 - Math.log(Math.max(...areas) / Math.min(...areas))) ** 2;
  // 너무 작거나 큰 사진은 피한다.
  for (const { w, h, area } of sizes) {
    sum += Math.max(0, Math.log(200 / Math.min(w, h))) * 8;
    sum += Math.max(0, Math.log(area / 400_000)) * 8;
  }
  return sum + Math.max(0, Math.log(tall / 700)) * 8;
}

export function mosaic(ratios: number[]): { tiles: Tile[]; height: Line } {
  // best[end][last]: 앞의 end장을 놓고 마지막 묶음이 shapes[last]인 가장 좋은 방법
  type Step = { cost: number; from: number; before: number; bottom: number[] };
  const best: Step[][] = Array.from({ length: ratios.length + 1 }, () => []);
  best[0][-1] = { cost: 0, from: 0, before: -1, bottom: [] };
  for (let from = 0; from < ratios.length; from++) {
    const states = Object.entries(best[from]);
    if (!states.length) continue;
    for (const [k, shape] of shapes.entries()) {
      const size = count(shape);
      const end = from + size;
      if (end > ratios.length) continue;
      const some = ratios.slice(from, end);
      const tall = at(height(shape, some));
      const spots = place(shape, some);
      const here = cost(spots, some, tall);
      const { crosses, top, bottom } = seams(spots, some, tall);
      for (const [key, state] of states) {
        const before = Number(key);
        // 같은 모양을 잇달아 쓰지 않는다. 한 칸 건너 되풀이하는 것도 조금 꺼린다.
        const again = before === k ? 1 : state.before === k ? 0.3 : 0;
        const joined = top.filter((x) => state.bottom.some((other) => near(x, other))).length;
        const total = state.cost + (here + again) * size + (crosses + joined) * 4;
        if (total < (best[end][k]?.cost ?? Infinity))
          best[end][k] = { cost: total, from, before, bottom };
      }
    }
  }
  const steps: { shape: Shape[]; from: number; end: number }[] = [];
  let end = ratios.length;
  let last = best[end].reduce(
    (low, step, k) => (step.cost < (best[end][low]?.cost ?? Infinity) ? k : low),
    -1,
  );
  while (end > 0) {
    const { from, before } = best[end][last];
    steps.unshift({ shape: shapes[last], from, end });
    [end, last] = [from, before];
  }
  const tiles: Tile[] = [];
  let y: Line = [0, 0];
  for (const { shape, from, end } of steps) {
    const some = ratios.slice(from, end);
    if (from) y = plus(y, [0, gap]);
    tiles.push(...place(shape, some, [0, 0], y));
    y = plus(y, height(shape, some));
  }
  return { tiles, height: y };
}
