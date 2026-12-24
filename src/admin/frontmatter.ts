// 글 앞의 YAML을 읽고, 바뀐 항목의 줄만 고친다. 나머지 줄은 적힌 그대로 둔다.
import { parse, stringify } from 'yaml';

export type Fields = Record<string, unknown>;

/** 원문을 앞의 YAML과 본문으로 나눈다. YAML이 없으면 undefined. */
export function split(text: string) {
  const [all, head] = /^---\n([^]*?\n)---(?:\n|$)/.exec(text) ?? [];
  return all === undefined ? undefined : { head, body: text.slice(all.length) };
}
export const join = (head: string, body: string) => `---\n${head}---\n${body}`;
export const read = (head: string): Fields => parse(head) ?? {};

/** 값 하나를 바꾼다. 값을 비우면 줄을 지우고, 없던 항목은 order에서 앞서는 항목의 뒤에 넣는다. */
export function set(head: string, key: string, value: unknown, order: string[]) {
  const before = read(head)[key] ?? '';
  if (value === before) return head;
  // 항목은 `이름:`으로 시작하고, 들여쓴 줄까지 이어진다.
  const entry = (name: string) => new RegExp(`^${name}:.*\\n(?:(?:[ \\t].*)?\\n)*`, 'm').exec(head);
  // 날짜처럼 다른 종류로 읽힐 수 있는 글은 따옴표로 감싼다.
  const line =
    value === '' || value === undefined
      ? ''
      : stringify({ [key]: value }, { version: '1.1', singleQuote: true, lineWidth: 0 });
  const old = entry(key);
  if (old) return head.slice(0, old.index) + line + head.slice(old.index + old[0].length);
  const previous = order
    .slice(0, order.indexOf(key))
    .reverse()
    .map(entry)
    .find((found) => found);
  const at = previous ? previous.index + previous[0].length : head.length;
  return head.slice(0, at) + line + head.slice(at);
}
