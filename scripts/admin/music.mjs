// 음악 관리 화면이 하는 일. 음원은 static/music에 두고 content/music.json에 적는다.
import { createHash } from 'node:crypto';
import {
  createWriteStream,
  existsSync,
  globSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { basename, extname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { enqueue } from '../media.mjs';

const list = 'content/music.json';
const folder = 'static/music';
const formats = ['.mp3', '.wav', '.m4a', '.aac', '.ogg', '.flac'];

export const data = [list];
export const page = '/music/index.html';

const digest = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16);
const load = () => {
  const text = readFileSync(list, 'utf8');
  return { tracks: JSON.parse(text), version: digest(text) };
};

export const read = {
  data: () => ({
    ...load(),
    scores: globSync('static/scores/*.svg')
      .map((file) => file.slice('static'.length))
      .sort(),
  }),
};

export const actions = {
  /** 목록 전체를 저장한다. 화면을 연 뒤에 파일이 바뀌었으면 덮어쓰지 않는다. */
  save({ tracks, version }) {
    const text = readFileSync(list, 'utf8');
    if (digest(text) !== version)
      throw new Error('music.json이 다른 곳에서 바뀌었습니다. 화면을 새로 고쳐 주세요.');
    // 음원은 Git에 없어서, 원래 적혀 있던 곡은 파일이 없어도 된다.
    const listed = new Set(JSON.parse(text).map(({ audio }) => audio));
    for (const { title, date, audio, follow } of tracks) {
      if (!title?.trim()) throw new Error('곡 이름을 적어 주세요.');
      if (!/^\d{4}\.\d{2}\.\d{2}\.$/.test(date))
        throw new Error('날짜를 2026.01.31.처럼 적어 주세요.');
      for (const path of [listed.has(audio) ? undefined : audio, follow])
        if (path?.startsWith('/') && !existsSync(`static${path}`))
          throw new Error(`없는 파일입니다: ${path}`);
    }
    writeFileSync(list, JSON.stringify(tracks, null, 2) + /\n?$/.exec(text)[0]);
    return { version: load().version };
  },
};

export const uploads = {
  /** 음원을 저장하고 주소를 돌려준다. 이름이 같은 다른 파일은 덮어쓰지 않는다. */
  async add(request, { name }) {
    const extension = extname(name).toLowerCase();
    if (!formats.includes(extension))
      throw new Error(`${formats.join(', ')} 파일만 추가할 수 있습니다.`);
    const title = basename(name, extname(name)).normalize('NFC').trim();
    const base = title.replace(/\s+/g, '_').replace(/[/\\?#%"<>|*:]/g, '_');
    // 같은 디스크에 받아야 옮길 때 다시 복사하지 않는다.
    mkdirSync('.wrangler', { recursive: true });
    const temporary = mkdtempSync('.wrangler/music-');
    try {
      const received = join(temporary, 'audio');
      await pipeline(request, createWriteStream(received));
      if (!statSync(received).size) throw new Error('빈 파일입니다.');
      const same = (path) => readFileSync(path).equals(readFileSync(received));
      // 이 컴퓨터에 없는 곡의 이름도 피한다. 그대로 올리면 R2의 파일을 덮어쓴다.
      const listed = new Set(load().tracks.map(({ audio }) => audio));
      const taken = (path) =>
        existsSync(path) ? !same(path) : listed.has(path.slice('static'.length));
      let path = `${folder}/${base}${extension}`;
      for (let n = 2; taken(path); n++) path = `${folder}/${base}_${n}${extension}`;
      if (!existsSync(path)) renameSync(received, path);
      enqueue([path]);
      return { audio: path.slice('static'.length), title: title.replaceAll('_', ' ') };
    } finally {
      rmSync(temporary, { recursive: true });
    }
  },
};
