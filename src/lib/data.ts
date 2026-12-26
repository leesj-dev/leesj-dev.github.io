import { z } from 'astro/zod';

/** 빈 문자열이나 null로 비워 둔 항목은 없는 것으로 본다. */
const blank = (value: unknown) => (value === '' || value === null ? undefined : value);
export const optional = <T extends z.ZodType>(schema: T) => z.preprocess(blank, schema.optional());

/** 2026-12처럼 적은 달. */
export const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

/** content의 JSON이 형식에 맞지 않으면 파일과 위치를 알리고 빌드를 멈춘다. */
export function parse<T extends z.ZodType>(file: string, schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const issues = result.error.issues.map(({ path, message }) => `${path.join('.')}: ${message}`);
  throw new Error(`${file}\n${issues.join('\n')}`);
}
