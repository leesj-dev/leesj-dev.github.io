import type { APIRoute } from 'astro';
import sharp from 'sharp';
import { getPosts, type Post } from '../../../posts';

export async function getStaticPaths() {
  const posts = await getPosts();
  return posts
    .filter(({ data }) => data.cover)
    .map((post) => ({ params: { slug: post.id }, props: { post } }));
}
// 링크 미리보기는 SVG를 보여 주지 못하므로, 표지의 가운데를 1200×630으로 잘라 JPEG로 만든다.
export const GET: APIRoute<{ post: Post }> = async ({ props }) => {
  // SVG는 원래 크기(600×390)의 두 배로 그려야 늘렸을 때 흐려지지 않는다.
  const image = await sharp(`static${props.post.data.cover}`, { density: 144 })
    .resize(1200, 630)
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer();
  return new Response(new Uint8Array(image), { headers: { 'Content-Type': 'image/jpeg' } });
};
