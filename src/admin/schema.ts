// 글 편집기의 문서 구조. 수식 입력 규칙과 목록 정리는 JBL의 편집기에서 옮겼다.
// Markdown으로 저장할 수 없는 서식(밑줄, 첨자, 셀 병합, 이미지 크기)은 두지 않는다.
import { Extension, InputRule, Node, getSchema, type Editor, type Extensions } from '@tiptap/core';
import Code from '@tiptap/extension-code';
import Image, { type ImageOptions } from '@tiptap/extension-image';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import { Plugin, TextSelection } from '@tiptap/pm/state';
import { canJoin } from '@tiptap/pm/transform';
import StarterKit from '@tiptap/starter-kit';
import katex from 'katex';

/** 원문만 들고 있는 노드. 수식과, 편집기가 표현하지 못하는 Markdown에 쓴다. */
function source(
  name: string,
  key: string,
  inline: boolean,
  draw: (dom: HTMLElement, text: string) => void,
) {
  return Node.create({
    name,
    group: inline ? 'inline' : 'block',
    inline,
    atom: true,
    addAttributes: () => ({
      [key]: { default: '', parseHTML: (element: HTMLElement) => element.dataset.source ?? '' },
    }),
    parseHTML: () => [{ tag: `[data-node="${name}"]` }],
    renderHTML: ({ node }) => [
      inline ? 'span' : 'div',
      { 'data-node': name, 'data-source': node.attrs[key] },
      node.attrs[key],
    ],
    addNodeView:
      () =>
      ({ node }) => {
        const dom = document.createElement(inline ? 'span' : 'div');
        dom.dataset.node = name;
        draw(dom, node.attrs[key]);
        return { dom };
      },
  });
}
const math = (displayMode: boolean) => (dom: HTMLElement, text: string) =>
  katex.render(text, dom, { displayMode, throwOnError: false, strict: 'ignore' });
const raw = (dom: HTMLElement, text: string) => {
  dom.append(Object.assign(document.createElement('code'), { textContent: text }));
};

/** `$...$`를 치면 인라인 수식이 된다. */
const InlineMath = source('inlineMath', 'latex', true, math(false)).extend({
  addInputRules() {
    return [
      new InputRule({
        find: /(^|[^$\\])(\$([^$\s](?:[^$\n]*[^$\s])?)\$)$/,
        handler: ({ state, range, match }) => {
          const start = range.from + match[1].length;
          state.tr.replaceWith(start, range.to, this.type.create({ latex: match[3] }));
        },
      }),
    ];
  },
});
/** 한 줄에 `$$...$$`를 치면 블록 수식이 된다. */
const BlockMath = source('blockMath', 'latex', false, math(true)).extend({
  addInputRules() {
    return [
      new InputRule({
        find: /^\$\$([^$]+)\$\$$/,
        handler: ({ state, match }) => {
          const { $from } = state.selection;
          const node = this.type.create({ latex: match[1].trim() });
          state.tr.replaceWith($from.before(), $from.after(), node);
        },
      }),
    ];
  },
});

/** 두 번 Enter로 목록을 벗어나 생긴 빈 문단을 지울 때 같은 종류의 인접한 목록을 합친다. */
const ListNormalization = Extension.create({
  name: 'listNormalization',
  priority: 200,
  addKeyboardShortcuts() {
    return {
      Backspace: ({ editor }: { editor: Editor }) => {
        const { state, view } = editor;
        const { $from, empty } = state.selection;
        if (!empty || $from.depth < 1) return false;
        if ($from.parent.type.name !== 'paragraph' || $from.parent.content.size > 0) return false;
        const parent = $from.node($from.depth - 1);
        const index = $from.index($from.depth - 1);
        if (index === 0 || index >= parent.childCount - 1) return false;
        const type = parent.child(index - 1).type;
        if (!['bulletList', 'orderedList'].includes(type.name)) return false;
        if (type !== parent.child(index + 1).type) return false;
        const start = $from.before();
        const target = TextSelection.findFrom(state.doc.resolve(start - 1), -1, true);
        if (!target) return false;
        const tr = state.tr.delete(start, $from.after());
        if (canJoin(tr.doc, start)) tr.join(start);
        view.dispatch(tr.setSelection(TextSelection.create(tr.doc, target.from)));
        return true;
      },
    };
  },
});

