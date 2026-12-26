// Markdown과 편집기 문서를 서로 바꾼다. 사이트와 같은 파서로 읽으면서 블록과 글자마다 원문의
// 위치를 기억해 두고, 저장할 때 바뀌지 않은 부분은 원문을 그대로 쓴다. 결과는 다시 읽어 확인한다.
import { Fragment, Node, type Mark, type Schema } from '@tiptap/pm/model';
import { decodeString } from 'micromark-util-decode-string';
import type { Nodes, Parents, PhrasingContent, Root, RootContent, Table } from 'mdast';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkParse from 'remark-parse';
import remarkStringify from 'remark-stringify';
import { unified } from 'unified';

const reader = unified().use(remarkParse).use(remarkGfm).use(remarkMath);
/** 새로 쓰는 부분의 표기. 앞 목록과 합쳐지면 안 될 때만 다른 기호를 쓴다. */
const writers = [false, true].map((other) =>
  unified()
    .use(remarkGfm, { tablePipeAlign: false })
    .use(remarkMath)
    .use(remarkStringify, {
      bullet: other ? '*' : '-',
      bulletOrdered: other ? ')' : '.',
      emphasis: '*',
      rule: '-',
      listItemIndent: 'one',
      handlers: { raw: ({ value }: { value: string }) => value } as object,
    }),
);
const print = (children: unknown[], other = false) =>
  writers[Number(other)].stringify({ type: 'root', children } as Root).replace(/\n$/, '');

type Span = [start: number, end: number];
/** 편집기 노드와 그 원문의 범위 */
interface Origin {
  node: Node;
  start: number;
  end: number;
  children: Origin[];
  /** 글이 있는 블록에서 내용의 범위와, 글자마다의 범위. 위치를 알 수 없으면 비어 있다. */
  inner?: Span;
  spans?: Span[];
  /** 둘째 줄부터 앞에 붙는 들여쓰기와 인용 기호 */
  prefix: string;
}
/** 글자 하나 또는 수식, 이미지 같은 노드 하나 */
interface Unit {
  key: string;
  node: Node;
  marks: string[];
  /** 원문이 있는 글자가 속한 블록과 그 안에서의 순서 */
  origin?: Origin;
  index?: number;
}
export interface Document {
  source: string;
  doc: Node;
  blocks: Origin[];
}

class Unsupported extends Error {}
/** 원문에서 그대로 옮긴 줄바꿈. 들여쓰기를 새로 붙이지 않도록 다 쓴 뒤에 줄바꿈으로 되돌린다. */
const kept = '\uE000';
/** 새로 써도 같은 뜻이 되는지 확인한 블록 */
const checked = new Map<string, boolean>();
const position = ({ position }: Nodes): Span => {
  const [start, end] = [position?.start.offset, position?.end.offset];
  if (start === undefined || end === undefined) throw new Unsupported();
  return [start, end];
};

