import type { ImageMetadata } from 'astro';

const files = import.meta.glob<{ default: ImageMetadata }>(
  '/src/assets/**/*.{png,jpg,jpeg,webp,avif,gif}',
  { eager: true },
);
/** JSON에 적힌 /src/assets 경로를 최적화할 이미지로 바꾼다. */
export function asset(path: string) {
  const file = files[path] ?? files[path.normalize('NFD')];
  if (!file) throw new Error(`이미지가 없습니다: ${path}`);
  return file.default;
}
