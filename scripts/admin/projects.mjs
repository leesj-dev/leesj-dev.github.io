// 프로젝트 관리 화면이 하는 일. content/projects.json을 고치고 이미지를 받는다.
import { createHash } from 'node:crypto';
import { existsSync, globSync, readFileSync, writeFileSync } from 'node:fs';
import { parseFrontmatter } from '@astrojs/markdown-remark';
import { basename, dirname } from 'node:path';
import { store } from './upload.mjs';

const list = 'content/projects.json';
const folder = 'src/assets/projects/';
const formats = ['.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif'];

export const data = [list];
export const page = '/projects/index.html';

const digest = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16);
const load = () => {
  const text = readFileSync(list, 'utf8');
  return { projects: JSON.parse(text), version: digest(text), text };
};
/** 화면을 연 뒤에 파일이 바뀌었으면 덮어쓰지 않는다. */
function change(version, edit) {
  const { projects, version: current, text } = load();
  if (current !== version)
    throw new Error('projects.json이 다른 곳에서 바뀌었습니다. 화면을 새로 고쳐 주세요.');
  const next = JSON.stringify(edit(projects), null, 2) + /\n?$/.exec(text)[0];
  if (next !== text) writeFileSync(list, next);
  return digest(next);
}

/** 이름을 받은 순서대로 늘어놓는다. 빠지거나 겹치거나 모르는 이름이 있으면 바꾸지 않는다. */
export function reorder(projects, names) {
  const named = new Map(projects.map((project) => [project.name, project]));
  if (
    named.size !== projects.length ||
    names.length !== projects.length ||
    new Set(names).size !== names.length ||
    !names.every((name) => named.has(name))
  )
    throw new Error('프로젝트 목록이 맞지 않습니다. 화면을 새로 고쳐 주세요.');
  return names.map((name) => named.get(name));
}

/** 목록에 보일 표지. 프로젝트 이미지 폴더의 파일만 보낸다. */
export function file(path) {
  if (!/^(backgrounds\/)?[\p{L}\p{N}\p{M}_-]+\.\w+$/u.test(path)) return;
  return existsSync(folder + path) ? folder + path : undefined;
}

const trim = (value) => String(value ?? '').trim();
const trims = (values) => (values ?? []).map(trim).filter(Boolean);
const saved = (path) => path.startsWith(`/${folder}`) && file(path.slice(folder.length + 1));

/**
 * 적은 값을 정해진 순서로 정리하고 빈 칸은 뺀다.
 * 잘못된 값이 하나라도 있으면 사이트 전체의 빌드가 멈추므로 저장하기 전에 확인한다. 초안은 칸을 비워 둘 수 있다.
 */
export function tidy(input) {
  const posts = (input.posts ?? [])
    .map(({ label, href }) => ({ label: trim(label), href: trim(href) }))
    .filter(({ label, href }) => label || href);
  const project = {
    name: trim(input.name),
    started: trim(input.started),
    updated: trim(input.updated),
    kind: trim(input.kind),
    languages: trims(input.languages),
    stack: trims(input.stack),
    description: trim(input.description),
    image: trim(input.image),
    background: trim(input.background),
    site: trim(input.site),
    repo: trim(input.repo),
    posts,
    draft: Boolean(input.draft),
  };
  if (!project.name) throw new Error('이름을 적어 주세요.');
  if (!project.draft)
    for (const [key, label] of [
      ['started', '시작한 달을'],
      ['updated', '고친 달을'],
      ['kind', '플랫폼을'],
      ['languages', '언어를'],
      ['description', '설명을'],
      ['image', '이미지를'],
    ])
      if (!project[key].length) throw new Error(`${label} 넣어 주세요.`);
  for (const key of ['started', 'updated'])
    if (project[key] && !/^\d{4}-(0[1-9]|1[0-2])$/.test(project[key]))
      throw new Error('달을 2026-12처럼 적어 주세요.');
  if (project.started && project.updated && project.started > project.updated)
    throw new Error('고친 달이 시작한 달보다 빠릅니다.');
  for (const key of ['site', 'repo'])
    if (project[key] && !/^https?:\/\/[^\s/]+/.test(project[key]))
      throw new Error('사이트와 저장소 주소를 https://부터 적어 주세요.');
  for (const { label, href } of posts) {
    if (!label || !href) throw new Error('관련 글의 이름과 주소를 모두 적어 주세요.');
    if (!/^(\/(?!\/)|https?:\/\/[^\s/]+)/.test(href))
      throw new Error('관련 글의 주소를 /로 시작하게 적어 주세요.');
  }
  const { image, background } = project;
  const upload = /^\/uploads\/[^\0]+$/.test(image) && !image.includes('..');
  if (image && !(upload ? existsSync(`static${image}`) : saved(image)))
    throw new Error(`없는 이미지입니다: ${image}`);
  if (background && !(background.endsWith('.svg') && saved(background)))
    throw new Error(`없는 배경입니다: ${background}`);
  return Object.fromEntries(
    Object.entries(project).filter(([, value]) => value && value.length !== 0),
  );
}

/** 이름으로 순서를 바꾸고 고칠 항목을 찾으므로 이름이 겹치지 않게 한다. */
function unique(projects, name) {
  if (projects.some((project) => project.name === name))
    throw new Error('같은 이름의 프로젝트가 있습니다.');
}

export const read = {
  data() {
    const { projects, version } = load();
    return {
      projects,
      version,
      backgrounds: globSync(`${folder}backgrounds/*.svg`)
        .map((path) => `/${path}`)
        .sort(),
      posts: globSync('content/posts/*/index.md')
        .filter((path) => !parseFrontmatter(readFileSync(path, 'utf8')).frontmatter.draft)
        .map((path) => `/${basename(dirname(path))}/`)
        .sort(),
    };
  },
};

export const actions = {
  save: ({ names, version }) => ({
    version: change(version, (projects) => reorder(projects, names)),
  }),
  edit({ name, project, version }) {
    const next = tidy(project);
    return {
      project: next,
      version: change(version, (projects) => {
        const at = projects.findIndex((item) => item.name === name);
        if (at < 0) throw new Error(`없는 프로젝트입니다: ${name}`);
        unique(projects.toSpliced(at, 1), next.name);
        return projects.with(at, next);
      }),
    };
  },
  /** 새 프로젝트는 초안으로 맨 위에 넣는다. */
  create({ project, version }) {
    const next = tidy({ ...project, draft: true });
    change(version, (projects) => {
      unique(projects, next.name);
      return [next, ...projects];
    });
  },
};

export const uploads = {
  /** 이미지나 배경을 저장하고 projects.json에 적을 경로를 돌려준다. */
  async image(request, { name, background }) {
    const path = await store(request, {
      name,
      folder: folder + (background ? 'backgrounds' : ''),
      fallback: 'project',
      formats: background ? ['.svg'] : formats,
    });
    return { src: `/${path.replace('//', '/')}` };
  },
};
