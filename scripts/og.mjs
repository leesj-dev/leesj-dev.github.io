// 목록 페이지의 링크 미리보기 그림을 static/og에 만든다. 도입 장면의 마지막 그림에 페이지 이름을 얹는다.
// node scripts/og.mjs
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';

const pages = {
  posts: 'Posts',
  projects: 'Projects',
  stacks: 'Stacks',
  pasat: 'Pyeon–Ahn SAT',
  music: 'Music',
  photos: 'Photos',
  about: 'About',
};
const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const data = async (type, buffer) => `data:${type};base64,${buffer.toString('base64')}`;
const background = await data(
  'image/png',
  await sharp('static/intro/final.avif').resize(1200, 630).png().toBuffer(),
);
const font = await data(
  'font/woff2',
  await readFile('node_modules/@fontsource/gloock/files/gloock-latin-400-normal.woff2'),
);
const work = await mkdtemp(join(tmpdir(), 'og-'));
try {
  for (const [name, title] of Object.entries(pages)) {
    const html = join(work, `${name}.html`);
    const png = join(work, `${name}.png`);
    await writeFile(
      html,
      `<!doctype html><meta charset="utf-8"><style>
      @font-face { font-family: Gloock; src: url(${font}); }
      body { margin: 0; width: 1200px; height: 630px; background: url(${background}); }
      h1 { margin: 0; padding-top: 70px; text-align: center; white-space: nowrap;
        font: 400 ${title.length > 8 ? 110 : 150}px/1.3 Gloock; color: #fff; }
      h1::after { content: ''; display: inline-block; width: 24px; height: 24px; margin-left: 10px;
        border-radius: 50%; background: #ffe39a; box-shadow: 0 0 24px #ffe39a; }
      </style><h1>${title}</h1>`,
    );
    execFileSync(
      chrome,
      [
        '--headless=new',
        '--hide-scrollbars',
        '--force-device-scale-factor=1',
        // 창 높이에는 화면에 그리지 않는 영역이 들어 있어, 넉넉히 찍고 잘라 쓴다.
        '--window-size=1200,900',
        '--virtual-time-budget=3000',
        `--screenshot=${png}`,
        `file://${html}`,
      ],
      { stdio: 'ignore' },
    );
    await sharp(png)
      .extract({ left: 0, top: 0, width: 1200, height: 630 })
      .jpeg({ quality: 85, mozjpeg: true })
      .toFile(`static/og/${name}.jpg`);
  }
} finally {
  await rm(work, { recursive: true, force: true });
}
