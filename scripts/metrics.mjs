// 프로젝트마다 커밋 수와 SLOC를 세어 content/metrics.json에 적는다.
//
//   npm run metrics
//
// 저장소는 이 저장소의 상위 폴더(PROJECTS_DIR)에서 찾고, 없으면 GitHub에서 받는다.
// 저장소가 없는 프로젝트는 scripts/metrics.local.json에 { "프로젝트 이름": ["소스 파일 경로"] }로
// 적는다. 개인 폴더의 경로라 Git에 올리지 않으며, 파일이 없으면 지난번에 센 값을 그대로 쓴다.
//
// 커밋하지 않은 변경은 세지 않는다. cloc이 있어야 한다(brew install cloc).
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const projectsDir = process.env.PROJECTS_DIR ?? resolve(root, '..');
const stacks = JSON.parse(readFileSync(join(root, 'content/stacks.json'), 'utf8'));
const work = mkdtempSync(join(tmpdir(), 'metrics-'));

const run = (command, args, options) =>
  execFileSync(command, args, { encoding: 'utf8', maxBuffer: 1 << 28, ...options });

/** cloc과 GitHub의 언어 이름이 다른 것. */
const githubNames = {
  'Bourne Shell': 'Shell',
  'Bourne Again Shell': 'Shell',
  'DOS Batch': 'Batchfile',
  make: 'Makefile',
  'Prisma Schema': 'Prisma',
};

/** 사람이 쓴 코드가 아닌 데이터와 문서 형식. */
const notCode = 'JSON,Markdown,SVG,Text,CSV,XML,YAML,TOML,INI,diff,TeX,Properties';
const generatedName = /\.gen\.[cm]?[jt]sx?$|\.min\.(js|css)$|(^|\/)vendor\//;
// 'Do not edit'은 Scriptable 위젯의 설정 주석에도 있어 대문자일 때만 생성 표시로 본다.
const generatedHeader =
  /@generated\b|DO NOT EDIT|Code generated .*DO NOT|(file|code) (is|was) (auto(matically)?[- ])generated/;
const testPath =
  /(^|\/)(tests?|Tests|__tests__|e2e|testdata)\/|[._](test|spec|stories)\.|_test\.(go|py)$|(^|\/)test_[^/]*\.py$/;

/** .gitattributes에서 생성 파일이나 외부 파일로 표시한 경로. */
function marked(repo, files) {
  const out = run(
    'git',
    ['-C', repo, 'check-attr', '-z', '--stdin', 'linguist-generated', 'linguist-vendored'],
    { input: files.join('\0') },
  ).split('\0');
  const paths = new Set();
  for (let i = 0; i + 2 < out.length; i += 3)
    if (out[i + 2] === 'set' || out[i + 2] === 'true') paths.add(out[i]);
  return paths;
}

/** 그 사람이 쓴 줄만 남기고 나머지는 비운다. */
function ownLines(repo, path, author) {
  const lines = [];
  let name;
  for (const line of run('git', [
    '-C',
    repo,
    'blame',
    '--line-porcelain',
    'HEAD',
    '--',
    path,
  ]).split('\n')) {
    if (line.startsWith('author ')) name = line.slice(7);
    else if (line.startsWith('\t')) lines.push(name === author ? line.slice(1) : '');
  }
  return lines.join('\n');
}

function locate(dir) {
  const local = join(projectsDir, dir);
  if (existsSync(join(local, '.git'))) return local;
  const clone = join(work, 'clones', dir);
  run('git', ['clone', '--quiet', `https://github.com/leesj-dev/${dir}.git`, clone]);
  return clone;
}

/** HEAD의 파일 내용을 git 한 번으로 읽는다. */
function* blobs(repo, paths) {
  if (!paths.length) return;
  const output = execFileSync('git', ['-C', repo, 'cat-file', '--batch'], {
    input: paths.map((path) => `HEAD:${path}\n`).join(''),
    maxBuffer: 1 << 30,
  });
  let at = 0;
  for (const path of paths) {
    const start = output.indexOf('\n', at) + 1;
    const size = Number(output.subarray(at, start).toString().trim().split(' ').at(-1));
    yield [path, output.subarray(start, start + size)];
    at = start + size + 1;
  }
}

