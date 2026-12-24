// 기존 글을 편집기로 열고 저장해도 고치지 않은 원문이 바뀌지 않는지 글 전체로 확인한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import * as frontmatter from '../src/admin/frontmatter.ts';
import { open, write } from '../src/admin/markdown.ts';
import { changed, edit, marks, nodes, schema, textblocks, type } from './document.mjs';

const sources = globSync('content/{posts,pasat}/*/index.md')
  .sort()
  .map((file) => [file, readFileSync(file, 'utf8')]);

for (const [file, text] of sources) {
  const { head, body: source } = frontmatter.split(text);
  // 편집기로 열 수 없는 글은 원문으로 고치므로 검사하지 않는다.
  const skip = !open(source, schema) && '원문으로 편집하는 글';

  test(`${file}: 글 앞의 정보는 바꾼 항목의 줄만 달라진다`, () => {
    assert.equal(frontmatter.join(head, source), text);
    const values = frontmatter.read(head);
    const keys = Object.keys(values);
    for (const key of keys) {
      assert.equal(frontmatter.set(head, key, values[key] ?? '', keys), head);
      const value = `새 ${key}: '값' # 1`;
      const next = frontmatter.set(head, key, value, keys);
      assert.deepEqual(frontmatter.read(next), { ...values, [key]: value });
      const [removed] = changed(head, next);
      assert.ok(removed.trimEnd().split('\n').length === 1, removed);
      const { [key]: _, ...rest } = values;
      assert.deepEqual(frontmatter.read(frontmatter.set(next, key, '', keys)), rest);
    }
  });
  test(`${file}: 열어서 그대로 저장하면 바뀌지 않는다`, { skip }, () => {
    const document = open(source, schema);
    assert.equal(write(document, document.doc), source);
  });
  test(`${file}: 어디에 글자를 넣어도 다른 곳은 바뀌지 않는다`, { skip }, () => {
    const document = open(source, schema);
    for (const [node, start] of textblocks(document.doc)) {
      const { size } = node.content;
      for (const at of new Set([0, size >> 1, size])) {
        const $at = document.doc.resolve(start + at);
        const result = write(document, type(document.doc, start + at));
        const [removed, added] = changed(source, result);
        // 주소만 적은 링크는 글을 고치면 [글](주소)로 바뀐다. 빈 칸에는 여백이 함께 들어간다.
        const link = $at.marks().find((mark) => mark.type === marks.link)?.attrs.href;
        if (link) assert.ok(removed.length <= link.length * 2, removed);
        else assert.deepEqual([removed, added.trim()], ['', '글']);
      }
    }
  });
  test(`${file}: 블록을 지우거나 나누어도 나머지 원문이 남는다`, { skip }, () => {
    const { doc, blocks } = open(source, schema);
    const document = { source, doc, blocks };
    doc.forEach((node, offset, i) => {
      const { start, end } = blocks[i];
      const result = write(
        document,
        edit(doc, (tr) => tr.delete(offset, offset + node.nodeSize)),
      );
      assert.ok(result.startsWith(source.slice(0, start).trimEnd()), node.textContent);
      // 앞뒤의 번호 목록이 맞닿으면 합쳐지지 않게 뒤 목록의 `1.`이 `1)`로 바뀐다.
      const rest = source.slice(end).trimStart();
      const swapped = rest.replace(/^(\d+)\./, '$1)');
      assert.ok(result.endsWith(rest) || result.endsWith(swapped), node.textContent);
      if (node.type === nodes.paragraph && node.content.size > 1) {
        const middle = offset + 1 + (node.content.size >> 1);
        const halves = write(
          document,
          edit(doc, (tr) => tr.split(middle)),
        );
        assert.ok(halves.startsWith(source.slice(0, start)), node.textContent);
        assert.ok(halves.endsWith(source.slice(end)), node.textContent);
      }
    });
  });
}
