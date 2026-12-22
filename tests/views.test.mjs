import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const wrangler = 'node_modules/wrangler/bin/wrangler.js';
const config = ['-c', 'worker/wrangler.jsonc'];
const state = mkdtempSync(join(tmpdir(), 'views-'));
const env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' };
const published = [...JSON.parse(readFileSync('dist/views.json')), 'new-post'];
const site = createServer((_, response) => response.end(JSON.stringify(published)));
let worker, origin, base;

before(
  async () => {
    site.listen(0, '127.0.0.1');
    await once(site, 'listening');
    origin = `http://127.0.0.1:${site.address().port}`;
    execFileSync(
      process.execPath,
      [wrangler, 'd1', 'migrations', 'apply', 'DB', '--local', '--persist-to', state, ...config],
      { env, stdio: 'pipe' },
    );
    worker = spawn(
      process.execPath,
      [wrangler, 'dev', '--local', '--ip', '127.0.0.1', '--port', '0', '--inspector-port', '0']
        .concat([
          '--persist-to',
          state,
          '--var',
          `SITE:${origin}`,
          '--show-interactive-dev-session=false',
        ])
        .concat(config),
      { env },
    );
    let log = '';
    base = await new Promise((resolve, reject) => {
      const read = (chunk) => {
        log += chunk;
        const url = log.match(/Ready on (http:\/\/[\d.:]+)/)?.[1];
        if (url) resolve(url);
      };
      worker.stdout.on('data', read);
      worker.stderr.on('data', read);
      worker.on('exit', () => reject(new Error(log)));
    });
  },
  { timeout: 60_000 },
);
after(async () => {
  site.close();
  if (worker && worker.exitCode === null) {
    worker.kill();
    await once(worker, 'exit');
  }
  rmSync(state, { recursive: true, force: true });
});

let visitor = 0;
const call = (id, method = 'GET', headers = {}) =>
  fetch(`${base}/api/views/${id}`, {
    method,
    headers: {
      Origin: origin,
      'User-Agent': 'Mozilla/5.0',
      'CF-Connecting-IP': `192.0.2.${++visitor}`,
      ...headers,
    },
  });
const count = async (...args) => (await (await call(...args)).json()).count;

test('기존 글에 초기 조회수가 있다', async () => {
  // 조회수 기능을 붙인 뒤에 쓴 글은 0부터 센다.
  const seeded = readFileSync('worker/migrations/0001_views.sql', 'utf8').matchAll(
    /\('([\w-]+)', \d+\)/g,
  );
  for (const [, id] of seeded) assert.ok((await count(id)) > 0, id);
});
test('GET은 읽기만 하고 POST는 1을 더한다', async () => {
  const start = await count('essay-1');
  assert.equal(await count('essay-1'), start);
  assert.equal(await count('essay-1', 'POST'), start + 1);
  const counts = await Promise.all(Array.from({ length: 10 }, () => count('essay-1', 'POST')));
  assert.equal(Math.max(...counts), start + 11);
});
test('새 글은 공개 목록에 있을 때만 센다', async () => {
  assert.equal((await call('new-post')).status, 404);
  assert.equal(await count('new-post', 'POST'), 1);
  assert.equal(await count('new-post', 'POST'), 2);
  assert.equal((await call('made-up', 'POST')).status, 404);
  assert.equal((await call('Bad_ID', 'POST')).status, 404);
});
test('다른 사이트, 봇, 지나친 요청은 세지 않는다', async () => {
  const start = await count('zoom-fake');
  assert.equal((await call('zoom-fake', 'POST', { Origin: 'https://example.com' })).status, 403);
  assert.equal(await count('zoom-fake', 'POST', { 'User-Agent': 'Googlebot/2.1' }), start);
  assert.equal((await call('zoom-fake', 'DELETE')).status, 405);
  assert.equal(await count('zoom-fake'), start);
  const same = { 'CF-Connecting-IP': '198.51.100.1' };
  const statuses = [];
  // 제한 구간의 경계를 지나더라도 한 번은 막히도록 한도의 두 배보다 많이 보낸다.
  for (let i = 0; i < 65; i++) statuses.push((await call('zoom-fake', 'POST', same)).status);
  assert.ok(statuses.includes(429));
});
