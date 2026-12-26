import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { order, sortStack } from '../src/order.ts';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));

test('표에 적은 기술은 모두 순서가 정해져 있다', () => {
  const missing = Object.entries(read('../content/stacks.json')).flatMap(([name, stack]) =>
    Object.keys(order).flatMap((column) =>
      (stack[column] ?? [])
        .filter((tech) => !order[column].includes(tech))
        .map((tech) => `${name} ${column}: ${tech}`),
    ),
  );
  assert.deepEqual(missing, []);
});

test('어디에서나 같은 순서로 놓고, 모르는 이름은 뒤에 붙인다', () => {
  assert.deepEqual(sortStack('frontend', ['Lucide', '새 것', 'React']), [
    'React',
    'Lucide',
    '새 것',
  ]);
});