/** 해석한 글자마다 원문의 범위를 찾는다. `\$`나 `&#36;`는 여러 글자가 한 글자가 된다. */
function align(source: string, value: string, [start, end]: Span, code = false) {
  const spans: Span[] = [];
  let at = start;
  for (const char of value) {
    const from = at;
    const line = /[ \t]*\r?\n[ \t]*(?:>[ \t]*)*/y;
    line.lastIndex = at;
    const entity = /&(?:#\d{1,7}|#x[\da-f]{1,6}|[\da-z]{1,31});/iy;
    entity.lastIndex = at;
    const [reference] = (!code && entity.exec(source)) || [''];
    if (/[\n ]/.test(char) && line.test(source)) at = Math.min(line.lastIndex, end);
    else if (
      source[at] === '\\' &&
      source[at + 1] === char &&
      (code ? char === '|' : /[!-/:-@[-`{-~]/.test(char))
    )
      at += 2;
    else if (reference && decodeString(reference) === char) at += reference.length;
    else if (source.startsWith(char, at)) at += char.length;
    else return;
    spans.push([from, at]);
  }
  return at === end ? spans : undefined;
}

/** 원문을 읽어 편집기 문서로 바꾼다. 표현하지 못하는 부분은 원문을 담은 노드가 된다. */
function build(source: string, schema: Schema, check = true) {
  const root = reader.parse(source);
  const { nodes, marks } = schema;
  const definitions = root.children.filter(({ type }) => /[dD]efinition$/.test(type));
  const context = definitions.map((node) => source.slice(...position(node))).join('\n\n');

  function inline(parent: Parents, prefix: string) {
    const list: Node[] = [];
    let spans: Span[] | undefined = [];
    const add = (node: Node, found: Span[] | undefined) => {
      list.push(node);
      spans = spans && found && [...spans, ...found];
    };
    const text = (value: string, active: readonly Mark[], found: Span[] | undefined) => {
      // 문단 안의 줄바꿈은 사이트에서 빈칸으로 보인다. 원문의 줄바꿈은 위치로 남는다.
      if (value) add(schema.text(value.replace(/\n/g, ' '), active), found);
    };
    const visit = (children: PhrasingContent[], active: readonly Mark[]) => {
      for (let i = 0; i < children.length; i++) {
        const child = children[i];
        const range = child.position ? position(child) : undefined;
        const atom = (node: Node) => add(node, range && [range]);
        const nest = (mark: Mark) => {
          if (!('children' in child) || !child.children.length) throw new Unsupported();
          visit(child.children, mark.addToSet(active));
        };
        if (child.type === 'html' && child.value === '<u>') {
          let depth = 1;
          let end = i + 1;
          for (; end < children.length && depth; end++) {
            const next = children[end];
            if (next.type === 'html' && next.value === '<u>') depth++;
            else if (next.type === 'html' && next.value === '</u>') depth--;
          }
          if (!depth && end - 1 > i + 1) {
            visit(children.slice(i + 1, end - 1), marks.underline.create().addToSet(active));
            i = end - 1;
            continue;
          }
        }
        if (child.type === 'text')
          text(child.value, active, range && align(source, child.value, range));
        else if (child.type === 'inlineCode') {
          const found =
            range &&
            [0, 1].map((pad) => {
              const fence = /^`+/.exec(source.slice(...range))?.[0].length ?? 0;
              const inside: Span = [range[0] + fence + pad, range[1] - fence - pad];
              return align(source, child.value, inside, true);
            });
          text(child.value, marks.code.create().addToSet(active), found?.find(Boolean));
        } else if (child.type === 'emphasis') nest(marks.italic.create());
        else if (child.type === 'strong') nest(marks.bold.create());
        else if (child.type === 'delete') nest(marks.strike.create());
        else if (child.type === 'link')
          nest(marks.link.create({ href: child.url, title: child.title ?? null }));
        else if (child.type === 'image')
          atom(
            nodes.image.create(
              { src: child.url, alt: child.alt || null, title: child.title ?? null },
              null,
              active,
            ),
          );
        else if (child.type === 'break') atom(nodes.hardBreak.create(null, null, active));
        else if (child.type === 'inlineMath')
          atom(nodes.inlineMath.create({ latex: child.value }, null, active));
        else {
          const value = source.slice(...position(child));
          if (value.includes('\n') && prefix) throw new Unsupported();
          atom(nodes.rawInline.create({ source: value }, null, active));
        }
      }
    };
    visit(parent.children as PhrasingContent[], []);
    const inner: Span | undefined = parent.children.length
      ? [position(parent.children[0])[0], position(parent.children.at(-1)!)[1]]
      : undefined;
    return { content: Fragment.from(list), inner, spans };
  }

  /** 첫 자식의 앞에 있는 목록 기호를 빈칸으로 바꾸면 다음 줄의 들여쓰기가 된다. */
  const indent = (at: number) =>
    source.slice(source.lastIndexOf('\n', at - 1) + 1, at).replace(/[^>\s]/g, ' ');

  function block(node: RootContent, prefix: string): Origin {
    const [start, end] = position(node);
    const origin = (
      type: string,
      attrs: object | null,
      content?: Fragment | Node[],
      rest: Partial<Origin> = {},
    ): Origin => ({
      node: nodes[type].create(attrs as null, content),
      start,
      end,
      children: [],
      prefix,
      ...rest,
    });
    const nest = (type: string, attrs: object | null, list: RootContent[]) => {
      const inside = list.length ? indent(position(list[0])[0]) : prefix;
      const children = list.map((child) => block(child, inside));
      const content = children.length
        ? children.map((child) => child.node)
        : [nodes.paragraph.create()];
      // 목록 항목은 문단으로 시작해야 한다.
      if (!nodes[type].validContent(Fragment.from(content))) throw new Unsupported();
      return origin(type, attrs, content, { children });
    };
    switch (node.type) {
      case 'paragraph':
      case 'heading': {
        const { content, ...rest } = inline(node, prefix);
        return node.type === 'paragraph'
          ? origin('paragraph', null, content, rest)
          : origin('heading', { level: node.depth }, content, rest);
      }
      case 'thematicBreak':
        return origin('horizontalRule', null);
      case 'code': {
        const language = [node.lang, node.meta].filter(Boolean).join(' ') || null;
        const content = node.value ? [schema.text(node.value)] : [];
        return origin('codeBlock', { language }, content);
      }
      case 'math':
        if (node.meta || !node.value.trim()) throw new Unsupported();
        return origin('blockMath', { latex: node.value });
      case 'blockquote':
        return nest('blockquote', null, node.children);
      case 'list': {
        const loose = Boolean(node.spread) || node.children.some((item) => item.spread);
        return node.ordered
          ? nest('orderedList', { loose, start: node.start ?? 1 }, node.children)
          : nest('bulletList', { loose }, node.children);
      }
      case 'listItem':
        if (typeof node.checked === 'boolean') throw new Unsupported();
        return nest('listItem', null, node.children);
      case 'table': {
        const width = node.children[0].children.length;
        const rows = node.children.map((row, y): Origin => {
          if (row.children.length > width) throw new Unsupported();
          const type = nodes[y ? 'tableCell' : 'tableHeader'];
          const cells = Array.from({ length: width }, (_, x): Origin => {
            const cell = row.children[x];
            const attrs = { align: node.align?.[x] ?? null };
            const { content, ...rest } = cell ? inline(cell, prefix) : { content: undefined };
            const [from, to] = cell ? position(cell) : [0, 0];
            const text = nodes.paragraph.create(null, content);
            return {
              node: type.create(attrs, text),
              start: from,
              end: to,
              children: [],
              prefix,
              ...rest,
            };
          });
          const [from, to] = position(row);
          const complete = row.children.length === width;
          return {
            node: nodes.tableRow.create(
              null,
              cells.map((cell) => cell.node),
            ),
            start: from,
            end: to,
            children: complete ? cells : [],
            prefix,
          };
        });
        return origin(
          'table',
          null,
          rows.map((row) => row.node),
          { children: rows },
        );
      }
      default:
        throw new Unsupported();
    }
  }

  const blocks = root.children.map((child): Origin => {
    const [start, end] = position(child);
    const raw = (): Origin => ({
      node: nodes.rawBlock.create({ source: source.slice(start, end) }),
      start,
      end,
      children: [],
      prefix: '',
    });
    try {
      const origin = block(child, '');
      if (!check) return origin;
      // 새로 써도 같은 뜻이 되는 블록만 편집기에서 고칠 수 있게 한다.
      const key = `${source.slice(start, end)}\0${context}`;
      if (!checked.has(key)) {
        const again = build(`${fresh(origin.node)}\n\n${context}`, schema, false);
        const same = again.length === 1 + definitions.length && again[0].node.eq(origin.node);
        checked.set(key, same);
      }
      return checked.get(key) ? origin : raw();
    } catch (error) {
      if (error instanceof Unsupported) return raw();
      throw error;
    }
  });
  return blocks;
}

