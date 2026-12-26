import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { file, reorder, tidy } from '../scripts/admin/projects.mjs';

const projects = [{ name: '가', kind: '웹' }, { name: '나' }, { name: '다' }];

test('프로젝트를 받은 이름 순서대로 늘어놓고 내용은 그대로 둔다', () => {
  assert.deepEqual(reorder(projects, ['다', '가', '나']), [
    { name: '다' },
    { name: '가', kind: '웹' },
    { name: '나' },
  ]);
});

test('이름이 빠지거나 겹치거나 목록에 없으면 순서를 바꾸지 않는다', () => {
  for (const names of [
    ['가', '나'],
    ['가', '나', '나'],
    ['가', '나', '라'],
  ])
    assert.throws(() => reorder(projects, names), /맞지 않습니다/);
});

test('이미지 폴더 밖의 파일은 보내지 않는다', () => {
  assert.equal(file('backgrounds/crossbar.svg'), 'src/assets/projects/backgrounds/crossbar.svg');
  assert.equal(file('../../../package.json'), undefined);
  assert.equal(file('없는-그림.png'), undefined);
});

const draft = { name: '새것', draft: true };
const valid = {
  name: '가',
  started: '2026-01',
  updated: '2026-02',
  kind: '웹',
  languages: ['TypeScript'],
  description: '설명',
  image: '/src/assets/projects/crossbar.png',
};

test('실린 프로젝트는 고치지 않고 저장하면 한 글자도 바뀌지 않는다', () => {
  const text = readFileSync('content/projects.json', 'utf8');
  assert.equal(JSON.stringify(JSON.parse(text).map(tidy), null, 2) + '\n', text);
});

test('빈 칸은 빼고 앞뒤 공백을 지운다', () => {
  const posts = [
    { label: ' 작업기 ', href: '/a/' },
    { label: '', href: '' },
  ];
  assert.deepEqual(tidy({ ...valid, languages: [' Go', ''], stack: [''], site: ' ', posts }), {
    ...valid,
    languages: ['Go'],
    posts: [{ label: '작업기', href: '/a/' }],
  });
});

test('초안은 비워 둘 수 있고, 공개하려면 필요한 칸을 채워야 한다', () => {
  assert.deepEqual(tidy(draft), draft);
  assert.throws(() => tidy({ ...draft, draft: false }), /넣어 주세요/);
  for (const key of Object.keys(valid))
    assert.throws(() => tidy({ ...valid, [key]: undefined }), /(적어|넣어) 주세요/, key);
});

test('빌드를 멈추거나 잘못 열리는 값은 저장하지 않는다', () => {
  for (const wrong of [
    { started: '2026-13' },
    { started: '2026-03' },
    { site: 'javascript:alert(1)' },
    { repo: 'github.com/a' },
    { image: '/src/assets/projects/없는-그림.png' },
    { image: '/uploads/../../package.json' },
    { background: '/src/assets/projects/crossbar.png' },
    { posts: [{ label: '작업기', href: '' }] },
    { posts: [{ label: '작업기', href: '//evil.example' }] },
  ])
    assert.throws(() => tidy({ ...valid, ...wrong }), Error, JSON.stringify(wrong));
});
