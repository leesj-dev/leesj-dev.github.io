import { defineConfig } from 'astro/config';
import { rehypeHeadingIds, unified } from '@astrojs/markdown-remark';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import admin from './scripts/admin.mjs';

export default defineConfig({
  site: 'https://leesj.me',
  publicDir: './static',
  trailingSlash: 'always',
  integrations: [sitemap(), admin()],
  vite: {
    plugins: [tailwindcss()],
    // 작은 글꼴 조각까지 CSS에 넣으면 CSS가 17배로 커져 첫 화면이 그만큼 늦게 뜬다.
    build: { assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined) },
  },
  markdown: {
    processor: unified({
      remarkPlugins: [remarkMath],
      // Generate anchors before KaTeX adds separate visual and MathML representations.
      rehypePlugins: [rehypeHeadingIds, [rehypeKatex, { strict: 'ignore' }]],
      smartypants: false,
    }),
    shikiConfig: { theme: 'github-dark' },
  },
});
