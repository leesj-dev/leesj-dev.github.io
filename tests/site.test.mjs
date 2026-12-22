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
  const published = readdirSync('content', { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('pasat-'))
    .filter(({ name }) => {
      const file = `content/${name}/index.md`;
      return (
        existsSync(file) && !/^draft: true$/m.test(readFileSync(file, 'utf8').split('\n---')[0])
      );
    })
    .map(({ name }) => `/${name}/`);
  assert.deepEqual([...posts].sort(), published.sort());
  assert.deepEqual(
    problems,
    Array.from({ length: 7 }, (_, i) => `/pasat/${i + 1}/`),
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
  const $ = page('/pasat/1/');
  assert.ok($('.article').text().includes('Only $'));
  assert.ok($('.katex-display').length > 0);
  assert.ok(page('/pasat/6/')('annotation').text().includes('aligned'));
});
test('모든 수식의 종류, 원문, 순서를 유지한다', () => {
  const parser = unified().use(remarkParse).use(remarkMath);
  for (const folder of readdirSync('content', { withFileTypes: true })) {
    if (!folder.isDirectory()) continue;
    const file = 'content/' + folder.name + '/index.md';
    if (!existsSync(file)) continue;
    const { content, frontmatter } = parseFrontmatter(readFileSync(file, 'utf8'));
    if (frontmatter.draft) continue;
    const expected = [];
    visit(parser.parse(content), ['math', 'inlineMath'], (node) => {
      expected.push([node.type, node.value]);
    });
    if (!expected.length) continue;
    const $ = page(folder.name.replace(/^pasat-q(\d)$/, '/pasat/$1').replace(/^(?!\/)/, '/') + '/');
    const actual = $('.article annotation')
      .toArray()
      .map((el) => [$(el).closest('.katex-display').length ? 'math' : 'inlineMath', $(el).text()]);
    assert.deepEqual(actual, expected, file);
  }
});
test('음원과 악보가 연결된다', () => {
  const $ = page('/music/');
  assert.ok($('a.track').length >= 55);
  for (const el of $('a.track')) {
    const url = el.attribs.href;
    if (url.startsWith('/')) assert.ok(existsSync('dist' + decodeURI(url)), url);
    else assert.equal(new URL(url).protocol, 'https:');
  }
  assert.equal($('[data-follow]').length, 13);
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
  const $ = page('/pasat/2/');
  const links = $('nav[aria-label="목차"] a');
  assert.equal(links.length, 9);
  assert.equal(links.eq(4).attr('href'), '#step-4-alycn-찾기');
  for (const link of links) assert.equal($(link.attribs.href).length, 1);
});

test('문제 화면은 해설, 정답, 코멘트 순서로 보인다', () => {
  const answers = ['52', '82', '28', '60', '156', '1', '(미완성)'];
  problems.forEach((path, i) => {
    const $ = page(path);
    assert.equal($('.question img').length, 1, path);
    const order = $('.article h2')
      .toArray()
      .map((h2) => $(h2).text())
      .filter((text) => ['해설', '정답', 'Comment'].includes(text));
    assert.deepEqual(order, ['해설', '정답', 'Comment'], path);
    assert.equal($('#정답').next().text(), answers[i], path);
    assert.equal($('#해설').closest('[hidden]').length, 0, path);
  });
});

test('첫 화면은 도입 장면 150장과 글 목록을 싣는다', () => {
  assert.deepEqual(links('/', '#posts a'), posts);
  assert.equal(page('/')('#night').length, 1);
  assert.equal(page('/posts/')('#night').length, 0);
  for (const folder of ['d', 'm'])
    for (let i = 0; i < 150; i++)
      assert.ok(existsSync(`dist/intro/${folder}/${String(i).padStart(3, '0')}.webp`));
});

test('글 목록의 표지와 본문 링크가 연결된다', () => {
  const $ = page('/posts/');
  assert.equal($('#posts .cover').length, posts.length);
  assert.equal($('#posts .cover svg.motion').length, posts.length);
  for (const image of $('#posts .cover img[src^="/"]')) {
    const path = decodeURI(image.attribs.src);
    assert.ok(existsSync('dist' + path), path);
  }
});