/** 항목 사이를 띄운 목록인지. 사이트에서는 띄운 목록의 항목만 문단 간격을 갖는다. */
const LooseList = Extension.create({
  name: 'looseList',
  addGlobalAttributes: () => [
    {
      types: ['bulletList', 'orderedList'],
      attributes: {
        loose: {
          default: false,
          parseHTML: (element) => element.hasAttribute('data-loose'),
          renderHTML: ({ loose }) => (loose ? { 'data-loose': '' } : {}),
        },
      },
    },
  ],
});

/** Markdown 표처럼 첫 줄만 제목으로 두고 정렬은 열마다 하나로 맞춘다. 줄을 더하거나 지웠을 때 필요하다. */
const TableNormalization = Extension.create({
  name: 'tableNormalization',
  addProseMirrorPlugins: () => [
    new Plugin({
      appendTransaction(transactions, _, { doc, tr, schema }) {
        if (!transactions.some(({ docChanged }) => docChanged)) return;
        doc.descendants((table, start) => {
          if (table.type.name !== 'table') return !table.isTextblock;
          table.forEach((row, offset, i) => {
            const type = schema.nodes[i ? 'tableCell' : 'tableHeader'];
            row.forEach((cell, inner, column) => {
              const align = table.firstChild!.maybeChild(column)?.attrs.align ?? null;
              if (cell.type !== type || cell.attrs.align !== align)
                tr.setNodeMarkup(start + offset + inner + 2, type, { ...cell.attrs, align });
            });
          });
          return false;
        });
        return tr.docChanged ? tr : undefined;
      },
    }),
  ],
});

const plain = { default: 1, parseHTML: () => 1, renderHTML: () => ({}) };
const cell = {
  content: 'paragraph',
  addAttributes(this: { parent?: (() => object) | null }) {
    return { ...this.parent?.(), colspan: plain, rowspan: plain };
  },
};

/** 화면에서는 글 폴더에 있는 이미지도 보이도록 주소를 바꾸어 읽는다. 문서에는 적힌 주소가 남는다. */
const PostImage = Image.extend<ImageOptions & { resolve: (src: string) => string }>({
  addOptions() {
    return { ...this.parent!(), resolve: (src) => src };
  },
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('img');
      const { src, alt, title } = node.attrs;
      Object.assign(dom, { src: this.options.resolve(src), alt: alt ?? '', title: title ?? '' });
      return { dom };
    };
  },
});

export const createExtensions = (resolve = (src: string) => src): Extensions => [
  StarterKit.configure({
    underline: false,
    code: false,
    link: {
      openOnClick: false,
      autolink: true,
      linkOnPaste: true,
      defaultProtocol: 'https',
      HTMLAttributes: { target: null, rel: null },
    },
  }),
  // 굵은 글씨와 링크 안에도 코드를 쓸 수 있어야 기존 글을 그대로 표현한다.
  Code.extend({ excludes: '' }),
  PostImage.configure({ inline: true, resolve }),
  Table.configure({ resizable: false }),
  TableRow,
  TableHeader.extend(cell),
  TableCell.extend(cell),
  InlineMath,
  BlockMath,
  source('rawInline', 'source', true, raw),
  source('rawBlock', 'source', false, raw),
  ListNormalization,
  TableNormalization,
  LooseList,
];
/** 변환과 테스트에 쓰는 문서 구조. 편집기의 문서도 이 구조로 옮겨 저장한다. */
export const schema = getSchema(createExtensions());
