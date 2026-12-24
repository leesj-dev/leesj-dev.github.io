// static의 사진과 음원을 R2에 올린다. 올리지 못한 파일은 목록에 남겨 두었다가 다시 올린다.
// R2에 있는 파일은 지우지 않는다. 로그인은 `npx wrangler login`으로 한다.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const bucket = 'leesj-media';
const list = '.wrangler/pending-media.json';
const types = {
  '.avif': 'image/avif',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.flac': 'audio/flac',
};

/** 아직 R2에 올리지 못한 파일. `photos/...`나 `music/...` 형식이다. */
export const pending = () => (existsSync(list) ? JSON.parse(readFileSync(list, 'utf8')) : []);
function save(keys) {
  mkdirSync(dirname(list), { recursive: true });
  writeFileSync(list, JSON.stringify([...new Set(keys)], null, 2) + '\n');
}
/** 올릴 파일로 적어 둔다. `static/`으로 시작하는 경로를 받는다. */
export const enqueue = (files) =>
  save([...pending(), ...files.map((file) => file.replace(/^static\//, ''))]);

async function put(key) {
  const file = `static/${key}`;
  // 사진은 내용이 바뀌면 이름도 바뀌므로 오래 보관해도 된다.
  const cache = key.startsWith('photos/')
    ? 'public, max-age=31536000, immutable'
    : 'public, max-age=86400';
  const args = ['r2', 'object', 'put', `${bucket}/${key}`, '--file', file, '--remote'];
  args.push('--content-type', types[extname(key).toLowerCase()] ?? 'application/octet-stream');
  args.push('--cache-control', cache);
  const env = { ...process.env, WRANGLER_HIDE_BANNER: 'true', WRANGLER_SEND_METRICS: 'false' };
  await run('node_modules/.bin/wrangler', args, { env, timeout: 600_000 });
}
function reason({ stderr = '', stdout = '', message, killed }) {
  if (killed) return '시간이 초과되었습니다.';
  const text = `${stderr}\n${stdout}`.replace(/\x1b\[[\d;]*m/g, '');
  const [, error] = /\[ERROR\]\s*([^]+?)(?:\n\s*\n|$)/.exec(text) ?? [];
  return error?.trim() || message.split('\n')[0];
}

let queue = Promise.resolve();
/** 남은 파일을 모두 올린다. 실패한 파일은 목록에 남고 이유를 함께 돌려준다. */
export function upload() {
  const task = queue.then(async () => {
    const failed = [];
    const keys = pending();
    const next = async () => {
      for (let key; (key = keys.shift());) {
        try {
          // 올리기 전에 뺀 파일은 올릴 필요가 없다.
          if (existsSync(`static/${key}`)) await put(key);
          save(pending().filter((other) => other !== key));
        } catch (error) {
          failed.push({ key, reason: reason(error) });
        }
      }
    };
    await Promise.all([next(), next(), next()]);
    return { pending: pending(), failed };
  });
  queue = task.catch(() => {});
  return task;
}
