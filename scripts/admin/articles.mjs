// 글과 PASAT 화면이 하는 일. 둘 다 content의 Markdown 파일이고, 원문을 받은 그대로 저장한다.
import { createHash } from 'node:crypto';
import {
  createWriteStream,
  existsSync,
  globSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, extname } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { parseFrontmatter } from '@astrojs/markdown-remark';

const formats = ['.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif', '.svg'];
const digest = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16);

function locate(collection, id) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id))
    throw new Error('주소는 영문 소문자, 숫자, 하이픈으로 적어 주세요.');
  return `content/${collection}/${id}/index.md`;
}

/** 형식이 맞지 않는 글이 하나라도 있으면 사이트 전체의 빌드가 멈추므로 저장하기 전에 확인한다. */
function check(collection, text) {
  const { frontmatter, content } = parseFrontmatter(text);
  const need = (key, label) => {
    if (!String(frontmatter[key] ?? '').trim()) throw new Error(`${label} 적어 주세요.`);
  };
  need('title', '제목을');
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(frontmatter.date))
    throw new Error('작성 시각을 2026-01-31 09:00:00처럼 적어 주세요.');
  if (Number.isNaN(Date.parse(frontmatter.date.replace(' ', 'T'))))
    throw new Error('없는 날짜입니다.');
  if (collection === 'posts') {
    need('emoji', '이모지를');
    need('author', '작성자를');
    need('categories', '카테고리를');
    return;
  }
  need('subject', '과목을');
  if (!Number.isInteger(frontmatter.number)) throw new Error('번호를 적어 주세요.');
  const titles = [...content.matchAll(/^## +(.+?) *$/gm)].map(([, title]) => title);
  const missing = ['문제', '해설', '정답', 'History'].filter((title) => !titles.includes(title));
  if (missing.length) throw new Error(`${missing.join(', ')} 제목이 있어야 합니다.`);
}

const uploads = {
  /** 이미지를 static/uploads에 저장하고 주소를 돌려준다. */
  async image(request, { name, id, cover }) {
    const extension = extname(name).toLowerCase();
    if (!formats.includes(extension))
      throw new Error(`${formats.join(', ')} 이미지만 넣을 수 있습니다.`);
    const title = basename(name, extname(name)).normalize('NFC').toLowerCase();
    // 붙여 넣은 이미지는 이름이 모두 image라서 글 주소로 이름을 짓는다.
    const generic = title === 'image';
    const base = generic ? id : title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || id;
    const folder = `static/uploads${cover ? '/covers' : ''}`;
    mkdirSync(folder, { recursive: true });
    const path = (n) => `${folder}/${base}${n ? `-${n}` : ''}${extension}`;
    const received = `${folder}/.${process.pid}-${Date.now()}`;
    try {
      await pipeline(request, createWriteStream(received));
      const data = readFileSync(received);
      if (!data.length) throw new Error('빈 파일입니다.');
      let n = generic ? 1 : 0;
      while (existsSync(path(n)) && !readFileSync(path(n)).equals(data)) n += n ? 1 : 2;
      if (!existsSync(path(n))) renameSync(received, path(n));
      return { src: path(n).slice('static'.length) };
    } finally {
      rmSync(received, { force: true });
    }
  },
};

/** @param {'posts' | 'pasat'} collection */
export const articles = (collection) => ({
  uploads,
  read: {
    data: () => ({
      posts: globSync(`content/${collection}/*/index.md`).map((file) => {
        const id = basename(dirname(file));
        try {
          const { frontmatter, content } = parseFrontmatter(readFileSync(file, 'utf8'));
          const written = /최초 출제일:\s*([\d.]+\d)/.exec(content)?.[1];
          return { id, ...frontmatter, date: String(frontmatter.date), written };
        } catch {
          return { id, title: id, date: '' };
        }
      }),
      covers: globSync('static/uploads/covers/*')
        .map((file) => file.slice('static'.length))
        .sort(),
    }),
    open({ id }) {
      const text = readFileSync(locate(collection, id), 'utf8');
      return { text, version: digest(text) };
    },
  },
  actions: {
    create({ id, text }) {
      const file = locate(collection, id);
      if (
        existsSync(dirname(file)) ||
        (collection === 'posts' && existsSync(`src/pages/${id}.astro`))
      )
        throw new Error('이미 있는 주소입니다.');
      check(collection, text);
      mkdirSync(dirname(file));
      writeFileSync(file, text);
      return { version: digest(text) };
    },
    /** 화면을 연 뒤에 파일이 바뀌었으면 덮어쓰지 않는다. */
    save({ id, text, version }) {
      const file = locate(collection, id);
      if (digest(readFileSync(file, 'utf8')) !== version)
        throw new Error('파일이 다른 곳에서 바뀌었습니다. 글을 다시 열어 주세요.');
      check(collection, text);
      writeFileSync(file, text);
      return { version: digest(text) };
    },
  },
  /** 글과 같은 폴더에 있는 이미지. `ios-tracking/ios-tracking-1.png`처럼 받는다. */
  file(path) {
    const [, id, name] = /^([a-z0-9-]+)\/([^/]+)$/.exec(path) ?? [];
    const target = `content/${collection}/${id}/${name}`;
    return id && existsSync(target) ? target : undefined;
  },
});
