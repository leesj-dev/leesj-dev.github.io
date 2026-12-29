/** scripts/og.mjs가 static/og에 만든 목록 페이지의 미리보기 그림. */
export const pageImage = (name: string, title: string) => ({
  src: `/og/${name}.jpg`,
  alt: `밤하늘과 설산 위에 적힌 ‘${title}’, 호수 다리를 건너는 열차`,
});
