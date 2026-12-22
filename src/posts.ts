import { getCollection, type CollectionEntry } from 'astro:content';
export type Post = CollectionEntry<'posts'>;
const isProblem = ({ data }: Post) => data.categories.includes('PASAT');
async function getAll() {
  return (await getCollection('posts', ({ data }) => !data.draft)).sort(
    (a, b) => b.data.date.getTime() - a.data.date.getTime(),
  );
}
export const getPosts = async () => (await getAll()).filter((post) => !isProblem(post));

/** 제목 ‘Pyeon–Ahn SAT (2) 양적 관계’에서 번호와 이름을 나눈다. */
export async function getProblems() {
  return (await getAll())
    .filter(isProblem)
    .map((post) => {
      const [, number, name] = post.data.title.match(/\((\d+)\)\s*(.+)$/)!;
      return {
        post,
        number: Number(number),
        name,
        subject: post.data.tags,
        href: `/pasat/${number}/`,
        written: post.body?.match(/최초 출제일:\s*([\d.]+\d)/)?.[1],
      };
    })
    .sort((a, b) => a.number - b.number);
}
export type Problem = Awaited<ReturnType<typeof getProblems>>[number];

export function categories(posts: Post[]) {
  return [...new Set(posts.flatMap((post) => post.data.categories))];
}
const formatter = new Intl.DateTimeFormat('en-CA', { dateStyle: 'short', timeZone: 'Asia/Seoul' });
export const formatDate = (date: Date) => formatter.format(date).replaceAll('-', '.');
export function summary({ data, body }: Post) {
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
