// 글과 PASAT 화면이 함께 쓰는 목록, 저장, 이동. 고친 글은 잠시 뒤에 저장한다.
import { $, call, say } from './client';
import * as frontmatter from './frontmatter';

export type Post = { id: string; title: string; date: string } & Record<
  string,
  string | boolean | number | undefined
>;
interface Options {
  /** 원문에 새 항목을 넣을 때의 순서 */
  order: string[];
  list: (posts: Post[], covers: string[]) => void;
  /** 글 앞의 정보를 칸에 채우기 전에 부른다. */
  fill: (values: frontmatter.Fields, post: Post) => void;
  /** 본문을 연다. 알릴 것이 있으면 돌려준다. */
  open: (body: string) => string | void;
  body: () => string;
  close: () => void;
}

export function createDesk(options: Options) {
  const { order } = options;
  const [status, fields] = [$('#status'), $<HTMLFormElement>('#fields')];
  let posts: Post[] = [];
  let current: { post: Post; head: string; saved: string; version: string } | undefined;
  let timer = 0;
  let dirty = false;

  async function load() {
    const data = await call('data');
    posts = data.posts;
    options.list(posts, data.covers);
  }
  function fill() {
    const values = frontmatter.read(current!.head);
    options.fill(values, current!.post);
    for (const element of fields.elements as Iterable<HTMLInputElement>) {
      if (!element.name) continue;
      const value = values[element.name] ?? '';
      if (element.type === 'checkbox') element.checked = Boolean(value);
      else element.value = String(value);
    }
    // 초안은 사이트에 실리지 않는다.
    $('#view').hidden = Boolean(values.draft);
  }
  async function openPost(post: Post) {
    const { text, version } = await call('open', undefined, { id: post.id });
    const parts = frontmatter.split(text);
    if (!parts) throw new Error('글 앞의 정보를 읽을 수 없습니다. 파일을 직접 고쳐 주세요.');
    current = { post, head: parts.head, saved: text, version };
    dirty = false;
    $('#list').hidden = $('#title').hidden = true;
    $('#write').hidden = false;
    fill();
    say(status, options.open(parts.body) ?? '');
    scrollTo(0, 0);
  }

  function touch() {
    if (!current) return;
    dirty = true;
    clearTimeout(timer);
    timer = window.setTimeout(save, 1000);
  }
  // 저장은 순서대로 한다. 바뀐 내용이 없으면 파일을 건드리지 않는다.
  let queue = Promise.resolve(true);
  function save() {
    clearTimeout(timer);
    queue = queue.then(async () => {
      if (!current || !dirty) return true;
      const target = current;
      try {
        const text = frontmatter.join(target.head, options.body());
        dirty = false;
        if (text === target.saved) {
          say(status, '');
          return true;
        }
        say(status, '저장하고 있습니다.');
        const { id } = target.post;
        const { version } = await call('save', { id, text, version: target.version });
        Object.assign(target, { saved: text, version });
        Object.assign(target.post, { draft: false }, frontmatter.read(target.head));
        if (!dirty) say(status, '저장했습니다.');
        return true;
      } catch (error) {
        dirty = true;
        say(status, `저장하지 못했습니다. ${(error as Error).message}`, true);
        return false;
      }
    });
    return queue;
  }
  /** 글 앞의 정보 하나를 바꾸고 저장한다. */
  function set(key: string, value: unknown) {
    if (!current) return;
    current.head = frontmatter.set(current.head, key, value, order);
    fill();
    dirty = true;
    save();
  }

  let hash = '';
  async function route() {
    if (location.hash === hash) return;
    options.close();
    const leave =
      (await save()) || confirm('저장하지 못한 내용이 있습니다. 저장하지 않고 나갈까요?');
    if (!leave) return history.replaceState(null, '', hash || location.pathname);
    hash = location.hash;
    current = undefined;
    dirty = false;
    const post = posts.find(({ id }) => id === hash.slice(1));
    if (post) {
      try {
        return await openPost(post);
      } catch (error) {
        alert((error as Error).message);
      }
    }
    $('#write').hidden = true;
    $('#list').hidden = $('#title').hidden = false;
    await load();
  }

  // 칸은 fields 밖에도 있을 수 있으므로 화면 전체에서 받는다.
  const field = ({ target }: Event) => {
    const element = target as HTMLInputElement;
    return element.form === fields && element.name ? element : undefined;
  };
  $('#write').addEventListener('change', (e) => {
    const element = field(e);
    if (!element) return;
    const { name, type, checked, value } = element;
    // 공개한 글에는 draft를 적지 않는다.
    const text = value.replace(/\s*\n\s*/g, ' ').trim();
    if (type === 'checkbox') set(name, checked || '');
    else set(name, name === 'number' ? Number(text) || text : text);
  });
  $('#write').addEventListener('keydown', (e) => {
    const element = field(e);
    if (e.key !== 'Enter' || e.isComposing || e.defaultPrevented || !element) return;
    e.preventDefault();
    element.blur();
  });
  $('#back').onclick = () => {
    location.hash = '';
  };
  addEventListener('hashchange', route);
  addEventListener('keydown', (e) => {
    if (!(e.metaKey || e.ctrlKey) || e.key !== 's' || !current) return;
    e.preventDefault();
    save();
  });
  addEventListener('beforeunload', (e) => {
    if (!dirty) return;
    save();
    e.preventDefault();
  });

  /** 새 글을 묻는 대화상자. answer는 적은 값으로 만들 글을 돌려준다. */
  function creator(
    prepare: (form: HTMLFormElement) => void,
    answer: (values: Record<string, string>) => {
      id: string;
      values: Record<string, unknown>;
      body: string;
    },
  ) {
    const [dialog, refused] = [$<HTMLDialogElement>('#creator'), $('#refused')];
    const form = dialog.querySelector('form')!;
    $('#new').onclick = () => {
      form.reset();
      refused.hidden = true;
      prepare(form);
      dialog.showModal();
    };
    $('#cancel').onclick = () => dialog.close();
    form.onsubmit = async (e) => {
      e.preventDefault();
      const entries = [...new FormData(form)].map(([key, value]) => [key, String(value).trim()]);
      const { id, values, body } = answer(Object.fromEntries(entries));
      const date = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' });
      const all: Record<string, unknown> = { ...values, date, draft: true };
      const head = order.reduce((text, key) => frontmatter.set(text, key, all[key], order), '');
      try {
        await call('create', { id, text: frontmatter.join(head, body) });
        dialog.close();
        await load();
        location.hash = id;
      } catch (error) {
        refused.hidden = false;
        refused.textContent = (error as Error).message;
      }
    };
  }

  return {
    touch,
    save: () => dirty && save(),
    set,
    creator,
    id: () => current!.post.id,
    open: () => Boolean(current),
    say: (text: string, failed = false) => say(status, text, failed),
    async start() {
      await load();
      await route();
    },
  };
}
