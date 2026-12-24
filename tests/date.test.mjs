// 달력의 날짜 계산과, 저장하는 날짜의 꼴이 바뀌지 않는지 확인한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addDays, addMonths, clock, format, parse, weeks } from '../src/components/ui/date.ts';

test('적혀 있는 날짜를 읽고 다시 적으면 같다', () => {
  for (const name of ['photos', 'music'])
    for (const { date } of JSON.parse(readFileSync(`content/${name}.json`, 'utf8'))) {
      if (!date) continue;
      const { day, time } = parse(date);
      assert.equal(format(day, time), date);
    }
});
test('없는 날짜와 다른 꼴은 읽지 않는다', () => {
  for (const text of ['', '2026.02.29.', '2026-13-01 00:00:00', '2026-01-01 25:00:00', '2026'])
    assert.equal(parse(text), undefined);
  assert.equal(parse('2024.02.29.').day, '2024-02-29');
});
test('달과 해를 넘긴다', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(addMonths('2026-01-31', -2), '2025-11-30');
  assert.equal(addMonths('2024-02-29', 12), '2025-02-28');
});
test('일요일부터 여섯 주를 보여 준다', () => {
  const days = weeks('2026-12-24').flat();
  assert.equal(days.length, 42);
  assert.equal(days[0], '2026-11-29');
  assert.equal(days.at(-1), '2027-01-09');
});
test('시각을 24시간제로 맞춘다', () => {
  for (const [text, expected] of [
    ['9', '09:00:00'],
    ['930', '09:30:00'],
    ['0930', '09:30:00'],
    ['9:30', '09:30:00'],
    ['16:07:50', '16:07:50'],
    ['24:00', undefined],
    ['12:60', undefined],
    ['', undefined],
  ])
    assert.equal(clock(text), expected);
});
