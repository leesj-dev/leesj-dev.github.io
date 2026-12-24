// Markdown을 치면 서식으로 바꾼다. 판정은 Pandoc과 Obsidian의 규칙을 따르고, 사이트의 파서와 결과가 같아야 한다.
import { Extension, InputRule, wrappingInputRule } from '@tiptap/core';
import { Plugin, PluginKey, Selection, type Transaction } from '@tiptap/pm/state';

/** 백슬래시를 앞에 붙여 글자로 적은 기호의 위치. 서식을 찾을 때 건너뛴다. */
const escapes = new PluginKey<number[]>('escapes');
/** 글이 아닌 노드와 건너뛸 기호의 자리. 길이가 같아야 위치가 어긋나지 않는다. */
const [atom, literal] = ['\uFFFC', '\uFFFB'];

type Match = RegExpExecArray;
/** 여는 기호의 바로 뒤와 닫는 기호의 바로 앞에는 빈칸이 없어야 한다. */
const marks: [RegExp, string[]][] = [
  [/(?<!`)`([^`]+)`$/, ['code']],
  [/(?<!\*)\*{3}(?![\s*])([^*]*[^\s*])\*{3}$/, ['bold', 'italic']],
  // 우리말은 조사가 붙으므로 낱말 중간에서도 바꾼다. `3*4*5`처럼 영문이나 숫자에 붙은 하나짜리는 두고 본다.
  [/(?<!\*)\*\*(?![\s*])([^*]*[^\s*])\*\*$/, ['bold']],
  [/(?<![\w*])\*(?![\s*])([^*]*[^\s*])\*$/, ['italic']],
  [/(?<![\p{L}\p{N}_])__(?![\s_])([^_]*[^\s_])__$/u, ['bold']],
  [/(?<![\p{L}\p{N}_])_(?![\s_])([^_]*[^\s_])_$/u, ['italic']],
  [/(?<!~)~~(?![\s~])([^~]*[^\s~])~~$/, ['strike']],
];
const inlineMath = /(?<![\\$])\$((?![\s$])(?:\\.|[^$\\])*(?<!\s))\$$/;
const displayMath = /(?<![\\$])\$\$([^$]*[^\s$][^$]*)\$\$$/;
/** 아직 닫지 않은 수식이나 코드 안에서는 다른 서식을 찾지 않는다. */
const unclosed = /(?<![\w\\$])\$(?![\s\d$])(?:\\.|[^$\\])*\\?$|(?<!`)`(?![\s`])[^`]*$/;

function convert(tr: Transaction, to: number, skipped: number[]) {
  const $to = tr.doc.resolve(to);
  const { parent } = $to;
  const { schema } = parent.type;
  const start = $to.start();
  const chars = parent.textBetween(0, $to.parentOffset, undefined, atom).split('');
  for (const at of skipped) if (chars[at - start]) chars[at - start] = literal;
  const text = chars.join('');
  const typed = text.at(-1)!;
  const at = (match: Match) => start + match.index;
  let match: Match | null;

  // `$5~$6`의 둘째 $는 뒤에 숫자가 오므로 수식을 닫지 않는다. 숫자를 친 뒤에야 알 수 있어 되돌린다.
  if (/\d/.test(typed)) {
    const before = text.at(-2) === atom ? tr.doc.nodeAt(to - 2) : null;
    if (before?.type.name !== 'inlineMath' || !/^\d[^\\]*$/.test(before.attrs.latex)) return;
    return void tr.replaceWith(to - 2, to - 1, schema.text(`$${before.attrs.latex}$`));
  }
  const open = unclosed.test(text.slice(0, -1));
  if (open && (!/[$`]/.test(typed) || text.endsWith('\\$'))) return;

  if ((match = /\\[\\`*_$~[\]<]$/.exec(text))) {
    tr.delete(at(match), at(match) + 1);
    return void tr.setMeta(escapes, at(match));
  }
  if ((match = displayMath.exec(text)) && !match[1].includes(atom)) {
    const latex = match[1].trim();
    const { blockMath, paragraph } = schema.nodes;
    const [depth, index] = [$to.depth - 1, $to.index(-1)];
    const alone = !match.index && $to.parentOffset === parent.content.size;
    const fits = $to.node(depth).canReplaceWith(index, index + 1, blockMath);
    if (!alone || parent.type !== paragraph || !fits)
      return void tr.replaceWith(at(match), to, schema.nodes.inlineMath.create({ latex }));
    const from = $to.before();
    tr.replaceWith(from, $to.after(), blockMath.create({ latex }));
    if (!tr.doc.resolve(from + 1).nodeAfter?.isTextblock) tr.insert(from + 1, paragraph.create());
    return void tr.setSelection(Selection.near(tr.doc.resolve(from + 1)));
  }
  if ((match = inlineMath.exec(text)) && !match[1].includes(atom))
    return void tr.replaceWith(at(match), to, schema.nodes.inlineMath.create({ latex: match[1] }));

  for (const [pattern, names] of marks) {
    if (!(match = pattern.exec(text))) continue;
    if (names[0] === 'code' && match[1].includes(atom)) return;
    const side = (match[0].length - match[1].length) / 2;
    const [from, end] = [at(match), at(match) + match[1].length];
    tr.delete(to - side, to).delete(from, from + side);
    for (const name of names) tr.addMark(from, end, schema.marks[name].create());
    for (const name of names) tr.removeStoredMark(schema.marks[name]);
    return;
  }

  const link = (from: number, length: number, href: string) => {
    tr.addMark(from, from + length, schema.marks.link.create({ href }));
    tr.removeStoredMark(schema.marks.link);
  };
  // 주소에 괄호가 있으면 짝이 맞을 때까지 기다린다.
  match = /(?<!!)\[([^[\]]+)\]\(([^\s\uFFFB\uFFFC]+)\)$/.exec(text);
  if (match && match[2].split('(').length === match[2].split(')').length) {
    const [from, label] = [at(match), match[1].length];
    tr.delete(from + 1 + label, to).delete(from, from + 1);
    return link(from, label, match[2]);
  }
  if ((match = /<(https?:\/\/[^\s<>\uFFFB\uFFFC]+)>$/.exec(text))) {
    tr.delete(to - 1, to).delete(at(match), at(match) + 1);
    link(at(match), match[1].length, match[1]);
  }
}

export const Typing = Extension.create({
  name: 'typing',
  priority: 1000,
  addInputRules() {
    const { editor } = this;
    return [
      // 글이 아닌 노드가 섞여도 위치를 맞출 수 있도록 마지막 글자만 받고 나머지는 직접 찾는다.
      new InputRule({
        find: /[\\`*_$~[\]<>)\d]$/,
        handler({ state, range }) {
          convert(state.tr, range.to, escapes.getState(editor.state) ?? []);
        },
      }),
      wrappingInputRule({
        find: /^\s*(\d{1,9})\)\s$/,
        type: editor.schema.nodes.orderedList,
        getAttributes: ([, number]) => ({ start: Number(number) }),
        joinPredicate: ([, number], { childCount, attrs }) =>
          childCount + attrs.start === Number(number),
      }),
    ];
  },
  addProseMirrorPlugins: () => [
    new Plugin<number[]>({
      key: escapes,
      state: {
        init: () => [],
        apply(tr, list) {
          const kept = list.flatMap((at) => {
            const { pos, deletedAfter } = tr.mapping.mapResult(at);
            return deletedAfter ? [] : [pos];
          });
          const added = tr.getMeta(escapes);
          return added === undefined ? kept : [...kept, added];
        },
      },
    }),
  ],
});
/** 입력 규칙을 켤 확장. 굵게, 기울임, 취소선, 코드는 Typing이 대신한다. */
export const typed =
  'typing heading bulletList orderedList blockquote codeBlock horizontalRule image'.split(' ');
