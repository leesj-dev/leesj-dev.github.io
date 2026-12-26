// 관리 화면에서 받은 이미지를 폴더에 저장한다.
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
} from 'node:fs';
import { basename, extname } from 'node:path';
import { pipeline } from 'node:stream/promises';

/**
 * 있던 파일은 덮어쓰지 않는다. 내용이 같으면 그 파일을 쓰고, 다르면 번호를 붙인다.
 * 붙여 넣은 이미지는 이름이 모두 image라서 fallback으로 이름을 짓는다.
 */
export async function store(request, { name, folder, fallback, formats }) {
  const extension = extname(name).toLowerCase();
  if (!formats.includes(extension))
    throw new Error(`${formats.join(', ')} 이미지만 넣을 수 있습니다.`);
  const title = basename(name, extname(name)).normalize('NFC').toLowerCase();
  const generic = title === 'image';
  const base = generic
    ? fallback
    : title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || fallback;
  mkdirSync(folder, { recursive: true });
  const path = (n) => `${folder}/${base}${n ? `-${n}` : ''}${extension}`;
  const received = `${folder}/.${process.pid}-${Date.now()}`;
  try {
    await pipeline(request, createWriteStream(received));
    const data = readFileSync(received);
    if (!data.length) throw new Error('빈 파일입니다.');
    let n = generic ? 1 : 0;
    while (existsSync(path(n)) && !readFileSync(path(n)).equals(data)) n += n ? 1 : 2;
    if (!existsSync(path(n))) renameSync(received, path(n));
    return path(n);
  } finally {
    rmSync(received, { force: true });
  }
}
