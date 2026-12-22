import { z } from 'astro/zod';
import data from '../content/projects.json';
import { optional, parse } from './lib/data';
import { asset } from './lib/images';

const schema = z
  .object({
    name: z.string().min(1),
    year: z.coerce.number().int(),
    kind: z.string(),
    description: z.string(),
    /** /src/assets의 이미지. /uploads의 표지는 그대로 채운다. */
    image: z.string().min(1),
    /** 이미지 뒤의 배경색. */
    background: optional(z.string()),
    site: optional(z.string()),
    /** 비공개 저장소는 비워 두고 site를 적는다. */
    repo: optional(z.string()),
    posts: optional(z.array(z.object({ label: z.string(), href: z.string() }))),
  })
  .refine(({ site, repo }) => site || repo, '사이트나 저장소 주소 중 하나는 있어야 합니다.');

export const projects = parse('content/projects.json', z.array(schema), data).map((project) => ({
  ...project,
  image: project.image.startsWith('/src/') ? asset(project.image) : project.image,
}));
