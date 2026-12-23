import { parseFrontmatter } from '@astrojs/markdown-remark';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkMath from 'remark-math';
import { visit } from 'unist-util-visit';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { load } from 'cheerio';

const page = (path) => load(readFileSync(`dist${path}index.html`));
const links = (path, selector) =>
  page(path)(selector)
    .toArray()
    .map((a) => a.attribs.href);
const posts = links('/posts/', '#posts a');
const problems = links('/pasat/', 'main ol a');
/** 공개된 원본. Pages CMS로 내용을 바꿔도 통과하도록 기대값은 여기에서 구한다. */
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
  '/about/',
  ...posts,
  ...problems,
];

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
    const $ = page(path);
    assert.equal($('link[rel=canonical]').length, 1);
    assert.equal($('h1').not('.article h1').length, 1, path);
    // 첫 화면은 어느 탭에도 속하지 않는다.
    assert.equal($('nav[aria-label="메인"] [aria-current]').length, path === '/' ? 0 : 1, path);
    for (const el of $('a[href^="/"], img[src^="/"]')) {
      const { pathname } = new URL(el.attribs.href ?? el.attribs.src, 'https://leesj.me');
      const file = 'dist' + decodeURI(pathname) + (pathname.endsWith('/') ? 'index.html' : '');
      assert.ok(existsSync(file), `${path}: ${pathname}`);
    }
  }
});
test('수식과 코드 블록이 정상 렌더링된다', () => {
  for (const path of [...posts, ...problems]) {
    const $ = page(path);
    assert.equal($('.katex-error, .language-toc').length, 0, path);
  }
});
test('모든 수식의 종류, 원문, 순서를 유지한다', () => {
  const parser = unified().use(remarkParse).use(remarkMath);
  const all = [
    ...sources('posts').map((post) => ({ ...post, path: `/${post.id}/` })),
    ...sources('pasat').map((post) => ({ ...post, path: `/pasat/${post.frontmatter.number}/` })),
  ];
  for (const { file, content, path } of all) {
    const expected = [];
    visit(parser.parse(content), ['math', 'inlineMath'], (node) => {
      expected.push([node.type, node.value]);
    });
    if (!expected.length) continue;
    const $ = page(path);
    const actual = $('.article annotation')
      .toArray()
      .map((el) => [$(el).closest('.katex-display').length ? 'math' : 'inlineMath', $(el).text()]);
    assert.deepEqual(actual, expected, file);
  }
});
test('음원과 악보가 연결된다', () => {
  const $ = page('/music/');
  const tracks = JSON.parse(readFileSync('content/music.json', 'utf8'));
  assert.equal($('a.track').length, tracks.length);
  for (const el of $('a.track')) {
    const url = el.attribs.href;
    if (url.startsWith('/')) assert.ok(existsSync('dist' + decodeURI(url)), url);
    else assert.equal(new URL(url).protocol, 'https:');
  }
  assert.equal($('[data-follow]').length, tracks.filter(({ follow }) => follow).length);
  assert.equal($('a[href$=".pdf"]').length, 0);
  for (const el of $('[data-follow]')) {
    const svg = load(readFileSync('dist' + el.attribs['data-follow']), { xml: true })('svg');
    const { notes, bars } = JSON.parse(svg.attr('data-score'));
    for (const { xs, events } of [notes, bars]) {
      assert.ok(events.length > 0);
      events.forEach(([at, index], i) => {
        assert.ok(index in xs);
        if (i) assert.ok(at > events[i - 1][0], `${at}초`);
      });
    }
    assert.ok(svg.find('.notes [data-at]').length > 0);
  }
});

test('오른쪽 목차는 하위 제목과 수식 앵커를 보존한다', () => {
  for (const path of problems) {
    const $ = page(path);
    const links = $('nav[aria-label="목차"] a').toArray();
    assert.ok(links.length > 0, path);
    for (const { attribs } of links)
      assert.equal(
        $('[id]').filter((_, el) => el.attribs.id === decodeURI(attribs.href.slice(1))).length,
        1,
        path + attribs.href,
      );
  }
});

test('문제 화면은 해설, 정답, 코멘트 순서로 보인다', () => {
  problems.forEach((path) => {
    const $ = page(path);
    assert.ok($('.question').children().length > 0, path);
    const order = $('.article h2')
      .toArray()
      .map((h2) => $(h2).text())
      .filter((text) => ['해설', '정답', 'Comment'].includes(text));
    assert.deepEqual(order.slice(0, 2), ['해설', '정답'], path);
    assert.ok(order.length === 2 || order[2] === 'Comment', path);
    assert.ok($('#정답').next().text(), path);
    assert.equal($('#해설').closest('[hidden]').length, 0, path);
  });
});

test('첫 화면은 도입 장면과 글 목록을 싣는다', () => {
  assert.deepEqual(links('/', '#posts a'), posts);
  assert.equal(page('/')('#night').length, 1);
  assert.equal(page('/posts/')('#night').length, 0);
  for (const { attribs } of page('/')('#night img, #night source')) {
    const src = attribs.src ?? attribs.srcset;
    assert.ok(existsSync('dist' + src), src);
  }
  const scene = readFileSync('src/lib/night.ts', 'utf8');
  const files = [...scene.matchAll(/(?:load|picture)\('([^']+)'\)/g)].map(([, name]) => name);
  assert.equal(files.length, 6);
  for (const name of files) assert.ok(existsSync(`dist/intro/gl/${name}`), name);
});

test('글 목록의 표지와 본문 링크가 연결된다', () => {
  const $ = page('/posts/');
  assert.equal($('#posts .cover').length, posts.length);
  assert.equal($('#posts .cover').has('svg, img').length, posts.length);
  for (const image of $('#posts .cover img[src^="/"]')) {
    const path = decodeURI(image.attribs.src);
    assert.ok(existsSync('dist' + path), path);
  }
});
