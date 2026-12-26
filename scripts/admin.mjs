// `npm run dev`에서만 글, PASAT, 사진, 음악, 프로젝트 관리 화면을 연다. 빌드한 사이트에는 포함되지 않는다.
// 화면은 src/admin에, 화면마다 하는 일은 scripts/admin에 있다.
import { createReadStream, existsSync, globSync } from 'node:fs';
import { basename, extname, resolve } from 'node:path';
import * as media from './media.mjs';
import { articles } from './admin/articles.mjs';
import * as music from './admin/music.mjs';
import * as photos from './admin/photos.mjs';
import * as projects from './admin/projects.mjs';

/**
 * 화면마다 `read`는 GET, `actions`는 JSON을 받는 POST, `uploads`는 파일을 받는 POST로 연다.
 * `data`의 파일이 바뀌면 `page`만 새로 고친다.
 */
const sections = { posts: articles('posts'), pasat: articles('pasat'), photos, music, projects };
const shared = {
  read: { media: () => ({ pending: media.pending() }) },
  actions: { upload: media.upload },
};
const types = {
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};
const pick = (table, name) => (Object.hasOwn(table ?? {}, name) ? table[name] : undefined);

async function respond(request, section, name, query) {
  const find = (kind) => pick(sections[section][kind], name) ?? pick(shared[kind], name);
  if (request.method === 'GET') return find('read')?.(Object.fromEntries(query));
  if (request.method !== 'POST') return;
  const save = find('uploads');
  if (save) return save(request, Object.fromEntries(query));
  const action = find('actions');
  if (!action) return;
  let body = '';
  for await (const chunk of request) body += chunk;
  return (await action(JSON.parse(body))) ?? {};
}

/** @returns {import('astro').AstroIntegration} */
export default () => ({
  name: 'admin',
  hooks: {
    'astro:config:setup'({ command, injectRoute, updateConfig, addWatchFile }) {
      if (command !== 'dev') return;
      for (const file of [
        'admin',
        'media',
        'photos',
        ...globSync('scripts/admin/*.mjs').map((path) => `admin/${basename(path, '.mjs')}`),
      ])
        addWatchFile(resolve(`scripts/${file}.mjs`));
      for (const name of Object.keys(sections))
        injectRoute({ pattern: `/${name}/edit`, entrypoint: `./src/admin/${name}.astro` });
      const pages = new Map(
        Object.values(sections).flatMap(({ data = [], page }) =>
          data.map((file) => [resolve(file), page]),
        ),
      );
      updateConfig({
        vite: {
          plugins: [
            {
              name: 'admin',
              // 저장할 때마다 관리 화면까지 새로 고쳐지지 않게 그 내용을 싣는 화면만 새로 고친다.
              hotUpdate({ file, modules, server }) {
                if (!pages.has(file)) return;
                for (const module of modules) this.environment.moduleGraph.invalidateModule(module);
                server.ws.send({ type: 'full-reload', path: pages.get(file) });
                return [];
              },
            },
          ],
        },
      });
    },
    'astro:server:setup'({ server }) {
      server.middlewares.use(async (request, response, next) => {
        const url = new URL(request.url, 'http://localhost');
        const path = decodeURIComponent(url.pathname);
        const sendFile = (file) => {
          const type = types[extname(file).toLowerCase()];
          response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
          createReadStream(file).pipe(response);
        };
        // Vite는 새로 생긴 파일을 조금 늦게 알아차리므로 방금 올린 이미지는 직접 보낸다.
        if (/^\/(photos|uploads)\/[^\0]+\.\w+$/.test(path) && !path.includes('..')) {
          const file = `static${path}`;
          if (extname(file).toLowerCase() in types && existsSync(file)) return sendFile(file);
        }
        const [, section, rest] = /^\/(\w+)\/edit(\/.*)?$/.exec(path) ?? [];
        if (!pick(sections, section)) return next();
        const send = (status, value) =>
          response
            .writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
            .end(JSON.stringify(value));
        // 이 맥에서 연 관리 화면만 허용한다. 같은 네트워크의 기기와 다른 사이트의 요청은 막는다.
        const { host = '', origin } = request.headers;
        if (
          !/^(127\.|::1$|::ffff:127\.)/.test(request.socket.remoteAddress ?? '') ||
          !/^localhost(:\d+)?$/.test(host) ||
          (origin ? origin !== `http://${host}` : request.method !== 'GET')
        )
          return send(403, { error: '이 맥의 관리 화면에서만 쓸 수 있습니다.' });
        const [, kind, name] = /^\/(api|file)\/(.+?)\/?$/.exec(rest ?? '') ?? [];
        if (!kind) return next();
        try {
          if (kind === 'file') {
            const file = sections[section].file?.(name);
            return file && extname(file).toLowerCase() in types
              ? sendFile(file)
              : send(404, { error: '없는 파일입니다.' });
          }
          const result = await respond(request, section, name, url.searchParams);
          send(result ? 200 : 404, result ?? { error: '없는 기능입니다.' });
        } catch (error) {
          send(400, { error: error.message });
        }
      });
    },
  },
});
