import { z } from 'astro/zod';
import stacks from '../content/stacks.json';
import metrics from '../content/metrics.json';
import { parse } from './lib/data';
import { sortStack } from './order';
import { languageColors, projects } from './projects';

/** 서비스를 나누는 갈래. */
export const groups = [
  ['data', '데이터'],
  ['hosting', '배포'],
  ['services', '서비스'],
] as const;

/** 언어 이름의 색. GitHub에서 쓰는 색을 따른다. */
const colors: Record<string, string> = {
  ...languageColors,
  Astro: '#ff5a03',
  MATLAB: '#e16737',
  R: '#198ce7',
  Shell: '#89e051',
  CSS: '#663399',
  HTML: '#e34c26',
  Prisma: '#5a67d8',
  Batchfile: '#C1F12E',
  Makefile: '#427819',
  SQL: '#e38c00',
  Svelte: '#ff3e00',
};
export const languageColor = (language: string) => colors[language] ?? '#8b8b8b';

const list = z.array(z.string().min(1));
const stackSchema = z.object({
  /** 화면이 있는 프로젝트만 적는다. 둘 다 없으면 프로젝트의 stack을 백엔드로 본다. */
  frontend: list.optional(),
  backend: list.optional(),
  hosting: list,
  data: list,
  services: list,
  /** 표의 값을 잘못 읽을 수 있을 때만 적는다. 이름 옆 아이콘에 마우스를 올리면 뜬다. */
  note: z.string().optional(),
});
/** scripts/metrics.mjs가 만든다. */
const metricsSchema = z.object({
  measured: z.string(),
  projects: z.record(
    z.string(),
    z.object({
      /** 저장소가 없으면 비운다. */
      commits: z.number().optional(),
      sloc: z.number(),
      tests: z.number(),
      languages: z.record(z.string(), z.number()),
    }),
  ),
});

const stackByName = parse('content/stacks.json', z.record(z.string(), stackSchema), stacks);
const { measured, projects: metricsByName } = parse('content/metrics.json', metricsSchema, metrics);

export { measured };
/** 프로젝트 화면과 같은 순서. 아직 조사하지 않은 프로젝트는 빈칸으로 둔다. */
export const rows = projects.map(({ name, kind, stack = [], site, repo }) => {
  const { frontend, backend, data, hosting, services, note } = stackByName[name] ?? {
    data: [],
    hosting: [],
    services: [],
  };
  const elsewhere = [...data, ...hosting, ...services];
  return {
    name,
    kind,
    site,
    repo,
    frontend: sortStack('frontend', frontend ?? []),
    /** CLI와 내부 도구의 기술은 모두 백엔드로 본다. 다른 열에 적은 것은 뺀다. */
    backend: sortStack(
      'backend',
      backend ?? (frontend ? [] : stack.filter((tech) => !elsewhere.includes(tech))),
    ),
    data: sortStack('data', data),
    hosting: sortStack('hosting', hosting),
    services: sortStack('services', services),
    note,
    metrics: metricsByName[name],
  };
});
export type Row = (typeof rows)[number];
