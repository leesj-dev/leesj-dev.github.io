// 사진 관리 화면이 하는 일. 변환과 목록은 scripts/photos.mjs를 함께 쓴다.
import { execFile } from 'node:child_process';
import { createWriteStream, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import { enqueue } from '../media.mjs';
import { add, files, read as list, remove, write } from '../photos.mjs';

const run = promisify(execFile);
const table = 'content/regions.json';
const readGroups = () => JSON.parse(readFileSync(table, 'utf8'));
/** 이 서버를 켠 동안 추가한 사진의 추천 장소와, 되돌릴 수 있게 남겨 둔 제외한 사진 */
const hints = {};
const removed = new Map();

export const data = ['content/photos.json', table];
export const page = '/photos/index.html';

async function suggest(path) {
  const tags = ['-DateTimeOriginal', '-OffsetTimeOriginal', '-GPSLatitude', '-GPSLongitude'];
  const [exif] = JSON.parse((await run('exiftool', ['-json', '-n', ...tags, path])).stdout);
  if (!exif.DateTimeOriginal) return;
  const time = exif.DateTimeOriginal.slice(0, 19).replace(/^(\d+):(\d+):(\d+) /, '$1-$2-$3T');
  const args = [Date.parse(time + (exif.OffsetTimeOriginal ?? '')) / 1000];
  if (exif.GPSLatitude) args.push(exif.GPSLatitude, exif.GPSLongitude);
  return JSON.parse((await run('python3', ['scripts/places.py', ...args])).stdout);
}

export const uploads = {
  async add(request, { name, id }) {
    const folder = mkdtempSync(join(tmpdir(), 'photo-'));
    try {
      let path = join(folder, basename(name));
      await pipeline(request, createWriteStream(path));
      const original = path;
      if (/\.hei[cf]$/i.test(path)) {
        path = path.replace(/\.\w+$/, '.tiff');
        await run('sips', ['-s', 'format', 'tiff', original, '--out', path]);
      }
      const result = await add(path, id).catch((error) => {
        throw /unsupported image/.test(error.message) ? new Error('열 수 없는 형식입니다.') : error;
      });
      try {
        hints[result.id] = await suggest(original);
        return result;
      } catch (error) {
        // 터미널에 전체 디스크 접근 권한이 없으면 사진 앱을 읽지 못한다. 추천 없이 추가한다.
        console.warn(error.message);
        return { ...result, unread: true };
      }
    } finally {
      rmSync(folder, { recursive: true });
    }
  },
};

export const read = {
  data: () => ({ photos: list(), groups: readGroups(), hints }),
};

export const actions = {
  edit({ id, group, ...input }) {
    const text = Object.fromEntries(
      ['alt', 'region', 'spot', 'date'].map((key) => [key, String(input[key] ?? '').trim()]),
    );
    if (text.spot && !text.region) throw new Error('지역도 적어 주세요.');
    if (text.date && !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(text.date))
      throw new Error('촬영 시각을 2026-06-16 20:47:00처럼 적어 주세요.');
    const photos = list();
    const at = photos.findIndex((photo) => photo.id === id);
    if (at < 0) throw new Error(`없는 사진입니다: ${id}`);
    const { id: _, alt, region, spot, date, ...rest } = photos[at];
    photos[at] = {
      id,
      alt: text.alt,
      ...(text.region && { region: text.region }),
      ...(text.spot && { spot: text.spot }),
      date: text.date,
      ...rest,
    };
    write(photos);
    // 묶음은 지역에 딸린 값이라 지역을 바꾼 저장에서는 건드리지 않는다.
    if (group !== undefined && text.region && text.region === region) {
      const groups = readGroups();
      const name = String(group).trim();
      if (name && name !== region) groups[region] = name;
      else delete groups[region];
      writeFileSync(table, JSON.stringify(groups, null, 2) + '\n');
    }
  },
  remove({ id }) {
    const photo = list().find((item) => item.id === id);
    const copies = files(id).map((file) => [file, readFileSync(file)]);
    remove(id);
    removed.set(id, { photo, copies });
  },
  restore({ id }) {
    const { photo, copies } = removed.get(id) ?? {};
    if (!photo) throw new Error('되돌릴 사진이 없습니다.');
    if (list().some((item) => item.id === id)) throw new Error('같은 주소의 사진이 이미 있습니다.');
    copies.forEach(([file, content]) => writeFileSync(file, content));
    enqueue(copies.map(([file]) => file));
    write([...list(), photo]);
    removed.delete(id);
  },
};
