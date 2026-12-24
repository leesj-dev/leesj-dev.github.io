// 붙여 넣은 Markdown을 편집기 문서로 읽고, 복사한 부분을 Markdown으로 적는다.
import { Fragment, Node, Slice, type Schema } from '@tiptap/pm/model';
import { open, write } from './markdown.ts';

/**
 * 사이트의 파서는 `$` 두 개만 있으면 수식으로 보므로 금액 두 개가 수식이 된다.
 * Pandoc처럼 `$`의 안쪽이 빈칸이거나 닫는 `$` 뒤에 숫자가 오면 글자로 읽히게 한다.
 */
export const escapeDollars = (source: string) =>
  source.replace(
    /^( {0,3})(`{3,}|~{3,})[^]*?(?:\n {0,3}\2[`~]*[ \t]*$|$(?![^]))|(?<!`)(`+)(?!`)[^]*?(?<!`)\3(?!`)|\\[^]|\$\$[^]*?\$\$|\$(?![\s$])(?:\\[^]|[^$\\\n]|\n(?!\s*\n))*(?<!\s)\$(?!\d)|\$/gm,
    (part) => (part === '$' ? '\\$' : part),
  );

/** 편집기가 표현할 수 있는 만큼 읽는다. 옮길 수 없으면 undefined를 돌려준다. */
export function read(text: string, schema: Schema): Node | undefined {
  const source = escapeDollars(text.replace(/\r\n?/g, '\n'));
  const doc = open(source, schema)?.doc;
  if (!doc || doc.children.some(({ type }) => type.name !== 'paragraph')) return doc;
  // 문단뿐이면 Markdown이 아닌 글일 수 있으므로 줄을 합치지 않고 줄마다 문단으로 둔다.
  const lines = source.split('\n').filter((line) => line.trim());
  const blocks = lines.map((line) => open(line, schema)?.doc.children ?? []).flat();
  return blocks.length ? schema.nodes.doc.create(null, blocks) : undefined;
}
/** 앞뒤가 문단이면 커서가 있는 문단에 이어 붙인다. */
export const toSlice = ({ content }: Node) =>
  new Slice(
    content,
    content.firstChild?.type.name === 'paragraph' ? 1 : 0,
    content.lastChild?.type.name === 'paragraph' ? 1 : 0,
  );

const wrappers: Record<string, string> = { tableRow: 'table', listItem: 'bulletList' };
export function toMarkdown(content: Fragment, schema: Schema): string {
  const first = content.firstChild;
  if (!first) return '';
  const simple = first.children.every((node) => node.isText && !node.marks.length);
  // 글자만 복사했으면 기호 앞에 백슬래시를 붙이지 않는다.
  if (content.childCount === 1 && first.isTextblock && (first.type.spec.code || simple))
    return first.textContent;
  try {
    const own = Fragment.fromJSON(schema, content.toJSON());
    const wrapper = first.isInline ? 'paragraph' : wrappers[first.type.name];
    const { doc: type, paragraph } = schema.nodes;
    const doc = type.create(null, wrapper ? schema.nodes[wrapper].create(null, own) : own);
    doc.check();
    const empty = { source: '', doc: type.create(null, paragraph.create()), blocks: [] };
    return write(empty, doc).trimEnd();
  } catch {
    const leaf = ({ attrs }: Node) => attrs.latex ?? attrs.source ?? '';
    return content.textBetween(0, content.size, '\n\n', leaf);
  }
}
