import { getPosts, getProblems } from '../posts';
/** 조회수를 셀 수 있는 ID 목록. Worker가 새 글을 처음 셀 때 확인한다. */
export async function GET() {
  const problems = (await getProblems()).map(({ post }) => post);
  return Response.json([...[...(await getPosts()), ...problems].map(({ id }) => id), 'music']);
}
