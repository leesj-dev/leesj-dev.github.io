// 편집기와 원문 칸. 편집기로 옮길 수 없는 글은 원문으로 연다.
import { $, call } from './client';
import { createEditor } from './editor';
import { highlight } from './highlight';
import { open, write, type Document } from './markdown';
import { schema } from './schema';

interface Options {
  /** 지금 연 글의 주소. 붙여 넣은 이미지의 이름을 짓는다. */
  id: () => string;
  touch: () => void;
  save: () => void;
  fail: (message: string) => void;
}
export function createPane({ id, touch, save, fail }: Options) {
  const source = $<HTMLTextAreaElement>('#source');
  const paint = highlight(source, $('#raw pre'));
  let parsed: Document | undefined;

  const editor = createEditor($('#body'), {
    change: touch,
    blur: save,
    upload: async (file) => (await call('image', file, { name: file.name, id: id() })).src,
    fail,
  });
  source.addEventListener('input', touch);
  source.onblur = save;

  return {
    /** 편집기로 열었으면 참을 돌려준다. */
    show(text: string, visual = true) {
      parsed = visual ? open(text, schema) : undefined;
      $('#visual').hidden = !parsed;
      $('#raw').hidden = Boolean(parsed);
      if (parsed) editor.load(parsed, `${location.pathname}file/${id()}/`);
      else {
        source.value = text;
        paint();
      }
      return Boolean(parsed);
    },
    text: () => (parsed ? write(parsed, editor.document()) : source.value),
    get visual() {
      return Boolean(parsed);
    },
    drop: (files: File[], event: DragEvent) => parsed && editor.drop(files, event),
    close: () => editor.close(),
  };
}
