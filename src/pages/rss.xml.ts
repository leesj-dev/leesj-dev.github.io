import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { getPosts, getProblems, summary } from '../posts';
export async function GET({ site }: APIContext) {
  const entries = [
    ...(await getPosts()).map((post) => ({ post, title: post.data.title, link: `/${post.id}/` })),
    ...(await getProblems()).map(({ post, number, name, href }) => ({
      post,
      title: `Pyeon–Ahn SAT (${number}) ${name}`,
      link: href,
    })),
  ].sort((a, b) => b.post.data.date.getTime() - a.post.data.date.getTime());
  return rss({
    site: site!,
    title: 'leesj-dev',
    description: '이승준의 블로그.',
    items: entries.map(({ post, title, link }) => ({
      title,
      description: summary(post),
      link,
      pubDate: post.data.date,
    })),
  });
}
