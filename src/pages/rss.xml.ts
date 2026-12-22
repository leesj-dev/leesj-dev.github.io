import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { getPosts, getProblems, summary } from '../posts';
export async function GET({ site }: APIContext) {
  const entries = [
    ...(await getPosts()).map((post) => ({ post, link: `/${post.id}/` })),
    ...(await getProblems()).map(({ post, href }) => ({ post, link: href })),
  ].sort((a, b) => b.post.data.date.getTime() - a.post.data.date.getTime());
  return rss({
    site: site!,
    title: 'leesj-dev',
    description: '이승준의 블로그.',
    items: entries.map(({ post, link }) => ({
      title: post.data.title,
      description: summary(post),
      link,
      pubDate: post.data.date,
    })),
  });
}
