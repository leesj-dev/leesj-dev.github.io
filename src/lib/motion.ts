import { readFileSync } from 'node:fs';

/**
 * 도형마다 움직임(class="m")이 적힌 표지는 문서에 직접 넣어 움직인다.
 * 한 페이지에 여러 장이 실리므로 id 앞에 이름을 붙여 구분한다.
 */
export function motionSvg(path: string | null | undefined, name: string, settled = false) {
  if (!path || !/^\/uploads\/covers\/[\w-]+\.svg$/.test(path)) return;
  const source = readFileSync(`static${path}`, 'utf8');
  if (!source.includes('class="m')) return;
  const attributes = `class="motion"${settled ? ' data-seen' : ''} preserveAspectRatio="xMidYMid slice"`;
  return source
    .replace(/\bid="/g, `id="${name}-`)
    .replace(/url\(#/g, `url(#${name}-`)
    .replace(/href="#/g, `href="#${name}-`)
    .replace(
      /<svg([^>]*?)( aria-hidden="true")?([^>]*)>/,
      `<svg ${attributes} aria-hidden="true"$1$3>`,
    );
}
