// PASAT 글을 문제, 해설 같은 부분으로 나누어 고쳐도 나머지 원문이 남는지 확인한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import * as frontmatter from '../src/admin/frontmatter.ts';
import { entries, join, record, split } from '../src/admin/parts.ts';

for (const file of globSync('content/pasat/*/index.md').sort()) {
  const { body } = frontmatter.split(readFileSync(file, 'utf8'));
  test(`${file}: 나누었다가 이으면 바뀌지 않는다`, () => {
    assert.equal(join(split(body)), body);
    const history = split(body).list.find(({ title }) => title === 'History');
    assert.equal(record(entries(history.text)), history.text);
  });
  test(`${file}: 한 부분을 고치면 그 부분만 달라진다`, () => {
    for (const { title } of split(body).list) {
      const parts = split(body);
      const part = parts.list.find((item) => item.title === title);
      const { text } = part;
      assert.doesNotMatch(text, /\n(---|- - -)$/);
      part.text = '새 글';
      const next = split(join(parts));
      assert.equal(next.list.find((item) => item.title === title).text, '새 글');
      if (text) {
        next.list.find((item) => item.title === title).text = text;
        assert.equal(join(next), body);
      }
    }
  });
}
const body =
  '\n## 문제\n\n- - -\n\n## 해설\n\n- - -\n\n## 정답\n\n- - -\n\n## History\n* 최초 출제일: 2026.01.01.\n';
test('빈 부분을 채우고 Comment를 더한다', () => {
  const parts = split(body);
  assert.equal(join(parts), body);
  const [question, , , comment] = parts.list;
  question.text = '![](a.png)';
  comment.text = '글';
  const next = join(parts);
  assert.match(next, /^\n## 문제\n!\[\]\(a\.png\)\n\n- - -\n\n## 해설\n/);
  assert.match(next, /## Comment\n글\n\n## History\n/);
});
test('제목이 없거나 겹치면 나누지 않는다', () => {
  assert.equal(split(body.replace('## 정답', '## 답')), undefined);
  assert.equal(split(`${body}\n## 문제\n`), undefined);
  assert.ok(split(body.replace('## 해설\n', '## 해설\n```md\n## 문제\n```\n')));
  const parts = split(body);
  parts.list[1].text = '## 정답\n1';
  assert.throws(() => join(parts), /제목 2/);
});
