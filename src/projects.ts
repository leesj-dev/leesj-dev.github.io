import { z } from 'astro/zod';
import data from '../content/projects.json';
import { month, optional, parse } from './lib/data';
import { asset } from './lib/images';

const backgrounds = import.meta.glob<string>('./assets/projects/backgrounds/*.svg', {
  eager: true,
  query: '?url&no-inline',
  import: 'default',
});
/** JSON에 적힌 배경 도안의 주소를 찾는다. */
function backdrop(path: string) {
  const url = backgrounds[path.replace('/src/', './')];
  if (!url) throw new Error(`배경 도안이 없습니다: ${path}`);
  return url;
}

const schema = z.object({
  name: z.string().min(1),
  /** 시작한 달. */
  started: month,
  /** 마지막으로 기능이나 내용을 고친 달. */
  updated: month,
  /** 돌아가는 곳. 웹, macOS, CLI 등. */
  kind: z.string(),
  /** 주된 언어. 여러 개면 + 로 이어 보인다. */
  languages: z.array(z.string().min(1)).min(1),
  /** 프레임워크와 라이브러리. */
  stack: optional(z.array(z.string().min(1))),
  description: z.string(),
  /** /src/assets의 이미지. /uploads의 표지는 그대로 채운다. */
  image: z.string().min(1),
  /** 이미지 뒤에 까는 도안. /src/assets/projects/backgrounds의 SVG. */
  background: optional(z.string()),
  site: optional(z.string()),
  /** 비공개 저장소는 비워 둔다. */
  repo: optional(z.string()),
  posts: optional(z.array(z.object({ label: z.string(), href: z.string() }))),
});

/** 언어 뱃지를 물들이는 색. GitHub에서 쓰는 색을 따른다. */
export const languageColors: Record<string, string> = {
  'C++': '#f34b7d',
  R: '#198ce7',
  GLSL: '#5686a5',
  Go: '#00add8',
  JavaScript: '#f1e05a',
  MATLAB: '#e16737',
  Python: '#3572a5',
  Rust: '#dea584',
  Swift: '#f05138',
  TypeScript: '#3178c6',
  VBA: '#867db1',
};

// 초안은 아직 채우지 않은 칸이 있을 수 있으므로 형식을 확인하기 전에 뺀다.
const published = (data as { draft?: boolean }[]).filter(({ draft }) => !draft);

/** content/projects.json에 적힌 순서대로 싣는다. 내용과 순서는 관리 화면에서 고친다. */
export const projects = parse('content/projects.json', z.array(schema), published).map(
  (project) => ({
    ...project,
    image: project.image.startsWith('/src/') ? asset(project.image) : project.image,
    background: project.background && backdrop(project.background),
  }),
);
