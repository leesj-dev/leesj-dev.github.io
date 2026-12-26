// Lightroom에서 내보낸 사진을 AVIF로 줄여 static/photos에 두고 content/photos.json에 적는다.
// 추가: node scripts/photos.mjs <사진>... (주소를 정하려면 <주소>=<사진>)
// 제외: node scripts/photos.mjs --remove <주소>...
// 이미 있는 사진은 파일과 촬영 정보만 새로 고치고, 직접 적은 항목은 그대로 둔다. exiftool이 필요하다.
// 추가한 사진은 R2에도 올린다. 관리 화면(scripts/admin/photos.mjs)도 여기의 함수를 쓴다.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { globSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, extname } from 'node:path';
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import { rgbaToThumbHash } from 'thumbhash';
import { enqueue, upload } from './media.mjs';

const list = 'content/photos.json';
const folder = 'static/photos';
// 긴 변의 길이. 2560까지는 늘 만들고, 3840은 원본이 그만큼 클 때만 만든다.
const sizes = [640, 1280, 2560, 3840];
const quality = 75;
const cameras = {
  'ILCE-7M3': 'Sony α7 III',
  'ILCE-7M4': 'Sony α7 IV',
  'DSC-RX100M6': 'Sony RX100 VI',
};

function shot(path) {
  const tags = [
    'DateTimeOriginal',
    'Model',
    'FocalLength',
    'FocalLengthIn35mmFormat',
    'FNumber',
    'ExposureTime',
    'ISO',
  ];
  const out = execFileSync('exiftool', ['-json', '-n', ...tags.map((tag) => `-${tag}`), path]);
  const [exif] = JSON.parse(out);
  const time = exif.ExposureTime;
  // 센서 크기가 다르면 실제 초점 거리만으로는 화각을 비교할 수 없으므로 35mm 환산값을 쓴다.
  const focal = exif.FocalLengthIn35mmFormat || exif.FocalLength;
  const facts = {
    date: exif.DateTimeOriginal?.slice(0, 19).replace(/^(\d+):(\d+):/, '$1-$2-'),
    camera: cameras[exif.Model] ?? exif.Model,
    lens: focal && `${Math.round(focal)}mm`,
    aperture: exif.FNumber && `f/${+exif.FNumber.toFixed(1)}`,
    shutter: time && (time < 0.3 ? `1/${Math.round(1 / time)}s` : `${+time.toFixed(1)}s`),
    iso: exif.ISO && `ISO ${exif.ISO}`,
  };
  return Object.fromEntries(Object.entries(facts).filter(([, value]) => value));
}

export const read = () => JSON.parse(readFileSync(list, { encoding: 'utf8', flag: 'a+' }) || '[]');
export const write = (photos) => writeFileSync(list, JSON.stringify(photos, null, 2) + '\n');
export const files = (id) => globSync(`${folder}/${id}.*.avif`);

/** 사진을 받기 전에 보여 줄 흐린 사진을 25바이트 안팎으로 줄여 base64로 적는다. */
export async function blur(image) {
  const { data, info } = await image
    .resize(100, 100, { fit: 'inside' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return Buffer.from(rgbaToThumbHash(info.width, info.height, data)).toString('base64');
}

/** 카메라의 번호는 한 바퀴 돌면 겹친다. 시차를 고쳤을 수 있으므로 분과 초가 같으면 같은 사진으로 본다. */
function free(id, date) {
  const same = (photo) => !photo?.date || !date || photo.date.slice(14) === date.slice(14);
  const photos = read();
  let name = id;
  for (let n = 2; !same(photos.find((photo) => photo.id === name)); n++) name = `${id}-${n}`;
  return name;
}

/** 사진을 추가한다. id를 주면 그 주소의 사진을 바꾸고, 주지 않으면 파일 이름으로 정한다. */
export async function add(path, id) {
  const { date, ...facts } = shot(path);
  id ??= free(
    basename(path, extname(path))
      .replace(/-Enhanced-NR$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, ''),
    date,
  );
  if (!/^[a-z0-9-]+$/.test(id)) throw new Error('파일 이름을 영문이나 숫자로 바꿔 주세요.');

  // 회전을 적용하고 메타데이터(위치 포함)는 옮기지 않는다.
  const { data, info } = await sharp(path)
    .autoOrient()
    .toColorspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  const image = () => sharp(data, { raw: { width, height, channels } });
  const made = sizes.filter((size) => size <= Math.max(2560, width, height));
  // 다시 보정한 사진이 예전 캐시로 보이지 않도록 내용이나 품질이 바뀌면 파일 이름도 바뀐다.
  const hash = createHash('sha256')
    .update(readFileSync(path))
    .update(`${quality}`)
    .digest('hex')
    .slice(0, 8);
  const avif = await Promise.all(
    made.map((size) =>
      image().resize(size, size, { fit: 'inside' }).avif({ quality, effort: 5 }).toBuffer(),
    ),
  );
  const [r, g, b] = await image().resize(1, 1, { fit: 'fill' }).raw().toBuffer();
  const color = `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;

  const thumbhash = await blur(image());

  mkdirSync(folder, { recursive: true });
  files(id).forEach((file) => rmSync(file));
  const paths = made.map((size) => `${folder}/${id}.${hash}-${size}.avif`);
  avif.forEach((file, i) => writeFileSync(paths[i], file));
  enqueue(paths);
  const photos = read();
  const old = photos.find((photo) => photo.id === id);
  const next = {
    ...facts,
    src: `/photos/${id}.${hash}`,
    sizes: made,
    width,
    height,
    color,
    thumbhash,
  };
  // 카메라 시계가 현지 시각이 아니어서 고친 날짜는 되돌리지 않는다.
  if (old) Object.assign(old, next, { date: old.date || date });
  else photos.push({ id, alt: '', date: date ?? '', ...next });
  write(photos);
  return { id, replaced: Boolean(old) };
}

export function remove(id) {
  const photos = read();
  const at = photos.findIndex((photo) => photo.id === id);
  if (at < 0) throw new Error(`없는 사진입니다: ${id}`);
  photos.splice(at, 1);
  write(photos);
  files(id).forEach((file) => rmSync(file));
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({
    options: { remove: { type: 'boolean' } },
    allowPositionals: true,
  });
  for (const arg of positionals) {
    if (values.remove) {
      remove(arg);
      continue;
    }
    const [, name, path] = arg.match(/^(?:([a-z0-9-]+)=)?(.+)$/s);
    const { id, replaced } = await add(path, name);
    console.log(id, replaced ? '교체' : '추가');
  }
  const { failed } = await upload();
  for (const { key, reason } of failed) console.error(`R2에 올리지 못했습니다: ${key} (${reason})`);
  if (failed.length) process.exitCode = 1;
}