function measure(name, { repos }, sources = []) {
  const tree = mkdtempSync(join(work, 'tree-'));
  let commits = 0;

  for (const { dir, author, exclude = [] } of repos) {
    const repo = locate(dir);
    const by = author ? [`--author=^${author} <`] : [];
    // 매일 도는 자동 커밋(scripts/metrics-daily.sh)까지 세면 값이 날마다 바뀐다.
    const counted = [...by, '--invert-grep', '--grep=^SLOC·커밋 수 자동 갱신$'];
    commits += Number(run('git', ['-C', repo, 'rev-list', '--count', ...counted, 'HEAD']));

    // fork는 직접 쓴 커밋이 건드린 파일만 본다.
    const touched =
      author &&
      new Set(
        run('git', ['-C', repo, 'log', ...by, '--no-merges', '--name-only', '-z', '--format='])
          .split('\0')
          .map((path) => path.trim()),
      );
    const files = run('git', ['-C', repo, 'ls-tree', '-r', '-z', 'HEAD'])
      .split('\0')
      .filter((entry) => entry.startsWith('100'))
      .map((entry) => entry.slice(entry.indexOf('\t') + 1))
      .filter((path) => !touched || touched.has(path));
    const attributed = marked(repo, files);
    // drizzle-kit이 만든 마이그레이션 폴더
    const drizzle = files
      .filter((path) => path.endsWith('meta/_journal.json'))
      .map((path) => path.slice(0, -'meta/_journal.json'.length));
    const patterns = exclude.map((pattern) => new RegExp(pattern));

    const wanted = files.filter((path) => {
      if (attributed.has(path) || generatedName.test(path)) return false;
      if (patterns.some((pattern) => pattern.test(path))) return false;
      return !drizzle.some((folder) => path.startsWith(folder) && path.endsWith('.sql'));
    });
    for (const [path, buffer] of blobs(repo, wanted)) {
      if (buffer.subarray(0, 8000).includes(0)) continue;
      if (generatedHeader.test(buffer.subarray(0, 600).toString().split('\n', 5).join('\n')))
        continue;
      const target = join(tree, dir, path);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, author ? ownLines(repo, path, author) : buffer);
    }
  }

  sources.forEach((path, i) => {
    // 이름이 같은 파일이 있어도 겹치지 않게 번호를 붙인 폴더에 나누어 둔다.
    const folder = join(tree, String(i));
    mkdirSync(folder);
    copyFileSync(path.replace(/^~/, homedir()), join(folder, basename(path)));
  });

  const report = run(
    'cloc',
    ['.', '--by-file', '--json', '--quiet', '--timeout=0', `--exclude-lang=${notCode}`],
    { cwd: tree },
  );
  rmSync(tree, { recursive: true });

  const languages = {};
  let sloc = 0;
  let tests = 0;
  for (const [path, file] of Object.entries(report ? JSON.parse(report) : {})) {
    if (path === 'header' || path === 'SUM') continue;
    sloc += file.code;
    // 앞의 './저장소/'는 판정에서 뺀다.
    if (testPath.test(path.split('/').slice(2).join('/'))) tests += file.code;
    const language = githubNames[file.language] ?? file.language;
    languages[language] = (languages[language] ?? 0) + file.code;
  }
  console.log(`${name}: ${repos.length ? `커밋 ${commits}, ` : ''}SLOC ${sloc}`);
  const sorted = Object.entries(languages).sort(([, a], [, b]) => b - a);
  return {
    ...(repos.length && { commits }),
    sloc,
    tests,
    languages: Object.fromEntries(sorted),
  };
}

try {
  const output = join(root, 'content/metrics.json');
  const previous = existsSync(output) ? JSON.parse(readFileSync(output, 'utf8')).projects : {};
  const list = join(root, 'scripts/metrics.local.json');
  const local = existsSync(list) ? JSON.parse(readFileSync(list, 'utf8')) : {};
  const projects = Object.fromEntries(
    Object.entries(stacks)
      .map(([name, stack]) => [
        name,
        stack.repos.length || local[name] ? measure(name, stack, local[name]) : previous[name],
      ])
      .filter(([, metrics]) => metrics),
  );
  const measured = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
  writeFileSync(output, JSON.stringify({ measured, projects }, null, 2) + '\n');
} finally {
  rmSync(work, { recursive: true, force: true });
}
