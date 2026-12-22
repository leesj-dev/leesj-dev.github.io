// 글별 조회수. GET은 읽기만 하고, POST는 1을 더한 값을 돌려준다.
const BOT =
  /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|curl|wget|python/i;

const json = (body, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

async function read(env, id) {
  const count = await env.DB.prepare('SELECT count FROM views WHERE id = ?')
    .bind(id)
    .first('count');
  return count === null ? json({ error: 'not found' }, 404) : json({ count });
}

/** 새 글은 처음 읽힐 때 행을 만든다. 아무 이름이나 쌓이지 않도록 사이트의 글 목록과 대조한다. */
async function isPublished(env, id) {
  const response = await fetch(`${env.SITE}/views.json`, { cf: { cacheTtl: 300 } });
  return response.ok && (await response.json()).includes(id);
}

export default {
  async fetch(request, env) {
    const id = new URL(request.url).pathname.match(/^\/api\/views\/([a-z0-9-]{1,100})$/)?.[1];
    if (!id) return json({ error: 'not found' }, 404);
    if (request.method === 'GET') return read(env, id);
    if (request.method !== 'POST') return json({ error: 'method not allowed' }, 405);

    if (request.headers.get('Origin') !== env.SITE) return json({ error: 'forbidden' }, 403);
    if (BOT.test(request.headers.get('User-Agent') ?? 'bot')) return read(env, id);
    // IP는 요청 횟수를 제한할 때만 쓰고 저장하지 않는다.
    const { success } = await env.LIMIT.limit({
      key: request.headers.get('CF-Connecting-IP') ?? 'unknown',
    });
    if (!success) return json({ error: 'too many requests' }, 429);

    const count = await env.DB.prepare(
      'UPDATE views SET count = count + 1 WHERE id = ? RETURNING count',
    )
      .bind(id)
      .first('count');
    if (count !== null) return json({ count });
    if (!(await isPublished(env, id))) return json({ error: 'not found' }, 404);
    return json({
      count: await env.DB.prepare(
        `INSERT INTO views (id, count) VALUES (?, 1)
         ON CONFLICT (id) DO UPDATE SET count = count + 1 RETURNING count`,
      )
        .bind(id)
        .first('count'),
    });
  },
};