/** 편집기에서 열 수 있는 글이면 문서를, 안전하게 바꿀 수 없으면 undefined를 돌려준다. */
export function open(source: string, schema: Schema): Document | undefined {
  if (/[\r\0\uE000]/.test(source)) return;
  const blocks = build(source, schema);
  // 블록 사이에 읽지 못한 글이 남아 있으면 저장할 때 잃을 수 있다.
  const ends = [0, ...blocks.map(({ end }) => end)];
  const starts = [...blocks.map(({ start }) => start), source.length];
  if (starts.some((start, i) => start < ends[i] || source.slice(ends[i], start).trim())) return;
  const list = blocks.map(({ node }) => node);
  const doc = schema.nodes.doc.create(null, list.length ? list : [schema.nodes.paragraph.create()]);
  return { source, doc, blocks };
}

const markKey = ({ type, attrs }: Mark) => type.name + JSON.stringify(attrs);
/** 블록의 글을 글자 단위로 나눈다. */
function split(node: Node, origin?: Origin): Unit[] {
  const units: Unit[] = [];
  node.forEach((child) => {
    const marks = child.marks.map(markKey);
    const tag = marks.join();
    if (child.isText)
      for (const char of child.text!)
        units.push({ key: tag + char, node: child.type.schema.text(char, child.marks), marks });
    else
      units.push({ key: tag + child.type.name + JSON.stringify(child.attrs), node: child, marks });
  });
  if (!origin?.spans || origin.spans.length !== units.length) return units;
  return units.map((unit, index) => ({ ...unit, origin, index }));
}
const textOf = (origin: Origin) =>
  /^table(Cell|Header)$/.test(origin.node.type.name) ? origin.node.firstChild! : origin.node;
/** 블록과 그 안에 있는 모든 글 */
function collect(origin: Origin): Unit[] {
  if (textOf(origin).isTextblock) return origin.spans?.length ? split(textOf(origin), origin) : [];
  return origin.children.flatMap(collect);
}

/** 두 목록에서 순서대로 같은 것을 찾아, 새 목록의 항목마다 옛 목록의 순서를 적는다. */
function match<T>(before: readonly T[], after: readonly T[], same: (a: T, b: T) => boolean) {
  const found = new Array<number>(after.length).fill(-1);
  let head = 0;
  let tail = 0;
  const limit = Math.min(before.length, after.length);
  while (head < limit && same(before[head], after[head])) found[head] = head++;
  while (tail < limit - head && same(before.at(-1 - tail)!, after.at(-1 - tail)!)) {
    tail++;
    found[after.length - tail] = before.length - tail;
  }
  const [rows, columns] = [before.length - head - tail, after.length - head - tail];
  // 크게 바뀐 글은 앞뒤만 맞춘다.
  if (!rows || !columns || rows * columns > 4e6) return found;
  const width = columns + 1;
  const best = new Uint16Array((rows + 1) * width);
  for (let y = rows - 1; y >= 0; y--)
    for (let x = columns - 1; x >= 0; x--)
      best[y * width + x] = same(before[head + y], after[head + x])
        ? best[(y + 1) * width + x + 1] + 1
        : Math.max(best[(y + 1) * width + x], best[y * width + x + 1]);
  for (let y = 0, x = 0; y < rows && x < columns;) {
    if (same(before[head + y], after[head + x])) found[head + x++] = head + y++;
    else if (best[(y + 1) * width + x] >= best[y * width + x + 1]) y++;
    else x++;
  }
  return found;
}

