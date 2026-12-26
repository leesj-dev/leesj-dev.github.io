// Markdown 원문과 수식에 색을 입힌다. 글자는 textarea가 받고, 색은 그 위에 겹친 pre가 보여 준다.
import { createHighlighterCoreSync } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';
import type { LanguageRegistration, ThemeRegistration } from 'shiki';
import css from 'shiki/langs/css.mjs';
import bat from 'shiki/langs/bat.mjs';
import c from 'shiki/langs/c.mjs';
import cpp from 'shiki/langs/cpp.mjs';
import java from 'shiki/langs/java.mjs';
import jsx from 'shiki/langs/jsx.mjs';
import kotlin from 'shiki/langs/kotlin.mjs';
import latex from 'shiki/langs/latex.mjs';
import rust from 'shiki/langs/rust.mjs';
import sql from 'shiki/langs/sql.mjs';
import toml from 'shiki/langs/toml.mjs';
import tsx from 'shiki/langs/tsx.mjs';
import yaml from 'shiki/langs/yaml.mjs';
import glsl from 'shiki/langs/glsl.mjs';
import html from 'shiki/langs/html.mjs';
import javascript from 'shiki/langs/javascript.mjs';
import json from 'shiki/langs/json.mjs';
import markdown from 'shiki/langs/markdown.mjs';
import python from 'shiki/langs/python.mjs';
import shell from 'shiki/langs/shellscript.mjs';
import swift from 'shiki/langs/swift.mjs';
import tex from 'shiki/langs/tex.mjs';
import typescript from 'shiki/langs/typescript.mjs';
import xml from 'shiki/langs/xml.mjs';
import dark from 'shiki/themes/github-dark.mjs';
import light from 'shiki/themes/github-light.mjs';

/** Markdown 문법에 없는 수식을 더한다. 코드 안의 $는 수식이 아니다. */
const math: LanguageRegistration = {
  name: 'markdown-math',
  scopeName: 'markdown.math',
  injectTo: ['text.html.markdown'],
  injectionSelector: 'L:text.html.markdown - (markup.fenced_code | markup.inline.raw | meta.math)',
  repository: {},
  patterns: [
    {
      begin: '(?<!\\\\)\\$\\$',
      end: '\\$\\$',
      name: 'meta.math',
      beginCaptures: { 0: { name: 'keyword' } },
      endCaptures: { 0: { name: 'keyword' } },
      patterns: [{ include: 'text.tex#math-content' }, { include: 'text.tex' }],
    },
    {
      match: '(?<![\\\\$])(\\$)(?=\\S)((?:\\\\.|[^$\\\\])+?)(?<=\\S)(\\$)(?![\\d$])',
      name: 'meta.math',
      captures: {
        1: { name: 'keyword' },
        2: { patterns: [{ include: 'text.tex' }] },
        3: { name: 'keyword' },
      },
    },
  ],
};

/** 테마가 굵기와 기울기로만 나타내는 곳에 같은 테마의 주황색을 준다. */
const emphasize = (theme: ThemeRegistration, foreground: string): ThemeRegistration => ({
  ...theme,
  tokenColors: [
    ...(theme.tokenColors ?? []),
    { scope: ['markup.bold', 'markup.italic'], settings: { foreground } },
  ],
});

const highlighter = createHighlighterCoreSync({
  engine: createJavaScriptRegexEngine({ forgiving: true }),
  themes: [emphasize(light, '#e36209'), emphasize(dark, '#ffab70')],
  langs: [
    ...[bat, c, cpp, css, glsl, html, java, javascript, json, jsx, kotlin, latex, python],
    ...[rust, shell, sql, swift, tex, toml, tsx, typescript, xml, yaml],
    markdown,
    math,
  ],
});

/** 코드 블록의 색. 발행한 글과 같은 테마를 쓴다. 모르는 언어는 칠하지 않는다. */
export function colors(code: string, lang: string) {
  if (!highlighter.getLoadedLanguages().includes(lang)) return [];
  return highlighter.codeToTokensBase(code, { lang: lang as 'css', theme: 'github-dark' }).flat();
}

/** 적을 때마다 칠한다. 값을 직접 바꾼 뒤에는 돌려받은 함수를 부른다. */
export function highlight(
  source: HTMLTextAreaElement,
  layer: HTMLElement,
  lang: 'markdown' | 'tex' = 'markdown',
) {
  function paint() {
    const { tokens } = highlighter.codeToTokens(source.value, {
      lang,
      themes: { light: 'github-light', dark: 'github-dark' },
      defaultColor: 'light-dark()',
    });
    // 굵기와 기울기는 글자 폭을 바꾸어 커서와 어긋나게 하므로 색만 쓴다.
    const lines = tokens.map((line) => {
      const row = document.createDocumentFragment();
      for (const { content, htmlStyle } of line) {
        const span = document.createElement('span');
        span.textContent = content;
        span.style.color = htmlStyle?.color ?? '';
        row.append(span);
      }
      row.append('\n');
      return row;
    });
    layer.replaceChildren(...lines);
  }
  source.addEventListener('input', paint);
  source.addEventListener('scroll', () => (layer.scrollTop = source.scrollTop));
  return paint;
}
