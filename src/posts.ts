import { getCollection, type CollectionEntry } from 'astro:content';
export type Post = CollectionEntry<'posts'>;
type ProblemPost = CollectionEntry<'pasat'>;
const newest = (a: Post | ProblemPost, b: Post | ProblemPost) =>
  b.data.date.getTime() - a.data.date.getTime();
export const getPosts = async () =>
  (await getCollection('posts', ({ data }) => !data.draft)).sort(newest);

export async function getProblems() {
  return (await getCollection('pasat', ({ data }) => !data.draft))
    .map((post) => ({
      post,
      number: post.data.number,
      name: post.data.title,
      subject: post.data.subject,
      href: `/pasat/${post.data.number}/`,
      written: post.body?.match(/최초 출제일:\s*([\d.]+\d)/)?.[1],
    }))
    .sort((a, b) => a.number - b.number);
}
export type Problem = Awaited<ReturnType<typeof getProblems>>[number];

export function categories(posts: Post[]) {
  return [...new Set(posts.flatMap((post) => post.data.categories))];
}
const formatter = new Intl.DateTimeFormat('en-CA', { dateStyle: 'short', timeZone: 'Asia/Seoul' });
export const formatDate = (date: Date) => formatter.format(date).replaceAll('-', '.');
export function summary({ data, body }: Post | ProblemPost) {
  if (data.description) return data.description;
  const paragraph = body
    ?.split(/\r?\n/)
    .find((line) => /^[가-힣A-Za-z]/.test(line.trim()) && line.length > 12);
  return (
    paragraph
      ?.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[*`]/g, '')
      .replace(/\$[^$]+\$/g, '…')
      .slice(0, 320) || data.title
  );
}
