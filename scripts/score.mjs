// MuseScore 원본을 재생 위치와 연결된 한 줄 악보(static/scores/*.svg)로 바꾼다.
// 사용법: node scripts/score.mjs Band_1
// content/scores.json의 sync는 [악보의 초, 음원의 초] 목록이다. 음원의 템포가 악보와 다른 곳만 적는다.
// excerpt를 적으면 총보 대신 그 파트보를 쓴다.
// parts는 위에서부터 악기 이름과 보표 수다. 화면 왼쪽에 고정해 보여 준다.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

const mscore = process.env.MSCORE ?? '/Applications/MuseScore 4.app/Contents/MacOS/mscore';
const folder = process.env.SCORES ?? join(homedir(), 'Documents/MuseScore4/Scores');
const name = process.argv[2];
const config = JSON.parse(readFileSync('content/scores.json', 'utf8'))[name];
if (!config) throw new Error(`content/scores.json에 ${name}이(가) 없습니다.`);

const tmp = mkdtempSync(join(tmpdir(), 'score-'));
const edit = (file, change) => writeFileSync(file, change(readFileSync(file, 'utf8')));
try {
  // 줄바꿈과 제목을 없애고 아주 넓은 종이에 조판한다. 원본은 건드리지 않는다.
  cpSync(join(folder, config.source), join(tmp, 'in.mscz'));
  execFileSync('unzip', ['-q', 'in.mscz', '-d', 'x'], { cwd: tmp });
  if (config.excerpt) {
    const root = join(tmp, 'x');
    const part = readdirSync(join(root, 'Excerpts')).find(
      (dir) => dir.replace(/^\d+_/, '') === config.excerpt.replaceAll(' ', '_'),
    );
    for (const ext of ['.mscx', '.mss']) {
      const main = readdirSync(root).find((file) => file.endsWith(ext));
      const from = readdirSync(join(root, 'Excerpts', part)).find((file) => file.endsWith(ext));
      cpSync(join(root, 'Excerpts', part, from), join(root, main));
    }
    rmSync(join(root, 'Excerpts'), { recursive: true });
    // 파트보 안에 따로 들어 있는 용지 설정은 .mss와 겹치므로 뺀다.
    const main = readdirSync(root).find((file) => file.endsWith('.mscx'));
    edit(join(root, main), (xml) => xml.replace(/<Style>.*?<\/Style>/s, ''));
  }
  const files = readdirSync(join(tmp, 'x'));
  const find = (ext) =>
    join(
      tmp,
      'x',
      files.find((file) => file.endsWith(ext)),
    );
  edit(find('.mscx'), (xml) =>
    xml.replace(/<LayoutBreak>.*?<\/LayoutBreak>/gs, '').replace(/<VBox>.*?<\/VBox>/gs, ''),
  );
  edit(find('.mss'), (xml) => {
    const style = {
      pageWidth: 200,
      pagePrintableWidth: 199,
      pageHeight: 8,
      pageOddTopMargin: 0.5,
      pageOddLeftMargin: 0.2,
      lastSystemFillLimit: 1,
      enableVerticalSpread: 0,
    };
    for (const [key, value] of Object.entries(style)) {
      xml = xml.replace(new RegExp(`\\s*<${key}>.*?</${key}>`), '');
      xml = xml.replace('</Style>', `<${key}>${value}</${key}></Style>`);
    }
    return xml;
  });
  execFileSync('zip', ['-qr', '../out.mscz', '.'], { cwd: join(tmp, 'x') });
  for (const ext of ['svg', 'spos', 'mpos'])
    execFileSync(mscore, ['-o', `out.${ext}`, 'out.mscz'], { cwd: tmp, stdio: 'ignore' });
  if (readdirSync(tmp).filter((file) => file.endsWith('.svg')).length !== 1)
    throw new Error('악보가 한 줄에 들어가지 않습니다.');

  const sync = config.sync ?? [];
  const warp = (t) => {
    if (sync.length < 2) return t;
    let i = sync.findIndex(([from]) => from > t);
    if (i < 0) i = sync.length - 1;
    const [[a, b], [c, d]] = [sync[Math.max(0, i - 1)], sync[Math.max(1, i)]];
    return b + ((t - a) * (d - b)) / (c - a);
  };
  const positions = (ext) => {
    const xml = readFileSync(join(tmp, `out.${ext}`), 'utf8');
    return {
      // 좌표 파일의 단위는 SVG의 12배다.
      xs: [...xml.matchAll(/<element id="\d+" x="([^"]+)"/g)].map((m) => Math.round(m[1] / 12)),
      events: [...xml.matchAll(/elid="(\d+)" position="(\d+)"/g)].map((m) => [
        +warp(m[2] / 1000).toFixed(3),
        +m[1],
      ]),
    };
  };
  const notes = positions('spos');
  const bars = positions('mpos');

  const svg = readFileSync(join(tmp, 'out-1.svg'), 'utf8');
  const elements = [...svg.matchAll(/<(path|polyline) class="(\w+)"([^>]*?)\/>/g)].map((m) => ({
    kind: m[2],
    ...Object.fromEntries([...m[3].matchAll(/([\w-]+)="([^"]*)"/g)].map((a) => [a[1], a[2]])),
  }));
  const round = (text) => text.replace(/-?\d+\.\d+/g, (n) => String(Math.round(n)));

  // 다섯 줄씩 묶은 보표의 가운데 높이로 음표와 쉼표가 속한 보표를 찾는다.
  const lines = elements.filter((el) => el.kind === 'StaffLines');
  const heights = [...new Set(lines.map((el) => +el.points.split(/[ ,]/)[1]))].sort(
    (a, b) => a - b,
  );
  const staves = heights.filter((_, i) => i % 5 === 2);
  const end = Math.max(...lines.map((el) => +el.points.split(/[ ,]/).at(-2)));
  const nearest = (list, value) =>
    list.reduce((best, x, i) => (Math.abs(x - value) < Math.abs(list[best] - value) ? i : best), 0);
  const starts = staves.map(() => new Set([notes.xs.length]));
  for (const el of elements) {
    if (el.kind !== 'Note' && el.kind !== 'Rest') continue;
    // 변환 없이 좌표로만 그린 음표도 있다. 머리 모양마다 첫 점의 위치가 달라 왼쪽 끝을 따로 찾는다.
    const points = [...(el.d ?? el.points).matchAll(/(-?[\d.]+),(-?[\d.]+)/g)];
    const [scale, , , , x, y] = el.transform
      ? el.transform.match(/-?[\d.]+/g).map(Number)
      : [0, 0, 0, 0, Math.min(...points.map((point) => +point[1])), +points[0][2]];
    Object.assign(el, { x, y, scale, staff: nearest(staves, y), from: nearest(notes.xs, x) });
  }
  // 화음에서 2도로 붙은 음표는 기둥 반대편으로 밀려 그려져 옆 박의 자리에 놓이기도 한다.
  // 음표머리의 왼쪽이나 오른쪽 끝에 닿은 기둥을 찾아, 그 기둥이 선 박으로 정한다.
  const placed = elements.filter((el) => el.staff !== undefined);
  const step = (heights[1] - heights[0]) / 2;
  const head = step * 2.5;
  const stems = elements
    .filter((el) => el.kind === 'Stem')
    .map((el) => {
      // 기둥은 음표 쪽에서 시작한다. 올라가는 기둥은 제자리 음표의 오른쪽 끝에 선다.
      const [x, from, , to] = el.points.match(/-?[\d.]+/g).map(Number);
      const at = nearest(notes.xs, to < from ? x - head : x);
      return { x, at, up: to < from, top: Math.min(from, to), bottom: Math.max(from, to) };
    });
  for (const el of placed) {
    if (el.kind !== 'Note') continue;
    const touching = stems.filter(({ x, top, bottom }) => {
      const gap = x - el.x;
      return (
        (Math.abs(gap) < step / 3 || Math.abs(gap - head) < step / 3) &&
        el.y > top - step &&
        el.y < bottom + step
      );
    });
    // 두 화음의 기둥에 모두 닿으면 제자리에 놓인 쪽을 고른다.
    const stem =
      touching.find(({ x, up }) => Math.abs(x - el.x - (up ? head : 0)) < step / 3) ?? touching[0];
    if (stem) el.from = stem.at;
    if (stem || Math.abs(el.x - notes.xs[el.from]) < 15) continue;
    // 기둥이 없는 온음표는 바로 위나 아래에 제자리로 놓인 음표를 따른다.
    const beside = placed.find(
      (note) =>
        note.kind === 'Note' &&
        note.staff === el.staff &&
        Math.abs(note.y - el.y) < step * 1.5 &&
        Math.abs(note.x - el.x) > head * 0.6 &&
        Math.abs(note.x - el.x) < head * 1.6 &&
        Math.abs(note.x - notes.xs[note.from]) < 15,
    );
    if (beside) el.from = beside.from;
  }
  for (const el of placed) starts[el.staff].add(el.from);

  // 선은 굵기와 점선 모양별로 합치고, 같은 모양의 음표머리는 한 번만 정의한다.
  const strokes = {};
  const heads = new Map();
  let shapes = '';
  let playable = '';
  let top = heights[0];
  let bottom = heights.at(-1);
  for (const el of elements) {
    if (el.kind === 'InstrumentName') continue;
    // 글자와 음표가 잘리지 않도록 모든 도형의 위아래 끝을 잰다.
    const [scaleY, offsetY] = el.transform
      ? [3, 5].map((i) => +el.transform.match(/-?[\d.]+/g)[i])
      : [1, 0];
    for (const [, y] of (el.d ?? el.points).matchAll(/-?[\d.]+,(-?[\d.]+)/g)) {
      top = Math.min(top, y * scaleY + offsetY);
      bottom = Math.max(bottom, y * scaleY + offsetY);
    }
    if (el.points && el.stroke !== 'none') {
      const points = el.points.trim().split(' ');
      (strokes[`${el['stroke-width']} ${el['stroke-dasharray'] ?? ''}`] ??= []).push(
        'M' + points.map(round).join('L'),
      );
    } else if (el.kind === 'Note') {
      const to = Math.min(...[...starts[el.staff]].filter((i) => i > el.from));
      const at = `data-at="${el.from} ${to}"`;
      if (!el.scale) {
        playable += `<path d="${round(el.d)}" ${at}/>`;
        continue;
      }
      if (!heads.has(el.d)) heads.set(el.d, `h${heads.size}`);
      playable += `<use href="#${heads.get(el.d)}" transform="translate(${Math.round(el.x)} ${Math.round(el.y)})scale(${el.scale.toFixed(3)})" ${at}/>`;
    } else {
      const stroke = el.stroke && el.stroke !== 'none';
      const attributes = [
        el.transform && `transform="${el.transform}"`,
        stroke && `stroke="currentColor" stroke-width="${el['stroke-width']}"`,
        el.fill === 'none' && 'fill="none"',
        el['fill-rule'] && `fill-rule="${el['fill-rule']}"`,
      ];
      const d = el.d.replace(/-?\d+\.\d+/g, (n) => String(+(+n).toFixed(1)));
      shapes += `<path ${attributes.filter(Boolean).join(' ')} d="${d}"/>`;
    }
  }
  const margin = 120;
  // 왼쪽은 보표를 묶는 괄호가 들어갈 만큼만 남긴다.
  const left = Math.round(Math.min(...lines.map((el) => +el.points.split(/[ ,]/)[0])) - 200);
  const box = [
    left,
    Math.round(top - margin),
    Math.round(end + margin - left),
    Math.round(bottom - top + 2 * margin),
  ];
  // 악기 이름의 높이는 그 악기 보표들의 가운데이며, 악보 높이에 대한 비율로 적는다.
  let staff = 0;
  const parts = Object.entries(config.parts).map(([label, count]) => {
    const y = (staves[staff] + staves[staff + count - 1]) / 2;
    staff += count;
    return [label, +((y - box[1]) / box[3]).toFixed(4)];
  });
  if (staff !== staves.length) throw new Error(`parts의 보표 수가 ${staves.length}개와 다릅니다.`);
  const rules = Object.entries(strokes)
    .map(([key, d]) => {
      // 옥타브 표시 같은 점선은 간격이 음수로 나오기도 하는데, 그대로 두면 실선이 된다.
      const [width, dash] = key.split(' ');
      const gap = dash && ` stroke-dasharray="${dash.replaceAll('-', '')}"`;
      return `<path fill="none" stroke="currentColor" stroke-width="${width}"${gap} d="${d.join('')}"/>`;
    })
    .join('');
  const data = JSON.stringify({ parts, notes, bars, end: Math.round(end) });
  const defs = [...heads].map(([d, id]) => `<path id="${id}" d="${d}"/>`).join('');
  writeFileSync(
    `static/scores/${name}.svg`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(' ')}" fill="currentColor" data-score='${data}'><defs>${defs}</defs>${rules}${shapes}<g class="notes">${playable}</g></svg>\n`,
  );
} finally {
  rmSync(tmp, { recursive: true });
}
