import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gap, mosaic } from '../src/lib/mosaic.ts';

const at = ([a, b], width) => a * width + b;
const ratios = Array.from(
  { length: 40 },
  (_, i) => [3 / 2, 2 / 3, 3 / 2, 4 / 5, 16 / 9][(i * i) % 5],
);

test('사진 수와 화면 너비에 관계없이 겹치거나 빈 자리가 없다', () => {
  for (let count = 1; count <= ratios.length; count++) {
    const some = ratios.slice(0, count);
    const { tiles, height } = mosaic(some);
    assert.equal(tiles.length, count);
    for (const width of [600, 1200]) {
      // 오른쪽과 아래에 간격을 붙인 사진들은 전체를 정확히 한 번씩 덮는다.
      const boxes = tiles.map((tile, i) => {
        const [x, y, w] = [at(tile.x, width), at(tile.y, width), at(tile.width, width) + gap];
        return { x, y, w, h: (w - gap) / some[i] + gap };
      });
      const area = boxes.reduce((sum, { w, h }) => sum + w * h, 0);
      const whole = (width + gap) * (at(height, width) + gap);
      assert.ok(Math.abs(area / whole - 1) < 1e-9, `${count}장 ${width}px`);
      for (const [i, a] of boxes.entries()) {
        assert.ok(a.x > -1e-6 && a.x + a.w < width + gap + 1e-6);
        for (const b of boxes.slice(i + 1)) {
          const apart =
            Math.max(a.x, b.x) > Math.min(a.x + a.w, b.x + b.w) - 1e-6 ||
            Math.max(a.y, b.y) > Math.min(a.y + a.h, b.y + b.h) - 1e-6;
          assert.ok(apart, `${count}장 ${width}px`);
        }
      }
    }
  }
});
