// 글 편집기. 도구 모음과 수식 입력 상자의 동작은 JBL의 본문 편집기에서 옮겼다.
import { Editor } from '@tiptap/core';
import { Fragment, Node, type ResolvedPos } from '@tiptap/pm/model';
import { NodeSelection, Selection, TextSelection } from '@tiptap/pm/state';
import { dropdown } from '../components/ui/listbox';
import { $ } from './client';
import { read, toMarkdown, toSlice } from './clipboard';
import { CodeView } from './code';
import { highlight } from './highlight';
import { open, type Document } from './markdown';
import { createExtensions, schema } from './schema';
import { typed } from './typing.ts';

interface Options {
  change: () => void;
  blur: () => void;
  /** 파일을 저장하고 글에 적을 주소를 돌려준다. */
  upload: (file: File) => Promise<string>;
  fail: (message: string) => void;
}
/** close는 커서를 옮길 자리가 있으면 돌려준다. */
type Panel = { close: () => number | void; place: () => void };

export function createEditor(element: HTMLElement, options: Options) {
  const [toolbar, panelBox] = [$('#toolbar'), $('#panel')];
  const field = panelBox.querySelector('textarea')!;
  const paint = highlight(field, panelBox.querySelector('pre')!, 'tex');
  const style = $<HTMLButtonElement>('#style');
  const styles = [...style.querySelectorAll<SVGElement>('[data-level]')];
  const images = $<HTMLInputElement>('#images');
  let base = '';
  let panel: Panel | undefined;

  const editor = new Editor({
    element,
    extensions: [
      ...createExtensions((src) =>
        /^(?:[a-z]+:|\/)/i.test(src) ? src : base + encodeURI(decodeURI(src.replace(/^\.\//, ''))),
      ),
      CodeView,
    ],
    enableInputRules: typed,
    // 붙여 넣은 서식 있는 글에서는 주소만 링크로 바꾼다.
    enablePasteRules: ['link'],
    editorProps: {
      attributes: { class: 'article', spellcheck: 'false', 'aria-label': '본문' },
      handleClickOn(_, __, node, at, ___, direct) {
        if (direct) edit(node, at);
        return false;
      },
      // 방향키로 고른 수식은 Enter로 열고, `$$`만 적은 줄에서는 블록 수식을 넣는다.
      handleKeyDown(_, event) {
        const { selection } = editor.state;
        if (event.key !== 'Enter' || event.isComposing) return false;
        const { $from, empty } = selection;
        if (
          empty &&
          $from.parent.type.name === 'paragraph' &&
          $from.parent.textContent === '$$' &&
          $from.parent.content.size === 2
        ) {
          editor.commands.deleteRange({ from: $from.start(), to: $from.end() });
          insertMath(true);
          return true;
        }
        if (!(selection instanceof NodeSelection) || !editable(selection.node)) return false;
        edit(selection.node, selection.from);
        return true;
      },
      handlePaste(_, event) {
        const files = pictures(event.clipboardData?.files);
        // 표나 글을 복사하면 그림도 함께 들어 있을 수 있다. 글이 있으면 글을 붙여 넣는다.
        if (files.length && !event.clipboardData?.getData('text/plain').trim()) {
          insertImages(files);
          return true;
        }
        return pasteMarkdown(event.clipboardData);
      },
      clipboardTextSerializer: ({ content }) => toMarkdown(content, schema),
    },
    onUpdate: () => options.change(),
    onBlur: () => options.blur(),
    onTransaction: () => refresh(),
  });
  /** 서식 없이 복사한 글은 Markdown으로 읽는다. 처리하지 않았으면 거짓을 돌려준다. */
  function pasteMarkdown(data: DataTransfer | null) {
    const { $from, from, to } = editor.state.selection;
    const text = data?.getData('text/plain') ?? '';
    // VS Code는 색을 입힌 HTML을 함께 주지만 내용은 원문이다.
    const rich = data?.getData('text/html') && !data.types.includes('vscode-editor-data');
    // 주소 하나는 고른 글에 링크로 걸 수 있게 편집기에 맡긴다.
    if (rich || $from.parent.type.spec.code || !text.trim() || URL.canParse(text.trim()))
      return false;
    const parsed = read(text, schema);
    if (!parsed) return false;
    const single = parsed.childCount === 1 && parsed.firstChild!.type.name === 'paragraph';
    if (inTable($from) && !single) return false;
    const slice = toSlice(Node.fromJSON(editor.schema, parsed.toJSON()));
    editor.view.dispatch(editor.state.tr.replaceRange(from, to, slice).scrollIntoView());
    return true;
  }
  const pictures = (files?: Iterable<File>) =>
    [...(files ?? [])].filter((file) => file.type.startsWith('image/'));

  /** 문서가 바뀌어도 같은 노드를 가리키는 위치 */
  function track(position: number) {
    let at = position;
    const move = ({ transaction }: { transaction: { mapping: { map(at: number): number } } }) => {
      at = transaction.mapping.map(at);
    };
    editor.on('transaction', move);
    return {
      get at() {
        return at;
      },
      set at(next) {
        at = next;
      },
      stop: () => editor.off('transaction', move),
    };
  }

  /** 노드나 선택한 글 아래에 입력 상자를 연다. 자리가 모자라면 위에 놓는다. */
  function show(
    label: string,
    value: string,
    anchor: () => DOMRect,
    {
      input,
      close,
      button: shown = 'done',
      math = '',
    }: {
      input?: () => void;
      close: Panel['close'];
      button?: string;
      math?: string;
    },
  ) {
    panel?.close();
    field.value = value;
    field.setAttribute('aria-label', label);
    field.placeholder = label;
    for (const button of panelBox.querySelectorAll('button')) button.hidden = button.id !== shown;
    panelBox.toggleAttribute('data-math', Boolean(math));
    paint();
    const place = () => {
      const [target, frame] = [anchor(), panelBox.parentElement!.getBoundingClientRect()];
      const { offsetWidth: width, offsetHeight: height } = panelBox;
      // 블록 수식은 가운데에 그려지므로 상자도 가운데에 맞춘다.
      const start = math === 'blockMath' ? target.left + (target.width - width) / 2 : target.left;
      const left = Math.max(0, Math.min(start - frame.left, frame.width - width));
      const above = target.bottom + height + 16 > innerHeight && target.top - height - 16 > 0;
      const top = above ? target.top - height - 8 : target.bottom + 8;
      panelBox.style.translate = `${left}px ${top - frame.top}px`;
    };
    field.oninput = () => {
      input?.();
      place();
    };
    panel = {
      place,
      close() {
        panel = undefined;
        panelBox.hidden = true;
        return close();
      },
    };
    panelBox.hidden = false;
    place();
  }
  /** 상자를 닫고 이어서 적을 수 있게 한다. 고친 노드를 고른 채로 두면 다음 글자가 노드를 지운다. */
  function finish() {
    const at = panel?.close();
    const { doc, tr } = editor.state;
    if (typeof at === 'number')
      editor.view.dispatch(tr.setSelection(Selection.near(doc.resolve(at))));
    editor.view.focus();
  }
  $('#done').onclick = finish;
  field.onkeydown = (e) => {
    if (e.isComposing) return;
    if (e.key !== 'Escape' && (e.key !== 'Enter' || e.shiftKey)) return;
    e.preventDefault();
    finish();
  };
  addEventListener('pointerdown', ({ target }) => {
    if (panel && !panelBox.contains(target as Element)) panel.close();
  });

  const editable = ({ type }: Node) => /Math$|^raw/.test(type.name);
  /** 수식, 이미지, 원문 노드를 고치는 상자를 연다. */
  function edit(node: Node, position: number) {
    const name = node.type.name;
    const key = {
      image: 'alt',
      inlineMath: 'latex',
      blockMath: 'latex',
      rawInline: 'source',
      rawBlock: 'source',
    }[name];
    if (!key) return;
    const place = track(position);
    const current = () => {
      const found = editor.state.doc.nodeAt(place.at);
      return found?.type.name === name ? found : undefined;
    };
    const dom = () => editor.view.nodeDOM(place.at) as HTMLElement | null;
    const update = () => {
      const found = current();
      if (!found) return;
      const attrs = { ...found.attrs, [key]: field.value || (name === 'image' ? null : '') };
      editor.view.dispatch(editor.state.tr.setNodeMarkup(place.at, null, attrs, found.marks));
    };
    const labels = { alt: '이미지 설명', latex: 'LaTeX 수식', source: 'Markdown 원문' };
    show(
      labels[key as keyof typeof labels],
      node.attrs[key] ?? '',
      () => (dom() ?? element).getBoundingClientRect(),
      {
        // 원문은 다 고친 뒤에 다시 읽는다.
        input: key === 'source' ? undefined : update,
        close() {
          const found = current();
          place.stop();
          if (!found || key === 'alt') return;
          const end = place.at + found.nodeSize;
          if (!field.value.trim()) {
            editor.view.dispatch(editor.state.tr.delete(place.at, end));
            return place.at;
          }
          if (key === 'source' && field.value !== found.attrs.source)
            return reread(found, place.at, field.value);
          return end;
        },
        button: name === 'image' ? 'replace' : 'done',
        math: key === 'latex' ? name : '',
      },
    );
    if (name === 'image') return;
    field.focus();
    // 노드를 눌러 열면 편집기가 초점을 다시 가져가므로 한 번 더 옮긴다.
    requestAnimationFrame(() => field.focus());
  }
  /** 고친 원문을 다시 읽어 표현할 수 있는 만큼 편집기 노드로 바꾼다. */
  function reread(node: Node, at: number, source: string) {
    const parsed = open(`${source}\n`, schema)?.doc;
    const own = parsed && Node.fromJSON(editor.schema, parsed.toJSON());
    const same = editor.schema.nodes[node.type.name].create({ source });
    const single = own?.childCount === 1 && own.firstChild!.type.name === 'paragraph';
    const content = !node.isInline ? own?.content : single ? own.firstChild!.content : undefined;
    const tr = editor.state.tr.replaceWith(at, at + node.nodeSize, content ?? Fragment.from(same));
    editor.view.dispatch(tr);
    return tr.mapping.map(at + node.nodeSize);
  }
  $('#replace').onclick = () => {
    const { selection } = editor.state;
    if (!(selection instanceof NodeSelection) || selection.node.type.name !== 'image') return;
    const place = track(selection.from);
    images.multiple = false;
    images.onchange = async () => {
      const [file] = images.files!;
      images.value = '';
      if (file)
        await attempt(file, (src) => {
          const attrs = editor.state.doc.nodeAt(place.at)?.attrs;
          if (attrs)
            editor.view.dispatch(editor.state.tr.setNodeMarkup(place.at, null, { ...attrs, src }));
        });
      place.stop();
    };
    images.click();
  };

  async function attempt(file: File, insert: (src: string) => void) {
    try {
      insert(await options.upload(file));
    } catch (error) {
      options.fail(`${file.name}: ${(error as Error).message}`);
    }
  }
  const inTable = ($at: ResolvedPos) => $at.depth > 1 && /^table/.test($at.node(-1).type.name);
  /** 이미지는 빈 문단이나 새 문단에 넣는다. 표 안에서는 칸에 넣는다. */
  async function insertImages(files: File[], position = editor.state.selection.to) {
    const place = track(position);
    for (const file of files)
      await attempt(file, (src) => {
        const { tr, doc } = editor.state;
        const image = editor.schema.nodes.image.create({ src });
        const $at = doc.resolve(Math.min(place.at, doc.content.size));
        const { paragraph } = editor.schema.nodes;
        if (inTable($at) || ($at.parent.type === paragraph && !$at.parent.content.size))
          return editor.view.dispatch(tr.insert($at.pos, image));
        const at = $at.depth ? $at.after() : $at.pos;
        editor.view.dispatch(tr.insert(at, paragraph.create(null, image)));
        // 다음 이미지는 방금 넣은 이미지 뒤에 놓는다.
        place.at = at + 1;
      });
    place.stop();
  }

  function insertMath(block: boolean) {
    const { selection, doc, tr, schema } = editor.state;
    if (selection instanceof NodeSelection && /Math$/.test(selection.node.type.name))
      return edit(selection.node, selection.from);
    const { from, to, $from } = selection;
    const latex = doc.textBetween(from, to, ' ');
    if (!block || inTable($from)) {
      const node = schema.nodes.inlineMath.create({ latex });
      editor.view.dispatch(tr.replaceWith(from, to, node));
      return edit(node, from);
    }
    // 빈 문단은 수식으로 바꾸고, 글이 있으면 그 뒤에 넣는다.
    const node = schema.nodes.blockMath.create();
    const empty = $from.parent.type.name === 'paragraph' && !$from.parent.content.size;
    const at = empty && $from.depth === 1 ? $from.before() : $from.after();
    editor.view.dispatch(
      empty && $from.depth === 1 ? tr.replaceWith(at, $from.after(), node) : tr.insert(at, node),
    );
    edit(node, at);
  }

  function editLink() {
    editor.commands.extendMarkRange('link');
    const { from, to, empty } = editor.state.selection;
    const before = editor.getAttributes('link').href ?? '';
    show(
      '링크 주소',
      before,
      () => {
        const [start, end] = [editor.view.coordsAtPos(from), editor.view.coordsAtPos(to)];
        return new DOMRect(start.left, start.top, 0, end.bottom - start.top);
      },
      {
        close() {
          const href = field.value.trim();
          if (href === before) return;
          const chain = editor.chain().setTextSelection({ from, to });
          if (!href) chain.unsetLink().run();
          else if (!empty) chain.setLink({ href }).run();
          else
            chain
              .insertContent({
                type: 'text',
                text: href,
                marks: [{ type: 'link', attrs: { href } }],
              })
              .run();
        },
      },
    );
    field.focus();
  }

  const depthOf = (pattern: RegExp) => {
    const { $from } = editor.state.selection;
    let depth = $from.depth;
    while (depth > 0 && !pattern.test($from.node(depth).type.name)) depth--;
    return depth;
  };
  const listType = () => editor.state.selection.$from.node(depthOf(/List$/)).type.name;
  /** 목록을 끄면 안쪽 목록에서도 목록을 완전히 벗어난다. */
  function toggleList(name: 'bulletList' | 'orderedList') {
    if (listType() !== name) editor.chain().focus().toggleList(name, 'listItem').run();
    else {
      editor.commands.focus();
      while (depthOf(/List$/) && editor.commands.liftListItem('listItem'));
    }
  }
  /** 3×3 표를 넣는다. 표 안에서는 지금 표 뒤에 새 표를 놓는다. */
  function insertTable() {
    const depth = depthOf(/^table$/);
    const chain = editor.chain().focus();
    if (depth) {
      const after = editor.state.selection.$from.after(depth);
      chain.insertContentAt(after, { type: 'paragraph' }).setTextSelection(after + 1);
    }
    chain.insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
  }
  /** Markdown에서는 정렬을 열마다 정한다. */
  function alignColumn(align: string | null) {
    const { $from } = editor.state.selection;
    const depth = depthOf(/^table$/);
    const column = $from.index(depth + 1);
    const tr = editor.state.tr;
    $from.node(depth).forEach((row, offset) => {
      let at = $from.start(depth) + offset + 1;
      row.forEach((cell, _, index) => {
        if (index === column) tr.setNodeMarkup(at, null, { ...cell.attrs, align });
        at += cell.nodeSize;
      });
    });
    editor.view.dispatch(tr);
    editor.commands.focus();
  }

  const chain = () => editor.chain().focus();
  const commands: Record<string, () => unknown> = {
    undo: () => chain().undo().run(),
    redo: () => chain().redo().run(),
    bold: () => chain().toggleBold().run(),
    italic: () => chain().toggleItalic().run(),
    underline: () => chain().toggleUnderline().run(),
    strike: () => chain().toggleStrike().run(),
    code: () => chain().toggleCode().run(),
    link: editLink,
    bulletList: () => toggleList('bulletList'),
    orderedList: () => toggleList('orderedList'),
    blockquote: () => chain().toggleBlockquote().run(),
    codeBlock: () => chain().toggleCodeBlock().run(),
    inlineMath: () => insertMath(false),
    blockMath: () => insertMath(true),
    table: insertTable,
    rule: () => chain().setHorizontalRule().run(),
    image() {
      const at = editor.state.selection.to;
      images.multiple = true;
      images.onchange = () => {
        insertImages(pictures(images.files!), at);
        images.value = '';
      };
      images.click();
    },
    addRow: () => chain().addRowAfter().run(),
    addColumn: () => chain().addColumnAfter().run(),
    deleteRow: () => chain().deleteRow().run(),
    deleteColumn: () => chain().deleteColumn().run(),
    deleteTable: () => chain().deleteTable().run(),
    alignLeft: () => alignColumn('left'),
    alignCenter: () => alignColumn('center'),
    alignRight: () => alignColumn('right'),
  };
  const buttons = [...toolbar.querySelectorAll<HTMLButtonElement>('[data-command]')];
  for (const button of buttons) {
    // 단추를 눌러도 편집기의 선택이 풀리지 않게 한다.
    button.onmousedown = (e) => e.preventDefault();
    button.onclick = () => commands[button.dataset.command!]();
  }
  const currentLevel = () => {
    const { parent } = editor.state.selection.$from;
    return parent.type.name === 'heading' ? parent.attrs.level : 0;
  };
  dropdown(
    style,
    () =>
      styles.map((source, level) => {
        const icon = source.cloneNode(true) as SVGElement;
        icon.removeAttribute('hidden');
        icon.setAttribute('class', 'size-4 shrink-0 text-muted-foreground');
        const text = level ? `제목 ${level}` : '본문';
        return { text, icon, selected: level === currentLevel() };
      }),
    (level) => {
      if (level)
        chain()
          .setHeading({ level: level as 1 | 2 | 3 | 4 })
          .run();
      else chain().setParagraph().run();
    },
  );
  function refresh() {
    if (!buttons.length) return;
    panel?.place();
    const list = listType();
    const [table, block] = [editor.isActive('table'), editor.isActive('codeBlock')];
    for (const button of buttons) {
      const name = button.dataset.command!;
      if (name === 'undo' || name === 'redo') button.disabled = !editor.can()[name]();
      else if (/List$/.test(name)) button.ariaPressed = String(list === name);
      else if (name in editor.schema.marks || /^(blockquote|codeBlock)$/.test(name))
        button.ariaPressed = String(editor.isActive(name));
    }
    $('#table-tools').hidden = !table;
    // 제목 안에서는 그 단계의 아이콘을 보인다.
    const level = currentLevel();
    styles.forEach((icon, i) => icon.toggleAttribute('hidden', i !== level));
    style.ariaLabel = level ? `문단 종류: 제목 ${level}` : '문단 종류: 본문';
    style.toggleAttribute('data-on', level > 0);
    style.disabled = block || table;
  }

  return {
    /** 글을 연다. files는 글 폴더에 있는 이미지를 읽는 주소다. */
    load({ doc }: Document, files: string) {
      panel?.close();
      base = files;
      const state = editor.state;
      const next = Node.fromJSON(editor.schema, doc.toJSON());
      // 앞 글의 실행 취소 기록이 남지 않도록 상태를 새로 만든다.
      const fresh = (state.constructor as typeof import('@tiptap/pm/state').EditorState).create({
        doc: next,
        plugins: state.plugins,
      });
      editor.view.updateState(fresh.apply(fresh.tr.setSelection(TextSelection.atStart(next))));
      refresh();
    },
    /** 변환기가 쓰는 구조로 옮긴 지금 문서 */
    document: () => Node.fromJSON(schema, editor.getJSON()),
    drop(files: File[], event: DragEvent) {
      const at = editor.view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
      insertImages(pictures(files), at);
    },
    close: () => panel?.close(),
  };
}
