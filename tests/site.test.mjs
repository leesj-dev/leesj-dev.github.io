import { parseFrontmatter } from '@astrojs/markdown-remark';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkMath from 'remark-math';
import { visit } from 'unist-util-visit';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, globSync, readFileSync, readdirSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const parse = (file, contentType = 'text/html') =>
  new JSDOM(readFileSync(file, 'utf8'), { contentType }).window.document;
const page = (path) => parse(`dist${path}index.html`);
const all = (root, selector) => [...root.querySelectorAll(selector)];
const links = (path, selector) => all(page(path), selector).map((a) => a.getAttribute('href'));
const posts = links('/posts/', '#posts a');
const problems = links('/pasat/', 'main ol a');
/** 공개된 원본. 내용을 바꿔도 통과하도록 기대값은 여기에서 구한다. */
const sources = (folder) =>
  readdirSync(`content/${folder}`, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => {
      const file = `content/${folder}/${name}/index.md`;
      return { id: name, file, ...parseFrontmatter(readFileSync(file, 'utf8')) };
    })
    .filter(({ frontmatter }) => !frontmatter.draft);
const pages = [
  '/',
  '/posts/',
  '/projects/',
  '/pasat/',
  '/music/',
  '/photos/',
  '/about/',
  ...posts,
  ...problems,
];
// 음원은 Git에 없으므로, 내려받지 않은 곳에서는 음원 파일이 있는지 보지 않는다.
const downloaded = existsSync('static/music');

test('링크 미리보기 그림이 존재한다', () => {
  for (const path of [...pages, '/projects/stacks/']) {
    const { content } = page(path).querySelector('meta[property="og:image"]');
    assert.ok(existsSync(`dist${new URL(content).pathname}`), `${path}: ${content}`);
  }
});

test('모든 페이지와 내부 링크가 존재한다', () => {
  const ids = (folder) => sources(folder).map(({ id }) => id);
  assert.deepEqual(
    [...posts].sort(),
    ids('posts')
      .map((id) => `/${id}/`)
      .sort(),
  );
  assert.deepEqual(
    problems,
    sources('pasat')
      .map(({ frontmatter }) => frontmatter.number)
      .sort((a, b) => a - b)
      .map((number) => `/pasat/${number}/`),
  );
  for (const path of pages) {
    const document = page(path);
    assert.equal(all(document, 'link[rel=canonical]').length, 1);
    assert.equal(all(document, 'h1').filter((h1) => !h1.matches('.article h1')).length, 1, path);
    // 첫 화면은 어느 탭에도 속하지 않는다.
    const current = all(document, 'nav[aria-label="메인"] [aria-current]');
    assert.equal(current.length, path === '/' ? 0 : 1, path);
    for (const el of all(document, 'a[href^="/"], img[src^="/"]')) {
      const url = el.getAttribute('href') ?? el.getAttribute('src');
      const { pathname } = new URL(url, 'https://leesj.me');
      const file = 'dist' + decodeURI(pathname) + (pathname.endsWith('/') ? 'index.html' : '');
      if (!downloaded && /^\/music\/.+\.\w+$/.test(pathname)) continue;
      assert.ok(existsSync(file), `${path}: ${pathname}`);
    }
  }
});
test('수식과 코드 블록이 정상 렌더링된다', () => {
  for (const path of [...posts, ...problems]) {
    assert.equal(all(page(path), '.katex-error, .language-toc').length, 0, path);
  }
});
test('모든 수식의 종류, 원문, 순서를 유지한다', () => {
  const parser = unified().use(remarkParse).use(remarkMath);
  const documents = [
    ...sources('posts').map((post) => ({ ...post, path: `/${post.id}/` })),
    ...sources('pasat').map((post) => ({ ...post, path: `/pasat/${post.frontmatter.number}/` })),
  ];
  for (const { file, content, path } of documents) {
    const expected = [];
    visit(parser.parse(content), ['math', 'inlineMath'], (node) => {
      expected.push([node.type, node.value]);
    });
    if (!expected.length) continue;
    const actual = all(page(path), '.article annotation').map((el) => [
      el.closest('.katex-display') ? 'math' : 'inlineMath',
      el.textContent,
    ]);
    assert.deepEqual(actual, expected, file);
  }
});
test('음원과 악보가 연결된다', () => {
  const document = page('/music/');
  const tracks = JSON.parse(readFileSync('content/music.json', 'utf8'));
  const urls = all(document, 'a.track').map((a) => a.getAttribute('href'));
  assert.equal(urls.length, tracks.length);
  for (const url of urls) {
    if (!url.startsWith('/')) assert.equal(new URL(url).protocol, 'https:');
    else if (downloaded) assert.ok(existsSync('dist' + decodeURI(url)), url);
  }
  const followed = all(document, '[data-follow]');
  assert.equal(followed.length, tracks.filter(({ follow }) => follow).length);
  assert.equal(all(document, 'a[href$=".pdf"]').length, 0);
  for (const el of followed) {
    const score = parse('dist' + el.getAttribute('data-follow'), 'image/svg+xml');
    const { notes, bars } = JSON.parse(score.documentElement.getAttribute('data-score'));
    for (const { xs, events } of [notes, bars]) {
      assert.ok(events.length > 0);
      events.forEach(([at, index], i) => {
        assert.ok(index in xs);
        if (i) assert.ok(at > events[i - 1][0], `${at}초`);
      });
    }
    assert.ok(all(score, '.notes [data-at]').length > 0);
  }
});

