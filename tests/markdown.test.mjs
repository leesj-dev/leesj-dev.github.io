import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Fragment } from '@tiptap/pm/model';
import { open, write } from '../src/admin/markdown.ts';
import { changed, edit, marks, nodes, schema, textblocks, type } from './document.mjs';

const read = (source) => {
  const document = open(source, schema);
  assert.ok(document, source);
  return document;
};
const find = (doc, name, text = '') => {
  let found = -1;
  doc.descendants((node, at) => {
    if (found < 0 && node.type.name === name && node.textContent.includes(text)) found = at;
  });
  assert.ok(found >= 0, `${name} ${text}`);
  return found;
};

test('편집기가 표현하지 못하는 부분은 원문으로 남는다', () => {
  const source = `
첫 문단[^1]과 [참조][ref], &#36;50, \\$x\\$, __굵게__, _기울임_<kbd>K</kbd>
이어지는 줄  
강제 줄바꿈

<details>
<summary>펼치기</summary>

안쪽 *글*

</details>

- [ ] 할 일
- [x] 한 일

| 왼쪽 | \`a \\| b\` |
|:-----|----:|
| 하나 |  |

~~~js title="예시"
const a = 1;
~~~

> 인용
이어지는 인용

[ref]: https://example.com "제목"

[^1]: 각주
    둘째 줄
`;
  const document = read(source);
  assert.equal(write(document, document.doc), source);
  for (const [node, start] of textblocks(document.doc)) {
    if (!node.content.size) continue;
    const result = write(document, type(document.doc, start + node.content.size));
    assert.deepEqual(changed(source, result), ['', '글'], node.textContent);
  }
});
test('아직 채우지 않은 수식은 저장하지 않는다', () => {
  const document = read('앞글\n\n뒷글\n');
  const { paragraph, inlineMath, blockMath } = nodes;
  const [first, last] = document.doc.children;
  const edited = document.doc.copy(
    Fragment.from([
      first,
      blockMath.create({ latex: '' }),
      paragraph.create(null, inlineMath.create({ latex: ' ' })),
      last,
    ]),
  );
  assert.equal(write(document, edited), document.source);
  // 원래 있던 빈 수식은 그대로 둔다.
  const kept = read('- 항목\n\n  $$\n  $$\n\n글\n');
  const at = find(kept.doc, 'paragraph', '글') + 2;
  assert.equal(write(kept, type(kept.doc, at)), kept.source.replace('글\n', '글글\n'));
});
test('안전하게 바꿀 수 없는 글은 편집기로 열지 않는다', () => {
  assert.equal(open('줄 끝이\r\n다른 글\r\n', schema), undefined);
});
test('목록 항목을 더하면 나머지 항목은 그대로이고 번호만 이어진다', () => {
  const source = '1) 하나\n   이어서\n2) __둘__\n\t- 안쪽\n3) 셋\n';
  const document = read(source);
  const at = find(document.doc, 'listItem', '둘');
  const item = nodes.listItem.create(null, nodes.paragraph.create(null, schema.text('새 항목')));
  assert.equal(
    write(
      document,
      edit(document.doc, (tr) => tr.insert(at, item)),
    ),
    '1) 하나\n   이어서\n2) 새 항목\n3) __둘__\n\t- 안쪽\n4) 셋\n',
  );
});
test('표의 한 칸을 고치거나 줄을 더해도 다른 칸은 그대로다', () => {
  const source = '|  이름  | 값 |\n|:--:|---|\n|  가  | `1` |\n|  나  | 2 |\n';
  const document = read(source);
  const { doc } = document;
  const cell = find(doc, 'tableCell', '가') + 2;
  assert.equal(write(document, type(doc, cell, '더')), source.replace('가', '더가'));
  const at = find(doc, 'tableRow', '나');
  const added = write(
    document,
    edit(doc, (tr) => tr.insert(at, doc.nodeAt(at))),
  );
  assert.equal(added.replace('| 나 | 2 |\n', ''), source);
  assert.equal(read(added).doc.firstChild.childCount, 4);
  // 새 줄의 칸에는 정렬이 없지만 열의 정렬을 따른다.
  const blank = nodes.tableCell.create(null, nodes.paragraph.create());
  const row = nodes.tableRow.create(null, [blank, blank]);
  const longer = write(
    document,
    edit(doc, (tr) => tr.insert(at, row)),
  );
  assert.equal(longer.replace('|  |  |\n', ''), source);
});
test('편집기에서 만든 모든 종류의 블록을 Markdown으로 적고 다시 읽는다', () => {
  const p = (...content) =>
    nodes.paragraph.create(
      null,
      content.map((c) => (typeof c === 'string' ? schema.text(c) : c)),
    );
  const bold = (text) => schema.text(text, [marks.bold.create()]);
  const list = (name, ...items) =>
    nodes[name].create(
      null,
      items.map((item) => nodes.listItem.create(null, item)),
    );
  const blocks = [
    nodes.heading.create({ level: 2 }, schema.text('1. 제목 # 하나')),
    p('가격은 $5이고 *별표*와 _밑줄_, [괄호], <태그>, `백틱`이 있다.'),
    p('1. 번호처럼 시작하는 문단'),
    p('- 목록처럼 시작하는 문단'),
    p(bold('괄호(예시)'), '는 조사가 붙는다.'),
    p(
      '수식 ',
      nodes.inlineMath.create({ latex: 'a_1 * b_1 < c' }),
      '과 ',
      schema.text('a`b', [marks.code.create()]),
    ),
    nodes.blockMath.create({ latex: '\\frac{1}{2}\nx' }),
    nodes.codeBlock.create({ language: 'js' }, schema.text('const a = `$x`;\n\n```\n')),
    list('orderedList', [p('하나'), list('bulletList', [p('안쪽')])], [p('둘')]),
    list('bulletList', [p('하나'), p('둘째 문단')], [p('둘')]),
    nodes.blockquote.create(null, [p('인용'), list('bulletList', [p('안쪽')])]),
    nodes.horizontalRule.create(),
    p(nodes.image.create({ src: '/uploads/a.png', alt: '설명 [1]' })),
    p(schema.text('https://leesj.me', [marks.link.create({ href: 'https://leesj.me' })]), ' 주소'),
    p(),
  ];
  const empty = read('\n');
  const doc = nodes.doc.create(null, blocks);
  const result = write(empty, doc);
  const again = read(result);
  assert.equal(again.doc.childCount, blocks.length - 1);
  assert.equal(again.doc.textContent.replace(/\s/g, ''), doc.textContent.replace(/\s/g, ''));
  assert.ok(!/rawBlock|rawInline/.test(JSON.stringify(again.doc)), result);
  assert.equal(write(again, again.doc), result);
});
test('밑줄을 <u> 태그로 읽고 쓴다', () => {
  const source = '앞 <u>밑줄과 *기울임*</u> 뒤\n';
  const document = read(source);
  assert.ok(!/rawInline/.test(JSON.stringify(document.doc)));
  assert.equal(write(document, document.doc), source);
  // 밑줄 안쪽을 고쳐도 바깥 원문은 유지된다.
  const at = find(document.doc, 'paragraph', '밑줄') + 5;
  assert.equal(write(document, type(document.doc, at)), '앞 <u>밑줄글과 *기울임*</u> 뒤\n');
  // 굵게와 밑줄을 함께 써도 낱말 중간에서 깨지지 않는다.
  const both = nodes.doc.create(
    null,
    nodes.paragraph.create(null, [
      schema.text('가'),
      schema.text('나', [marks.bold.create(), marks.underline.create()]),
      schema.text('다'),
    ]),
  );
  const written = write(read(''), both);
  assert.equal(written, '가<u>**나**</u>다\n');
  assert.ok(read(written).doc.eq(both));
  // 짝이 맞지 않거나 속성이 있는 <u> 태그는 원문으로 남는다.
  const raw = read('<u>열림과 <u class="a">속성</u>\n');
  assert.ok(/rawInline/.test(JSON.stringify(raw.doc)));
  assert.equal(write(raw, raw.doc), raw.source);
});
