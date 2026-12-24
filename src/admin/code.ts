// 편집기의 코드 블록. 오른쪽 위에서 언어를 고른다.
import { Extension } from '@tiptap/core';
import { Plugin } from '@tiptap/pm/state';
import type { NodeViewConstructor } from '@tiptap/pm/view';
import { combobox } from '../components/ui/listbox';

const languages =
  'c cpp css glsl html java javascript json jsx kotlin latex markdown python rust sh sql swift toml tsx typescript xml yaml'.split(
    ' ',
  );

const view: NodeViewConstructor = (node, editor, getPos) => {
  const dom = document.createElement('div');
  const pre = document.createElement('pre');
  const contentDOM = document.createElement('code');
  const bar = document.createElement('div');
  const input = document.createElement('input');
  dom.className = 'relative';
  bar.contentEditable = 'false';
  bar.className = 'absolute top-1.5 right-1.5 z-1';
  Object.assign(input, {
    value: node.attrs.language ?? '',
    placeholder: '언어',
    ariaLabel: '언어',
    role: 'combobox',
    autocomplete: 'off',
    spellcheck: false,
    className:
      'field-sizing-content h-6 max-w-60 min-w-10 cursor-pointer rounded-sm bg-muted px-2 text-right text-xs text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus:cursor-text focus:bg-background focus:text-foreground focus:ring-2 focus:ring-ring/50',
  });
  bar.append(input);
  pre.append(contentDOM);
  dom.append(bar, pre);

  combobox(input, () => languages);
  input.addEventListener('change', () => {
    const at = getPos();
    const language = input.value.trim() || null;
    if (at === undefined || language === node.attrs.language) return;
    editor.dispatch(editor.state.tr.setNodeAttribute(at, 'language', language));
  });
  // 누르고 바로 적으면 적혀 있던 언어를 바꾼다.
  input.addEventListener('click', () => input.select());
  // 언어를 정하면 코드로 돌아간다.
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) editor.focus();
  });
  return {
    dom,
    contentDOM,
    update(next) {
      if (next.type !== node.type) return false;
      node = next;
      if (document.activeElement !== input) input.value = node.attrs.language ?? '';
      return true;
    },
    stopEvent: ({ target }) => bar.contains(target as Node),
    ignoreMutation: ({ target }) => bar.contains(target),
  };
};

export const CodeView = Extension.create({
  name: 'codeView',
  addProseMirrorPlugins: () => [new Plugin({ props: { nodeViews: { codeBlock: view } } })],
});
