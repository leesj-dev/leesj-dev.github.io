// 도입 장면의 첫 프레임을 PNG로 저장한다. 개발 서버가 떠 있어야 한다.
// node first.mjs out/first.png [개발 서버 주소]
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [out, site = 'http://localhost:4321'] = process.argv.slice(2);
const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const profile = await mkdtemp(join(tmpdir(), 'night-'));
const browser = spawn(
  chrome,
  ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'],
  { stdio: ['ignore', 'ignore', 'pipe'] },
);
const closed = new Promise((resolve) => browser.on('exit', resolve));
try {
  const port = await new Promise((resolve, reject) => {
    let log = '';
    browser.stderr.on('data', (chunk) => {
      log += chunk;
      const found = log.match(/ws:\/\/[^:]+:(\d+)/);
      if (found) resolve(found[1]);
    });
    browser.on('exit', () => reject(new Error(log)));
  });
  const tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const socket = new WebSocket(tabs.find((tab) => tab.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve) => (socket.onopen = resolve));
  let id = 0;
  const receive = (match) =>
    new Promise((resolve) => {
      const listen = ({ data }) => {
        const message = JSON.parse(data);
        if (!match(message)) return;
        socket.removeEventListener('message', listen);
        resolve(message);
      };
      socket.addEventListener('message', listen);
    });
  const send = (method, params) => {
    const call = ++id;
    const reply = receive((message) => message.id === call);
    socket.send(JSON.stringify({ id: call, method, params }));
    return reply;
  };
  await send('Page.enable');
  const loaded = receive((message) => message.method === 'Page.loadEventFired');
  await send('Page.navigate', { url: `${site}/about/` });
  await loaded;
  // 원본과 같은 16:10으로 그린다. 화면에서는 장면처럼 가운데를 잘라 쓴다(object-fit: cover).
  const expression = `(async () => {
    const { createNight } = await import('${site}/src/lib/night.ts');
    const canvas = document.createElement('canvas');
    const scene = await createNight(canvas, '${site}/intro/gl');
    scene.resize(2560, 1600);
    scene.draw(0, 0);
    return canvas.toDataURL('image/png');
  })()`;
  const { result } = await send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description);
  await writeFile(out, Buffer.from(result.result.value.split(',')[1], 'base64'));
} finally {
  browser.kill();
  await closed;
  await rm(profile, { recursive: true, force: true });
}
