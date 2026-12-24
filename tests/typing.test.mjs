// 편집기에 Markdown을 치거나 붙여 넣은 결과가 저장할 수 있는 글이 되는지 확인한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { escapeDollars, read, toMarkdown } from '../src/admin/clipboard.ts';
import { write } from '../src/admin/markdown.ts';
import { typed } from '../src/admin/typing.ts';
import { createExtensions, schema } from '../src/admin/schema.ts';

const { window } = new JSDOM('<!doctype html><div></div>');
for (const name of ['window', 'document', 'Node', 'Element', 'HTMLElement', 'MutationObserver'])
  globalThis[name] ??= name === 'window' ? window : window[name];
globalThis.getComputedStyle ??= window.getComputedStyle;
const { Editor } = await import('@tiptap/core');

const { doc, paragraph } = schema.nodes;
const save = (node) =>
  write({ source: '', doc: doc.create(null, paragraph.create()), blocks: [] }, node).trimEnd();
/** 한 글자씩 친 뒤 저장할 Markdown을 돌려준다. */
function enter(text) {
  const element = window.document.createElement('div');
  const editor = new Editor({
    element,
    extensions: createExtensions(),
    enableInputRules: typed,
  });
  const { view } = editor;
  for (const char of text) {
    const { from, to } = view.state.selection;
    const insert = () => view.state.tr.insertText(char, from, to);
    if (!view.someProp('handleTextInput', (handle) => handle(view, from, to, char, insert)))
      view.dispatch(insert());
  }
  const result = save(schema.nodeFromJSON(editor.getJSON()));
  editor.destroy();
  return result;
}
const table = (title, run, cases) =>
  test(title, () => {
    for (const [input, expected] of cases) assert.equal(run(input), expected, input);
  });

table('친 Markdown이 서식이 된다', enter, [
  ['글**굵게**이다', '글**굵게**이다'],
  ['글*기울임* 뒤', '글*기울임* 뒤'],
  ['***둘*** 뒤', '**_둘_** 뒤'],
  ['~~취소~~ 뒤', '~~취소~~ 뒤'],
  ['`a*b*c` 뒤', '`a*b*c` 뒤'],
  ['**값 $x$ 는**', '**값 $x$ 는**'],
  ['1) 가', '1. 가'],
  ['[글](https://a.com) 뒤', '[글](https://a.com) 뒤'],
  ['[글](https://a.com/b_(c)) 뒤', '[글](https://a.com/b_\\(c\\)) 뒤'],
  ['<https://a.com> 뒤', '<https://a.com> 뒤'],
]);
table('수식은 Pandoc처럼 금액과 구분한다', enter, [
  ['$x+y$', '$x+y$'],
  ['$a^*b^*$', '$a^*b^*$'],
  ['$\\{x\\}$', '$\\{x\\}$'],
  ['$a$$b$', '$a$ $b$'],
  ['가 $$x$$ 나', '가 $x$ 나'],
  ['$$x$$뒤', '$$\nx\n$$\n\n뒤'],
  ['- $$x$$', '- $x$'],
  ['$5이고 $6이다', '\\$5이고 \\$6이다'],
  ['$5~$6', '\\$5\\~\\$6'],
  ['$ x $', '\\$ x \\$'],
]);
table('곱셈과 백슬래시를 붙인 기호는 글자로 남는다', enter, [
  ['3 * 4 * 5', '3 \\* 4 \\* 5'],
  ['3*4*5', '3\\*4\\*5'],
  ['\\$x$', '\\$x\\$'],
  ['\\*가*', '\\*가\\*'],
  ['\\`가`', '\\`가\\`'],
  ['a_b_c', 'a_b_c'],
]);
test('링크를 걸지 않은 주소가 있어도 저장할 수 있다', () => {
  for (const text of ['https://a.com', '[글] (https://a.com)', 'www.a.com', 'a@b.com']) {
    const plain = doc.create(null, paragraph.create(null, schema.text(text)));
    assert.match(save(plain), /a\.com|b\.com/, text);
  }
});

table('붙여 넣은 Markdown을 읽는다', (text) => save(read(text, schema)), [
  ['- 가\n- 나\n  - 다', '- 가\n- 나\n  - 다'],
  ['| a | b |\n|---|--:|\n| 1 | $x$ |', '| a | b |\n| - | -: |\n| 1 | $x$ |'],
  ['```js\na $1 $2\n\nb\n```', '```js\na $1 $2\n\nb\n```'],
  ['글[^1]\n\n[^1]: 각주', '글[^1]\n\n[^1]: 각주'],
  ['첫 **줄**\n둘째 줄', '첫 **줄**\n\n둘째 줄'],
  ['$5이고 $6이다', '\\$5이고 \\$6이다'],
  ['3 * 4 * 5', '3 \\* 4 \\* 5'],
]);
table('금액의 $만 글자로 읽게 한다', escapeDollars, [
  ['$x$와 $y$', '$x$와 $y$'],
  ['$5~$6', '\\$5~\\$6'],
  ['$ x $', '\\$ x \\$'],
  ['\\$5 `$a` $$\nx\n$$', '\\$5 `$a` $$\nx\n$$'],
  ['~~~\n$1\n~~~\n$2', '~~~\n$1\n~~~\n\\$2'],
]);
table('복사하면 Markdown이 된다', (text) => toMarkdown(read(text, schema).content, schema), [
  ['값 $x+y$ 뒤', '값 $x+y$ 뒤'],
  ['- 가\n- **나**', '- 가\n- **나**'],
  ['금액 \\$5 a\\*b', '금액 $5 a*b'],
  ['# 제목\n\n$$\nx\n$$', '# 제목\n\n$$\nx\n$$'],
]);
