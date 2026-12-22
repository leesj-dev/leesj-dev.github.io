import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const date = z
  .string()
  .transform((value) => value.replace(' ', 'T') + '+09:00')
  .pipe(z.coerce.date());
const posts = defineCollection({
  loader: glob({ base: './content/posts', pattern: '*/index.md' }),
  schema: z.object({
    title: z.string(),
    cover: z.string().nullish(),
    emoji: z.string(),
    author: z.string(),
    tags: z.string().nullish(),
    categories: z
      .string()
      .trim()
      .min(1)
      .transform((value) => value.split(/\s+/)),
    date,
    description: z.string().nullish(),
    draft: z.boolean().default(false),
  }),
});
const pasat = defineCollection({
  loader: glob({ base: './content/pasat', pattern: '*/index.md' }),
  schema: z.object({
    number: z.coerce.number().int(),
    title: z.string(),
    subject: z.string(),
    date,
    description: z.string().nullish(),
    draft: z.boolean().default(false),
  }),
});
export const collections = { posts, pasat };