test('사진을 빠짐없이 최신순으로 보여 준다', () => {
  const document = page('/photos/');
  const photos = JSON.parse(readFileSync('content/photos.json', 'utf8'));
  const ids = all(document, '.photos a').map((a) => a.getAttribute('data-id'));
  assert.equal(new Set(ids).size, photos.length);
  const dates = ids.map((id) => photos.find((photo) => photo.id === id).date);
  assert.deepEqual(dates, dates.toSorted().reverse());
  // 목록과 크게 보기의 순서가 같아야 누른 사진이 열린다.
  const alts = (selector) => all(document, selector).map((img) => img.getAttribute('alt'));
  assert.deepEqual(alts('#viewer img'), alts('.photos img'));
  // 지역 선택에는 사진에 적은 모든 지역이 있고, 적힌 수가 사진 수와 같다.
  const groups = JSON.parse(readFileSync('content/regions.json', 'utf8'));
  const group = ({ region }) => groups[region] ?? region;
  for (const link of all(document, '#regions a')) {
    const name = link.getAttribute('data-name');
    const kept = photos.filter((photo) => !name || group(photo) === name);
    assert.equal(Number(link.querySelector('span').textContent), kept.length, name);
  }
  const regions = new Set(photos.flatMap((photo) => group(photo) ?? []));
  assert.equal(all(document, '#regions a').length, regions.size + 1);
});
test('관리 화면과 편집기 코드는 사이트에 싣지 않는다', () => {
  assert.deepEqual(globSync('dist/{posts,pasat,photos,music}/edit'), []);
  for (const path of pages) assert.equal(all(page(path), 'a[href*="/edit/"]').length, 0, path);
  const scripts = globSync('dist/**/*.js');
  assert.ok(scripts.length > 0);
  for (const file of scripts)
    assert.doesNotMatch(readFileSync(file, 'utf8'), /prosemirror|tiptap/i, file);
});
test('오른쪽 목차는 하위 제목과 수식 앵커를 보존한다', () => {
  for (const path of problems) {
    const document = page(path);
    const anchors = all(document, 'nav[aria-label="목차"] a').map((a) => a.getAttribute('href'));
    assert.ok(anchors.length > 0, path);
    for (const href of anchors)
      assert.equal(
        all(document, '[id]').filter((el) => el.id === decodeURI(href.slice(1))).length,
        1,
        path + href,
      );
  }
});

test('문제 화면은 해설, 정답, 코멘트 순서로 보인다', () => {
  problems.forEach((path) => {
    const document = page(path);
    assert.ok(all(document, '.question > *').length > 0, path);
    const order = all(document, '.article h2')
      .map((h2) => h2.textContent)
      .filter((text) => ['해설', '정답', 'Comment'].includes(text));
    assert.deepEqual(order.slice(0, 2), ['해설', '정답'], path);
    assert.ok(order.length === 2 || order[2] === 'Comment', path);
    assert.ok(document.querySelector('#정답').nextElementSibling?.textContent, path);
    assert.equal(document.querySelector('#해설').closest('[hidden]'), null, path);
  });
});

test('첫 화면은 도입 장면과 글 목록을 싣는다', () => {
  assert.deepEqual(links('/', '#posts a'), posts);
  assert.equal(all(page('/'), '#night').length, 1);
  assert.equal(all(page('/posts/'), '#night').length, 0);
  for (const image of all(page('/'), '#night img, #night source')) {
    const src = image.getAttribute('src') ?? image.getAttribute('srcset');
    assert.ok(existsSync('dist' + src), src);
  }
  // 작은 글꼴 조각이 CSS에 들어가면 첫 화면이 늦게 뜬다.
  for (const link of all(page('/'), 'link[rel="stylesheet"][href^="/"]'))
    assert.doesNotMatch(
      readFileSync('dist' + link.getAttribute('href'), 'utf8'),
      /url\(["']?data:(font|application)/,
    );
  const scene = readFileSync('src/lib/night.ts', 'utf8');
  const files = [...scene.matchAll(/(?:load|picture)\('([^']+)'\)/g)].map(([, name]) => name);
  assert.equal(files.length, 6);
  for (const name of files) assert.ok(existsSync(`dist/intro/gl/${name}`), name);
});

// 맥에서는 통과하지만 Windows의 Direct3D 11에서는 "ambiguous function call"로 실패해 방이 까맣게 나온다.
test('방 셰이더의 벡터에는 소수만 적는다', () => {
  for (const name of ['room.frag', 'door.glsl']) {
    const code = readFileSync(`src/lib/night/${name}`, 'utf8').replace(/\/\/.*/g, '');
    for (const { index } of code.matchAll(/\b(?:vec|mat)[234]\(/g)) {
      const [start, parts] = [code.indexOf('(', index) + 1, ['']];
      for (let i = start, depth = 1; depth; i++) {
        depth += code[i] === '(' ? 1 : code[i] === ')' ? -1 : 0;
        if (depth === 1 && code[i] === ',') parts.push('');
        else if (depth) parts[parts.length - 1] += code[i];
      }
      for (const part of parts) assert.doesNotMatch(part.trim(), /^-?\d+$/, `${name}: ${parts}`);
    }
  }
});

test('글 목록의 표지와 본문 링크가 연결된다', () => {
  const document = page('/posts/');
  const covers = all(document, '#posts .cover');
  assert.equal(covers.length, posts.length);
  assert.equal(covers.filter((cover) => cover.querySelector('svg, img')).length, posts.length);
  for (const image of all(document, '#posts .cover img[src^="/"]')) {
    const path = decodeURI(image.getAttribute('src'));
    assert.ok(existsSync('dist' + path), path);
  }
});