type Piece = Node | { type: 'raw'; value: string };
const isNode = (piece: Piece): piece is Node => piece instanceof Node;

/** 바뀌지 않은 글자는 원문으로, 나머지는 노드로 남긴다. */
function reuse(source: string, node: Node, pool: Unit[]): Piece[] {
  const units = split(node);
  const found = match(pool, units, (a, b) => a.key === b.key);
  const apart = (a?: Unit, b?: Unit) => !a || !b || !a.marks.some((mark) => b.marks.includes(mark));
  const pieces: Piece[] = [];
  for (let from = 0, to; from < units.length; from = to) {
    const first = pool[found[from]];
    for (to = from + 1; first && to < units.length; to++) {
      const next = pool[found[to]];
      if (found[to] !== found[to - 1] + 1 || next.origin !== first.origin) break;
    }
    // 굵은 글씨나 링크의 가운데에서는 나누지 않는다.
    const old = (i: number, step = 0) => {
      const unit = pool[found[i] + step];
      return unit?.origin === first?.origin ? unit : undefined;
    };
    let [a, b] = [from, to - 1];
    const opens = () => {
      const [unit, before] = [old(a)!, old(a, -1)];
      const clear = !unit.marks.length || !before?.marks.length;
      return clear && apart(before, unit) && apart(units[a - 1], unit);
    };
    const closes = () => {
      const [unit, after] = [old(b)!, old(b, 1)];
      const clear = !unit.marks.length || !after?.marks.length;
      return clear && apart(unit, after) && apart(unit, units[b + 1]);
    };
    if (first) {
      while (a <= b && !opens()) a++;
      while (a <= b && !closes()) b--;
    }
    const edge = first && a <= b && (!old(a, -1) || !old(b, 1));
    // 우연히 같은 한두 글자는 다시 쓴다.
    const worth =
      first && (edge || b - a > 1 || units.slice(a, b + 1).some(({ node }) => !node.isText));
    if (!first || a > b || !worth) {
      pieces.push(...units.slice(from, to).map((unit) => unit.node));
      continue;
    }
    const { spans, inner } = first.origin!;
    const [left, right] = [old(a)!, old(b)!];
    const start = !left.marks.length
      ? spans![left.index!][0]
      : (spans![left.index! - 1]?.[1] ?? inner![0]);
    const end = !right.marks.length
      ? spans![right.index!][1]
      : (spans![right.index! + 1]?.[0] ?? inner![1]);
    const value = source.slice(start, end).replaceAll('\n', kept);
    pieces.push(...units.slice(from, a).map((unit) => unit.node));
    pieces.push({ type: 'raw', value });
    pieces.push(...units.slice(b + 1, to).map((unit) => unit.node));
  }
  return pieces;
}

/** GFM이 링크로 읽는 주소 */
const address = /((?:https?:\/\/|www\.)[^\s<]+|[-.\w+]+@[-\w]+(?:\.[-\w]+)+)/i;
const wrappers = {
  underline: 'underline',
  link: 'link',
  strike: 'delete',
  bold: 'strong',
  italic: 'emphasis',
} as const;
/** 글을 mdast로 바꾼다. 가장 길게 이어지는 서식을 바깥에 둔다. */
function phrasing(pieces: Piece[], done: string[] = []): unknown[] {
  const result: unknown[] = [];
  const has = (piece: Piece, key: string) =>
    isNode(piece) && piece.marks.some((mark) => markKey(mark) === key);
  for (let i = 0; i < pieces.length;) {
    const piece = pieces[i];
    if (!isNode(piece)) {
      result.push(piece);
      i++;
      continue;
    }
    const reach = piece.marks
      .filter((mark) => mark.type.name in wrappers && !done.includes(markKey(mark)))
      .map((mark) => {
        const key = markKey(mark);
        const stop = pieces.findIndex((other, at) => at > i && !has(other, key));
        return { mark, key, stop: stop < 0 ? pieces.length : stop };
      })
      .sort(
        (a, b) =>
          b.stop - a.stop ||
          Number(b.mark.type.name === 'underline') - Number(a.mark.type.name === 'underline'),
      );
    if (reach.length) {
      const [{ mark, key, stop }] = reach;
      const inner = phrasing(pieces.slice(i, stop), [...done, key]);
      if (mark.type.name === 'underline')
        result.push({ type: 'raw', value: '<u>' }, ...inner, { type: 'raw', value: '</u>' });
      else
        result.push({
          type: wrappers[mark.type.name as keyof typeof wrappers],
          ...(mark.type.name === 'link' && { url: mark.attrs.href, title: mark.attrs.title }),
          children: inner,
        });
      i = stop;
      continue;
    }
    if (piece.isText) {
      const code = piece.marks.some(({ type }) => type.name === 'code');
      let value = '';
      for (; i < pieces.length; i++) {
        const next = pieces[i];
        if (
          !isNode(next) ||
          !next.isText ||
          !next.eq(piece.type.schema.text(next.text!, piece.marks))
        )
          break;
        value += next.text;
      }
      if (code) result.push({ type: 'inlineCode', value });
      else if (done.some((key) => key.startsWith('link'))) result.push({ type: 'text', value });
      // 주소에 백슬래시를 붙여도 링크가 되는 것은 막을 수 없으므로 그대로 적는다.
      else
        value.split(address).forEach((part, at) => {
          if (part) result.push({ type: at % 2 ? 'raw' : 'text', value: part });
        });
      continue;
    }
    const { attrs } = piece;
    if (piece.type.name === 'image')
      result.push({ type: 'image', url: attrs.src, alt: attrs.alt, title: attrs.title });
    else if (piece.type.name === 'inlineMath')
      result.push({ type: 'inlineMath', value: attrs.latex });
    else if (piece.type.name === 'hardBreak') result.push({ type: 'break' });
    else result.push({ type: 'raw', value: attrs.source });
    i++;
  }
  return result;
}

