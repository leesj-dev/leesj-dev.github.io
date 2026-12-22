import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const posts = defineCollection({
  loader: glob({ base: './content', pattern: '*/index.md' }),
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
    date: z
      .string()
      .transform((value) => value.replace(' ', 'T') + '+09:00')
      .pipe(z.coerce.date()),
    description: z.string().optional(),
    draft: z.boolean().default(false),
  }),
});
export const collections = { posts };
