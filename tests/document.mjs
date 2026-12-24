// 편집기 문서를 테스트에서 고치는 도구
import { Transform } from '@tiptap/pm/transform';
import { schema } from '../src/admin/schema.ts';

export { schema };
export const { nodes, marks } = schema;
export const edit = (doc, change) => {
  const tr = new Transform(doc);
  change(tr);
  return tr.doc;
};
export const type = (doc, at, text = '글') =>
  edit(doc, (tr) => {
    const $at = doc.resolve(at);
    const active = $at.parent.type.name === 'codeBlock' ? [] : $at.marks();
    tr.insert(at, schema.text(text, active));
  });
/** 글이 있는 모든 블록의 [노드, 시작 위치] */
export function textblocks(doc) {
  const list = [];
  doc.descendants((node, at) => void (node.isTextblock && list.push([node, at + 1])));
  return list;
}
/** 앞뒤로 같은 부분을 뺀, 달라진 범위 */
export function changed(before, after) {
  let head = 0;
  while (head < before.length && before[head] === after[head]) head++;
  let tail = 0;
  const limit = Math.min(before.length, after.length) - head;
  while (tail < limit && before.at(-1 - tail) === after.at(-1 - tail)) tail++;
  return [before.slice(head, before.length - tail), after.slice(head, after.length - tail)];
}