function toMdast(node: Node, text: (node: Node) => Piece[]): unknown {
  const { attrs } = node;
  const children = () => node.children.map((child) => toMdast(child, text));
  switch (node.type.name) {
    case 'paragraph':
      return { type: 'paragraph', children: phrasing(text(node)) };
    case 'heading':
      return { type: 'heading', depth: attrs.level, children: phrasing(text(node)) };
    case 'horizontalRule':
      return { type: 'thematicBreak' };
    case 'codeBlock': {
      const [, lang, meta] = /^(\S*)\s*(.*)$/s.exec(attrs.language ?? '')!;
      return { type: 'code', lang: lang || null, meta: meta || null, value: node.textContent };
    }
    case 'blockMath':
      return { type: 'math', value: attrs.latex };
    case 'blockquote':
      return { type: 'blockquote', children: children() };
    case 'bulletList':
    case 'orderedList': {
      const ordered = node.type.name === 'orderedList';
      const items = node.children.map((item) => ({
        type: 'listItem',
        spread: attrs.loose,
        children: item.children.map((child) => toMdast(child, text)),
      }));
      return { type: 'list', ordered, start: attrs.start, spread: attrs.loose, children: items };
    }
    case 'table':
      return {
        type: 'table',
        align: node.firstChild!.children.map((cell) => cell.attrs.align),
        children: node.children.map((row) => ({
          type: 'tableRow',
          children: row.children.map((cell) => ({
            type: 'tableCell',
            children: phrasing(text(cell.firstChild!)),
          })),
        })),
      } satisfies Record<keyof Omit<Table, 'position' | 'data'>, unknown>;
    default:
      return { type: 'raw', value: attrs.source };
  }
}
const pieces = (node: Node): Piece[] => split(node).map((unit) => unit.node);
const fresh = (node: Node, text = pieces, other = false) => print([toMdast(node, text)], other);

/** 아직 내용을 적지 않은 수식과 원문 상자는 저장하지 않는다. */
const unfilled = ({ attrs, type }: Node) =>
  /Math$|^raw/.test(type.name) && !(attrs.latex ?? attrs.source).trim();

/** Markdown으로 적을 수 없는 차이를 없앤다. 빈 문단, 글 앞뒤의 빈칸, 서식 끝의 빈칸이 그렇다. */
function normalize(node: Node, where = ''): Node {
  const { schema, name } = node.type;
  if (node.isTextblock && name !== 'codeBlock') {
    let units = split(node)
      .map((unit) => unit.node)
      .filter((unit) => !unfilled(unit));
    if (name === 'heading' || where === 'cell')
      units = units.map((unit) =>
        unit.type.name === 'hardBreak' ? schema.text(' ', unit.marks) : unit,
      );
    const blank = (unit?: Node) =>
      !unit || unit.type.name === 'hardBreak' || /^\s$/.test(unit.text ?? '');
    const first = units.findIndex((unit) => !blank(unit));
    units = first < 0 ? [] : units.slice(first, units.findLastIndex((unit) => !blank(unit)) + 1);
    for (const step of [1, -1])
      for (let i = step > 0 ? 0 : units.length - 1; units[i]; i += step) {
        if (!units[i].isText || !blank(units[i])) continue;
        const rest = units[i].marks.filter(
          (mark) =>
            !/bold|italic|strike/.test(mark.type.name) ||
            (units[i - step] && mark.isInSet(units[i - step].marks)),
        );
        units[i] = units[i].mark(rest);
      }
    // 수식 둘을 붙여 쓰면 `$`가 이어져 경계를 알 수 없으므로 사이를 띄운다.
    const math = (unit?: Node) => unit?.type.name === 'inlineMath';
    units = units.flatMap((unit, i) =>
      math(unit) && math(units[i - 1]) ? [schema.text(' '), unit] : [unit],
    );
    return node.copy(Fragment.from(units));
  }
  if (node.isLeaf || node.isTextblock) return node;
  let children = node.children.map((child, i) => {
    if (name === 'table')
      return child.copy(
        Fragment.from(
          child.children.map((cell, column) =>
            schema.nodes[i ? 'tableCell' : 'tableHeader'].create(
              { ...cell.attrs, align: node.firstChild!.maybeChild(column)?.attrs.align ?? null },
              normalize(cell.firstChild!, 'cell'),
            ),
          ),
        ),
      );
    return normalize(child);
  });
  const empty = (child: Node) =>
    unfilled(child) || (child.type.name === 'paragraph' && !child.content.size);
  // 목록 항목은 문단으로 시작해야 하므로, 뒤에 문단이 이어질 때만 빈 첫 문단을 지운다.
  const needed = (i: number) =>
    name === 'listItem' &&
    !i &&
    children.slice(1).find((child) => !empty(child))?.type.name !== 'paragraph';
  const filled = children.filter((child, i) => !empty(child) || needed(i));
  children = filled.length ? filled : [schema.nodes.paragraph.create()];
  if (!/List$/.test(name)) return node.copy(Fragment.from(children));
  // 문단이 이어지는 항목이 있으면 띄운 목록이 되고, 사이가 하나도 없으면 띄울 수 없다.
  const items = children.map((item) => item.children);
  const twice = items.some((list) =>
    list.some(
      (child, i) => i && child.type.name === 'paragraph' && list[i - 1].type.name === 'paragraph',
    ),
  );
  const loose = twice || (node.attrs.loose && (items.length > 1 || items[0].length > 1));
  return node.type.create({ ...node.attrs, loose }, children);
}

/** 한 묶음에서 바뀐 블록끼리 짝을 짓는다. 짝이 있으면 그 원문을 바탕으로 고친다. */
function pair(origins: Origin[], nodes: readonly Node[]) {
  const found = match<Origin | Node>(origins, nodes, (a, b) =>
    (a instanceof Node ? a : a.node).eq(b as Node),
  );
  const pools = nodes.map(() => [] as Unit[]);
  for (let from = 0, to; from < nodes.length; from = to + 1) {
    for (to = from; to < nodes.length && found[to] < 0;) to++;
    // 바뀌지 않은 앞뒤 블록 사이에 있던 것이 짝의 후보다.
    const base = from ? found[from - 1] + 1 : 0;
    const rest = origins.slice(base, to < nodes.length ? found[to] : undefined);
    const pool = rest.flatMap(collect);
    let next = 0;
    for (let i = from; i < to; i++) {
      pools[i] = pool;
      const at = rest.findIndex(
        ({ node }, k) =>
          k >= next &&
          node.type === nodes[i].type &&
          (rest.length === to - from ? k === i - from : similar(node, nodes[i])),
      );
      if (at < 0) continue;
      found[i] = base + at;
      next = at + 1;
    }
  }
  return { found, pools };
}
function similar(a: Node, b: Node) {
  const [x, y] = [a.textContent, b.textContent];
  return !x || !y || x[0] === y[0] || x.at(-1) === y.at(-1);
}

/** 블록의 첫 줄에서 블록 앞에 있는 들여쓰기. 앞에 다른 기호가 있으면 대신할 값을 쓴다. */
function margin(source: string, { start }: Origin, other: string) {
  const line = source.slice(source.lastIndexOf('\n', start - 1) + 1, start);
  return /^[ \t>]*$/.test(line) ? line : other;
}
/** 앞 블록이 원문의 앞 블록과 같은 자리에 있거나 같은 종류이면 그 사이의 원문을 쓴다. */
function gapBefore(
  source: string,
  origins: Origin[],
  nodes: readonly Node[],
  found: number[],
  i: number,
) {
  const before = origins[found[i] - 1];
  if (!before || (found[i - 1] !== found[i] - 1 && before.node.type !== nodes[i - 1].type)) return;
  return source.slice(before.end, origins[found[i]].start);
}

/** 바뀐 블록을 원문 위에 고쳐 쓴다. 원문을 살릴 수 없으면 새로 쓴다. */
function patch(source: string, origin: Origin | undefined, node: Node, pool: Unit[]): string {
  const prefix = origin?.prefix ?? '';
  const text = (block: Node) => reuse(source, block, pool);
  const indent = (value: string, by: string) =>
    value.replace(/\n(?!$)/g, `\n${by}`).replace(/\n[ \t>]+(?=\n)/g, (line) => line.trimEnd());
  const whole = () => indent(fresh(node, text), prefix);
  if (!origin || origin.node.type !== node.type) return whole();
  const { start, end, inner, children } = origin;
  const name = node.type.name;
  if (name === 'paragraph' || name === 'heading') {
    if (!inner || !origin.node.sameMarkup(node) || !node.content.size) return whole();
    const value = fresh(node, text).replace(name === 'heading' ? /^#+ / : '', '');
    return source.slice(start, inner[0]) + indent(value, prefix) + source.slice(inner[1], end);
  }
  const fence = /^(?:`{3,}|~{3,}).*\n/.exec(source.slice(start, end));
  if (name === 'codeBlock' && fence && origin.node.sameMarkup(node)) {
    const close = source.slice(source.lastIndexOf('\n', end - 1) + 1, end);
    return `${fence[0]}${prefix}${indent(node.textContent, prefix)}\n${close}`;
  }
  if (!children.length || !origin.node.sameMarkup(node)) return whole();
  const { found, pools } = pair(children, node.children);
  const between = (i: number, other: string) =>
    gapBefore(source, children, node.children, found, i) ?? other;
  const unchanged = (i: number) => found[i] >= 0 && children[found[i]].node.eq(node.child(i));

  if (name === 'table') {
    const aligns = (row: Node) => row.children.map((cell) => cell.attrs.align).join();
    if (
      found[0] !== 0 ||
      node.children.some((row) => aligns(row) !== aligns(origin.node.firstChild!))
    )
      return whole();
    const divider = source.slice(children[0].end, children[1]?.start ?? end).trimEnd();
    const write = (cell: Node, units: Unit[]) => {
      const row = {
        type: 'tableRow',
        children: [
          { type: 'tableCell', children: phrasing(reuse(source, cell.firstChild!, units)) },
        ],
      };
      return print([{ type: 'table', align: [null], children: [row] }])
        .split('\n')[0]
        .slice(1, -1)
        .trim();
    };
    const rows = node.children.map((row, y) => {
      if (unchanged(y)) return original(source, children[found[y]]);
      const old = found[y] < 0 ? undefined : children[found[y]];
      if (!old?.children.length)
        return `| ${row.children.map((cell) => write(cell, pools[y])).join(' | ')} |`;
      let at = old.start;
      const parts = row.children.map((cell, x) => {
        const before = old.children[x];
        if (before.node.eq(cell)) return '';
        const value = write(cell, collect(before));
        const box = source.slice(before.start, before.end);
        const [, open, close] = /^(\|?)[^]*?(\|?)$/.exec(box)!;
        const [from, to] = before.inner ?? [before.start, before.end];
        const lead = source.slice(at, from);
        at = to;
        return before.inner ? lead + value : `${lead}${open} ${value} ${close}`;
      });
      return parts.join('') + source.slice(at, old.end);
    });
    return rows
      .map(
        (row, y) => (y === 1 ? `${divider}\n${prefix}` : y ? between(y, `\n${prefix}`) : '') + row,
      )
      .join('')
      .concat(rows.length === 1 ? divider : '');
  }

  if (name === 'listItem' || name === 'blockquote') {
    const inside = children[0].prefix;
    const loose = name === 'blockquote' || /\n[ \t>]*\n/.test(source.slice(start, end));
    const gap = loose ? `\n${inside.trimEnd()}\n${inside}` : `\n${inside}`;
    const parts = node.children.map((child, i) => {
      const value = unchanged(i)
        ? original(source, children[found[i]])
        : found[i] < 0
          ? indent(
              fresh(child, (block) => reuse(source, block, pools[i])),
              inside,
            )
          : patch(source, children[found[i]], child, pools[i]);
      return (i ? between(i, gap) : '') + value;
    });
    return source.slice(start, children[0].start) + parts.join('');
  }

  // 목록: 항목마다 기호와 내용을 나누어 쓴다. 번호가 차례대로 매겨져 있었으면 다시 매긴다.
  const markers = children.map((item) => {
    const head = source.slice(item.start, item.children[0]?.start ?? item.end);
    return item.children.length ? head : `${head.trim()} `;
  });
  const numbers = markers.map((marker) => parseInt(marker, 10));
  const ordered = name === 'orderedList';
  const counted = ordered && numbers.every((number, i) => !i || number === numbers[i - 1] + 1);
  const outside = margin(source, children[0], prefix);
  const gap = node.attrs.loose ? `\n${prefix.trimEnd()}\n${outside}` : `\n${outside}`;
  let last = numbers[0] - 1;
  const items = node.children.map((item, i) => {
    const old = found[i] < 0 ? undefined : children[found[i]];
    const before = markers[old ? found[i] : 0];
    let marker = before;
    if (counted) marker = before.replace(/^\d+/, String(numbers[0] + i));
    else if (ordered && !old)
      marker = before.replace(/^\d+/, String(numbers[1] === numbers[0] ? last : last + 1));
    last = parseInt(marker, 10);
    const space = i ? between(i, gap) : '';
    const inside = outside + ' '.repeat(marker.length);
    if (!old) {
      const body = item.children.map((child) =>
        fresh(child, (block) => reuse(source, block, pools[i])),
      );
      return space + marker + indent(body.join(node.attrs.loose ? '\n\n' : '\n'), inside);
    }
    const value = unchanged(i)
      ? original(source, children[found[i]])
      : patch(source, old, item, pools[i]);
    const shift = marker.length - before.length;
    const body = value.slice(old.children.length ? before.length : value.length);
    return (
      space + marker + (shift > 0 ? body.replace(/\n(?=[^\n])/g, `\n${' '.repeat(shift)}`) : body)
    );
  });
  return items.join('');
}

const original = (source: string, { start, end }: Origin) => source.slice(start, end);
/** 앞의 번호 목록과 합쳐지지 않게 번호 뒤의 기호만 바꾼다. */
function renumber(source: string, list: Origin) {
  let at = list.start;
  const parts = list.children.map((item) => {
    const before = source.slice(at, item.start);
    at = item.end;
    const swap = (_: string, number: string, mark: string) => number + (mark === '.' ? ')' : '.');
    return before + original(source, item).replace(/^(\d+)([.)])/, swap);
  });
  return parts.join('') + source.slice(at, list.end);
}
const listsTouch = (a: Node, b: Node) => a.type === b.type && /List$/.test(a.type.name);
/** 글로만 적은 주소도 Markdown에서는 링크가 되므로 비교할 때는 같게 본다. */
function unlinked(node: Node) {
  const link = node.marks.find(({ type }) => type.name === 'link');
  const same = ['', 'http://', 'mailto:'].some((head) => link?.attrs.href === head + node.text);
  return link && same ? node.mark(link.removeFromSet(node.marks)) : node;
}
/** 안쪽 목록을 띄우면 바깥 목록도 띄운 것으로 읽히므로 비교할 때는 같게 본다. */
function spread(node: Node): Node {
  if (node.isTextblock) return node.copy(Fragment.from(node.children.map(unlinked)));
  if (node.isLeaf) return node;
  const children = node.children.map(spread);
  let loose = node.attrs.loose;
  for (const child of children)
    child.descendants((inner) => {
      loose ||= inner.attrs.loose;
    });
  return node.type.create('loose' in node.attrs ? { ...node.attrs, loose } : node.attrs, children);
}
/** 맞닿은 목록은 Markdown에서 한 목록이 된다. 번호가 달라지지 않으면 합쳐서 비교한다. */
function join(nodes: Node[]) {
  const list: [Node, number][] = [];
  nodes.forEach((node, i) => {
    const last = list.at(-1);
    const follows =
      last &&
      listsTouch(last[0], node) &&
      (node.type.name === 'bulletList' ||
        node.attrs.start === last[0].attrs.start + last[0].childCount);
    if (!follows) return void list.push([node, i]);
    const loose = last[0].attrs.loose || node.attrs.loose;
    const attrs = { ...last[0].attrs, loose };
    last[0] = node.type.create(attrs, last[0].content.append(node.content));
  });
  return list;
}

export class Unsafe extends Error {}

/** 편집한 문서를 Markdown으로 쓴다. 다시 읽은 결과가 화면과 다르면 저장하지 않도록 오류를 낸다. */
export function write({ source, doc, blocks }: Document, edited: Node): string {
  if (edited.eq(doc)) return source;
  const schema = edited.type.schema;
  const before = match<Node>(doc.children, edited.children, (a, b) => a.eq(b));
  const nodes = edited.children.flatMap((child, i) => {
    if (before[i] >= 0 && blocks.length) return [child];
    const node = normalize(child);
    return unfilled(node) || (node.type.name === 'paragraph' && !node.content.size) ? [] : [node];
  });
  const { found, pools } = pair(blocks, nodes);
  const same = (i: number) => found[i] >= 0 && blocks[found[i]].node.eq(nodes[i]);
  // 다시 읽어 달라진 블록만 단계를 올려 새로 쓴다. 0: 원문을 고침, 1: 새로 씀, 2: 글도 새로 씀, 3: 다른 기호
  const levels = nodes.map(() => 0);
  const attempt = () => {
    const parts = nodes.map((node, i) => {
      const origin = found[i] < 0 ? undefined : blocks[found[i]];
      const near = Math.max(levels[i], levels[i - 1] ?? 0);
      const other =
        (i && listsTouch(nodes[i - 1], node) ? '\n' : '\n\n') +
        (origin && levels[i] === 0 ? margin(source, origin, '') : '');
      const gap = (i && near < 2 && gapBefore(source, blocks, nodes, found, i)) || other;
      const text = (block: Node) => reuse(source, block, pools[i]);
      const write = () => {
        if (same(i)) return levels[i] ? renumber(source, origin!) : original(source, origin!);
        if (!levels[i]) return patch(source, origin, node, pools[i]);
        return fresh(node, levels[i] === 1 ? text : pieces, levels[i] === 3);
      };
      return (i ? gap : '') + write().replaceAll(kept, '\n');
    });
    const lead = source.slice(0, blocks[0]?.start ?? source.length);
    const tail = blocks.length ? source.slice(blocks.at(-1)!.end) : '';
    return (
      (lead.trim() ? '' : lead) + parts.join('') + (blocks.length ? tail : nodes.length ? '\n' : '')
    );
  };
  for (;;) {
    const result = attempt();
    const again = join(build(result, schema).map(({ node }) => spread(normalize(node))));
    const expected = join(nodes.map((node) => spread(normalize(node))));
    const wrong = expected.findIndex(([node], i) => !again[i]?.[0].eq(node));
    if (wrong < 0 && again.length === expected.length) return result;
    // 옆 블록과 합쳐지거나 나뉘었을 수 있으므로 앞뒤의 바뀐 블록까지 살핀다.
    const at = wrong < 0 ? nodes.length - 1 : expected[wrong][1];
    const all = [at, at - 1, at + 1].filter((i) => nodes[i] && levels[i] < 3);
    const near = all.filter((i) => !same(i));
    // 바뀌지 않은 두 목록이 맞닿았을 때만 뒤 목록의 번호 기호를 바꾼다.
    if (!near.length)
      near.push(...all.filter((i) => i && !levels[i] && listsTouch(nodes[i - 1], nodes[i])));
    if (!near.length) throw new Unsafe('Markdown으로 옮기면 내용이 달라집니다.');
    levels[near[0]]++;
  }
}
