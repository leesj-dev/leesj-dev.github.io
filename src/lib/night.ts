// 문밖의 밤 풍경을 WebGL2로 그린다. 좌표와 재질 값은 scripts/intro/scene.py를 따르며, 위쪽은 z축이다.
// 먼 산은 Cycles로 그린 레이어를 쓰고 하늘, 별, 호수, 열차, 풀, 꽃, 반딧불은 매번 계산한다.

type Range = { at: number; n: number; lo: number[]; hi: number[] };
type Head = {
  starPos: Range;
  starTone: Range;
  milky: [number, number, number];
  ground: Range & { w: number; h: number };
  flowerPos: Range;
  flowerTurn: Range;
  flowerCount: number[];
  flowerMesh: { v: number; nv: number; f: number; nf: number }[];
  flowerVert: Range;
  flowerPart: Range;
  flowerFace: Range;
  flies: Range;
  lut: Range & { size: number };
};
type Value = number | readonly number[] | WebGLTexture;
type Target = { frame: WebGLFramebuffer; texture: WebGLTexture; width: number; height: number };

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// scene.py의 path()와 같은 계산
const STEPS = 6000;
const PATH = (() => {
  const run = (k: number) => {
    let y = -5.4;
    const out = new Float32Array(STEPS + 1);
    for (let i = 0; i <= STEPS; i++) {
      const t = i / STEPS;
      out[i] = y;
      const w = 1 - smooth(0.3, 0.7, -y);
      const speed = Math.max(-y, 0) * (1 - w) + 1.15 * w;
      y += (k * speed * smooth(0.05, 0.25, t) * (1 - smooth(0.84, 1, t))) / STEPS;
    }
    return out;
  };
  let [low, high] = [0.1, 20];
  for (let i = 0; i < 40; i++) {
    const k = (low + high) / 2;
    if (run(k)[STEPS] < 0.95) low = k;
    else high = k;
  }
  return run(low);
})();

export function pose(t: number, aspect: number) {
  const at = Math.min(STEPS - 1, Math.floor(t * STEPS));
  const y = PATH[at] + (PATH[at + 1] - PATH[at]) * (t * STEPS - at);
  const lens = 27 - 3 * ((y + 5.4) / 6.35);
  const pitch = ((-0.8 + 7.9 * smooth(0.35, 1, t)) * Math.PI) / 180;
  // 원본은 16:10이고 화면을 꽉 채우도록 자른다(object-fit: cover).
  const full = 18 / lens;
  const [x, h] = aspect > 1.6 ? [full, full / aspect] : [(full / 1.6) * aspect, full / 1.6];
  return {
    eye: [0, y, 1.32 - 0.42 * smooth(0.45, 1, t)] as const,
    turn: [Math.cos(pitch), Math.sin(pitch)] as const,
    half: [x, h] as const,
    full,
    focus: 1 / (5.5 + 44 * smooth(0.22, 0.62, t)),
    aperture: lens / 1.4 / 2000,
    exposure: 0.9 + 1.5 * (1 - smooth(0, 0.36, t)),
    train: -150 + 165 * smooth(0.3, 1.15, t),
    door: smooth(0, 0.52, t),
  };
}

// 셰이더는 night 폴더의 GLSL 파일에 있다. #include는 여기에서 풀어 넣는다.
const files = import.meta.glob<string>('./night/*', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const read = (name: string): string =>
  files[`./night/${name}`].replace(/#include "(.+)"/g, (_, part) => read(part));
const shaders = {
  sky: ['screen.vert', 'sky.frag'],
  stars: ['stars.vert', 'stars.frag'],
  hills: ['screen.vert', 'hills.frag'],
  solid: ['solid.vert', 'tone.frag'],
  windows: ['windows.vert', 'windows.frag'],
  lake: ['lake.vert', 'lake.frag'],
  grass: ['grass.vert', 'tone.frag'],
  flower: ['flower.vert', 'tone.frag'],
  focus: ['screen.vert', 'focus.frag'],
  flies: ['flies.vert', 'flies.frag'],
  room: ['screen.vert', 'room.frag'],
  bright: ['screen.vert', 'bright.frag'],
  shrink: ['screen.vert', 'shrink.frag'],
  spread: ['screen.vert', 'spread.frag'],
  finish: ['screen.vert', 'finish.frag'],
};

const MARK = 32; // 문 앞에 난 풀을 표시하는 값

async function unpack(response: Response) {
  const stream = response.body!.pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

export async function createNight(
  canvas: HTMLCanvasElement,
  base: string,
  detail = 1,
  signal?: AbortSignal,
) {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    powerPreference: 'high-performance',
  })!;
  if (!gl?.getExtension('EXT_color_buffer_float')) throw new Error('WebGL2를 쓸 수 없습니다.');
  const load = async (name: string) => {
    const response = await fetch(`${base}/${name}`, { signal });
    if (!response.ok) throw new Error(`${name}: ${response.status}`);
    return response.blob();
  };
  const picture = async (name: string) =>
    createImageBitmap(await load(name), {
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'none',
    });
  // 셰이더는 자산을 받는 동안 한꺼번에 컴파일한다. 하나씩 결과를 물으면 그때마다 화면이 멈춘다.
  const programs = Object.entries(shaders).map(([name, sources]) => {
    const program = gl.createProgram();
    for (const [i, file] of sources.entries()) {
      const shader = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER)!;
      gl.shaderSource(shader, `#version 300 es\n${read(file)}`);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    return [name, program] as const;
  });
  const [data, lamp, room, milky, far, near] = await Promise.all([
    load('scene.bin').then((blob) => unpack(new Response(blob))),
    load('room.bin').then((blob) => unpack(new Response(blob))),
    picture('room.avif'),
    picture('milky.avif'),
    picture('far.avif'),
    picture('near.avif'),
  ]);
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const compiling = ([, program]: (typeof programs)[number]) =>
    parallel && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR);
  while (programs.some(compiling)) {
    signal?.throwIfAborted();
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  const start = 4 + new DataView(data).getUint32(0, true);
  const head: Head = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, start - 4)));
  const u8 = (r: Range) => new Uint8Array(data, start + r.at, r.n);
  const u16 = (r: Range) => new Uint16Array(data, start + r.at, r.n);

  // ---------- 셰이더와 그림 ----------
  const VOLUMES = new Set(['tLut', 'tLight', 'tDetail']);
  const units = new Map<string, number>();
  const setter = (program: WebGLProgram) => {
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error(
        [program, ...gl.getAttachedShaders(program)!]
          .map((it, i) => (i ? gl.getShaderInfoLog(it) : gl.getProgramInfoLog(it)))
          .join('\n'),
      );
    const places = new Map<string, WebGLUniformLocation | null>();
    return (values: Record<string, Value>) => {
      gl.useProgram(program);
      for (const [name, value] of Object.entries(values)) {
        if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name));
        const place = places.get(name)!;
        if (!place) continue;
        if (typeof value === 'number') gl.uniform1f(place, value);
        else if (Array.isArray(value))
          [gl.uniform2fv, gl.uniform3fv, gl.uniform4fv][value.length - 2].call(gl, place, value);
        else {
          if (!units.has(name)) units.set(name, units.size);
          gl.activeTexture(gl.TEXTURE0 + units.get(name)!);
          gl.bindTexture(VOLUMES.has(name) ? gl.TEXTURE_3D : gl.TEXTURE_2D, value as WebGLTexture);
          gl.uniform1i(place, units.get(name)!);
        }
      }
    };
  };
  const use = Object.fromEntries(
    programs.map(([name, program]) => [name, setter(program)]),
  ) as Record<keyof typeof shaders, ReturnType<typeof setter>>;

  const wrap = (target: number, filter: number) => {
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R])
      if (axis !== gl.TEXTURE_WRAP_R || target === gl.TEXTURE_3D)
        gl.texParameteri(target, axis, gl.CLAMP_TO_EDGE);
  };
  const upload = (image: ImageBitmap) => {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    wrap(gl.TEXTURE_2D, gl.LINEAR_MIPMAP_LINEAR);
    image.close();
    return texture;
  };
  const [tMilky, tFar, tNear] = [milky, far, near].map(upload);
  const tLut = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_3D, tLut);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  const n = head.lut.size;
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGB8, n, n, n, 0, gl.RGB, gl.UNSIGNED_BYTE, u8(head.lut));
  wrap(gl.TEXTURE_3D, gl.LINEAR);

  // 방의 조명: 문 각도 16단계를 깊이로 쌓아, 각도 사이는 그래픽 카드가 이어 준다.
  const ANGLES = 16;
  const volume = (
    width: number,
    height: number,
    format: number,
    type: number,
    values: ArrayBufferView,
  ) => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_3D, texture);
    gl.texImage3D(gl.TEXTURE_3D, 0, format, width, height, ANGLES, 0, gl.RGBA, type, values);
    wrap(gl.TEXTURE_3D, gl.LINEAR);
    return texture;
  };
  const [lw, lh] = [36, 93];
  const size = lw * lh * ANGLES * 3;
  const packed = new Uint8Array(lamp);
  const logs = new Int32Array(size);
  for (let i = 0; i < size; i++) {
    const v = packed[i] | (packed[i + size] << 8);
    logs[i] = (v >>> 1) ^ -(v & 1);
    if (i % (lw * 3) >= 3) logs[i] += logs[i - 3];
  }
  for (let i = lw * lh * 3; i < size; i++) logs[i] += logs[i - lw * lh * 3];
  const glow = new Float32Array((size / 3) * 4);
  for (let i = 0; i < size; i++) glow[Math.floor(i / 3) * 4 + (i % 3)] = logs[i] / 64;
  const tLight = volume(lw, lh, gl.RGBA16F, gl.FLOAT, glow);
  const sheet = new OffscreenCanvas(room.width, room.height).getContext('2d', {
    willReadFrequently: true,
  })!;
  sheet.drawImage(room, 0, 0);
  const { data: tiles } = sheet.getImageData(0, 0, room.width, room.height);
  const tDetail = volume(192, 224, gl.RGBA8, gl.UNSIGNED_BYTE, tiles);
  room.close();

  // ---------- 도형 ----------
  const store = (values: AllowSharedBufferSource, target: number = gl.ARRAY_BUFFER) => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(target, buffer);
    gl.bufferData(target, values, gl.STATIC_DRAW);
    return buffer;
  };
  /** [위치, 개수, 형식, 정규화, 간격, 시작, 인스턴스 여부] */
  type Slot = [number, number, number, boolean, number, number, number];
  const bind = (buffer: WebGLBuffer, slots: Slot[]) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    for (const [place, size, type, fixed, stride, offset, each] of slots) {
      gl.enableVertexAttribArray(place);
      gl.vertexAttribPointer(place, size, type, fixed, stride, offset);
      gl.vertexAttribDivisor(place, each);
    }
  };
  const array = (fill: () => void) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    fill();
    gl.bindVertexArray(null);
    return vao;
  };
  const empty = gl.createVertexArray();
  const starCount = head.starPos.n / 2;
  const stars = array(() => {
    bind(store(u16(head.starPos)), [[0, 2, gl.UNSIGNED_SHORT, true, 0, 0, 0]]);
    bind(store(u8(head.starTone)), [[1, 2, gl.UNSIGNED_BYTE, true, 0, 0, 0]]);
  });

  const { w: gw, h: gh } = head.ground;
  const relief = u8(head.ground);
  const height = (x: number, y: number) => {
    const s = Math.min(1, Math.max(0, (y - 1) / 15));
    const fx = Math.min(gw - 1.001, Math.max(0, (((x + 16) / 32) * 219) / 2));
    const fy = Math.min(gh - 1.001, Math.max(0, (((y - 0.16) / 19.84) * 149) / 2));
    const [i, j] = [Math.floor(fx), Math.floor(fy)];
    const at = (a: number, b: number) => relief[b * gw + a] / 255;
    const top = at(i, j) + (at(i + 1, j) - at(i, j)) * (fx - i);
    const low = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * (fx - i);
    const bump = (top + (low - top) * (fy - j) - 0.5) * 0.42 * Math.min(1, y / 3) * (1 - 0.6 * s);
    const edge = 0.3 * Math.min(1.3, Math.max(0, Math.abs(x) / 9 - 0.4)) * (1 - s);
    return -0.06 - 1.75 * s ** 1.7 + bump + edge;
  };

  const solid: number[] = [];
  const quad = (points: number[][], tone: number[], moving: number) => {
    for (const k of [0, 1, 2, 0, 2, 3]) solid.push(...points[k], ...tone, moving);
  };
  // 뒤에서 달빛을 받으므로 앞면은 어둡고 윗면은 밝다.
  const box = (a: number[], b: number[], front: number[], top: number[], moving = 0) => {
    const [x0, y0, z0, x1, y1, z1] = [...a, ...b];
    const point = (x: number, y: number, z: number) => [x, y, z];
    quad(
      [point(x0, y0, z0), point(x1, y0, z0), point(x1, y0, z1), point(x0, y0, z1)],
      front,
      moving,
    );
    quad([point(x0, y0, z1), point(x1, y0, z1), point(x1, y1, z1), point(x0, y1, z1)], top, moving);
    quad(
      [point(x0, y0, z0), point(x0, y1, z0), point(x0, y1, z1), point(x0, y0, z1)],
      front,
      moving,
    );
    quad(
      [point(x1, y0, z0), point(x1, y1, z0), point(x1, y1, z1), point(x1, y0, z1)],
      front,
      moving,
    );
  };
  const pier = [0.0035, 0.006, 0.0095];
  box([-900, 194.2, 1.2], [900, 197.8, 1.85], pier, [0.012, 0.017, 0.024]);
  for (let x = -300; x < 300; x += 15) box([x, 195.2, -2], [x + 1.1, 196.8, 1.25], pier, pier);
  const lit = [2.6, 1.352, 0.442];
  const panes: number[] = [];
  const pane = (x0: number, x1: number, z0: number, z1: number, tone: number[]) => {
    const place = [(x0 + x1) / 2, 194.45, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, ...tone];
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, -1],
      [1, 1],
      [-1, 1],
    ])
      panes.push(...place, a, b);
  };
  for (let c = 0; c < 4; c++) {
    const x = c * 17.6;
    box([x, 194.6, 1.9], [x + 17, 197.4, 5.2], [0.012, 0.018, 0.028], [0.09, 0.13, 0.19], 1);
    for (let k = 0; k < 7; k++) {
      const door = k === 1 || k === 5;
      const from = x + (door ? 1 : 0.8) + k * 2.2;
      const [low, high] = door ? [2.25, 4.6] : [3.15, 4.35];
      pane(from, from + (door ? 1.5 : 1.8), low, high, lit);
    }
  }
  // 전조등은 옆에서 보면 폭이 7cm뿐이라, 밝기의 합을 지키면서 넓힌다.
  pane(69.85, 70.2, 2.58, 2.93, [4.3, 3.44, 2.15]);
  const trainCount = solid.length / 7;
  const windows = array(() =>
    bind(store(new Float32Array(panes)), [
      [0, 3, gl.FLOAT, false, 40, 0, 0],
      [1, 2, gl.FLOAT, false, 40, 12, 0],
      [2, 3, gl.FLOAT, false, 40, 20, 0],
      [3, 2, gl.FLOAT, false, 40, 32, 0],
    ]),
  );
  const soil = [0.0006, 0.0012, 0.0011];
  for (let j = 0; j < 60; j++)
    for (let i = 0; i < 80; i++) {
      const [x0, x1] = [i, i + 1].map((k) => -16 + (k * 32) / 80);
      const [y0, y1] = [j, j + 1].map((k) => 0.16 + (k * 19.84) / 60);
      const corner = (x: number, y: number) => [x, y, height(x, y)];
      quad([corner(x0, y0), corner(x1, y0), corner(x1, y1), corner(x0, y1)], soil, 0);
    }
  const solidCount = solid.length / 7;
  const solids = array(() =>
    bind(store(new Float32Array(solid)), [
      [0, 3, gl.FLOAT, false, 28, 0, 0],
      [1, 4, gl.FLOAT, false, 28, 12, 0],
    ]),
  );

  // 풀: 멀어질수록 가닥을 줄이고 그만큼 넓힌다.
  let seed = 7;
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let r = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
  const between = (a: number, b: number) => a + random() * (b - a);
  const limit = Math.ceil(900_000 * detail);
  const blades = new ArrayBuffer(limit * 20);
  const [place, shape] = [new Float32Array(blades), new Uint8Array(blades)];
  // 앞뒤로 띠, 좌우로 구역을 나눠 따로 그린다. 화면이나 문틈을 벗어난 묶음은 건너뛴다.
  const edges = [0.32, 0.9, 1.6, 2.4, 3.2, 4.2, 6, 15.4];
  const zones = [0, 0.1, 0.2, 0.35, 0.6, 1];
  const spread = (y: number) => 0.84 * (y + 1.6) + 0.6;
  const tags = new Uint8Array(limit);
  const sizes = new Uint32Array((edges.length - 1) * (zones.length - 1));
  let count = 0;
  // 가까운 풀이 뒤의 풀을 가리도록 앞에서부터 채운다.
  for (let y = edges[0]; y < 15.39; y += 0.1) {
    const reach = spread(y);
    const tufts = (380 - 21.4 * (y - 0.32)) * 0.1 * reach * 2;
    const share = Math.min(0.6, (2.7 / y) ** 1.25) * detail;
    const band = edges.findLastIndex((edge) => y + 0.001 >= edge);
    for (let i = 0; i < tufts; i++) {
      const [cx, cy] = [between(-reach, reach), y + random() * 0.1];
      const [scale, z] = [between(0.55, 1.35), height(cx, cy)];
      const [tone, tiltX, tiltY, kind] = [random(), random(), random(), random()];
      const strands = 34 * share + random();
      const zone = zones.findLastIndex((edge) => Math.abs(cx) >= edge * reach);
      const tag = band * (zones.length - 1) + Math.min(zone, zones.length - 2);
      for (let k = 1; k < strands && count < limit; k++) {
        const [a, r] = [random() * 6.283, 0.075 * Math.sqrt(random()) * scale];
        place.set([cx + r * Math.cos(a), cy + r * Math.sin(a), z], count * 5);
        const wide = between(0.0035, 0.0065) * scale * Math.min(5, 1 / share);
        shape.set(
          [
            (between(0.13, 0.36) * scale * 255) / 0.5,
            (wide * 255) / 0.04,
            (between(0.05, 0.5) * 255) / 0.6,
            random() * 255,
            tone * 255,
            tiltX * 255,
            tiltY * 255,
            kind * 255,
          ],
          count * 20 + 12,
        );
        tags[count++] = tag;
        sizes[tag]++;
      }
    }
  }
  const starts = sizes.map((_, i) => sizes.subarray(0, i).reduce((sum, size) => sum + size, 0));
  const [loose, sorted] = [new Uint32Array(blades), new Uint32Array(count * 5)];
  const next = starts.slice();
  for (let i = 0; i < count; i++) {
    const to = next[tags[i]]++ * 5;
    for (let k = 0; k < 5; k++) sorted[to + k] = loose[i * 5 + k];
  }
  const bladeBuffer = store(sorted);
  const strip = (segments: number, from: number) =>
    array(() => {
      const points = Array.from({ length: segments + 1 }, (_, i) => [
        i / segments,
        -1,
        i / segments,
        1,
      ]);
      bind(store(new Float32Array(points.flat())), [[0, 2, gl.FLOAT, false, 0, 0, 0]]);
      bind(bladeBuffer, [
        [1, 3, gl.FLOAT, false, 20, from * 20, 1],
        [2, 4, gl.UNSIGNED_BYTE, true, 20, from * 20 + 12, 1],
        [3, 4, gl.UNSIGNED_BYTE, true, 20, from * 20 + 16, 1],
      ]);
    });
  const grass = Array.from(sizes, (size, i) => {
    const [band, zone] = [Math.floor(i / (zones.length - 1)), i % (zones.length - 1)];
    const [near, end, inner] = [edges[band], edges[band + 1], zones[zone]];
    const segments = end > 4.2 ? 2 : 4;
    return {
      near,
      end,
      inner,
      count: size,
      vao: strip(segments, starts[i]),
      points: segments * 2 + 2,
    };
  });

  // 꽃: 법선은 면에서 구해 부드럽게 잇는다.
  const [vert, face, part] = [u16(head.flowerVert), u16(head.flowerFace), u8(head.flowerPart)];
  const normal = new Int8Array(part.length * 4);
  const range = head.flowerVert;
  for (const mesh of head.flowerMesh) {
    const sum = new Float32Array(mesh.nv * 3);
    const at = (i: number) =>
      [0, 1, 2].map(
        (k) => range.lo[k] + (vert[(mesh.v + i) * 3 + k] / 65535) * (range.hi[k] - range.lo[k]),
      );
    for (let i = mesh.f; i < mesh.f + mesh.nf; i += 3) {
      const [a, b, c] = [at(face[i]), at(face[i + 1]), at(face[i + 2])];
      const [p, q] = [b.map((v, k) => v - a[k]), c.map((v, k) => v - a[k])];
      const cross = [
        p[1] * q[2] - p[2] * q[1],
        p[2] * q[0] - p[0] * q[2],
        p[0] * q[1] - p[1] * q[0],
      ];
      for (const j of [face[i], face[i + 1], face[i + 2]])
        cross.forEach((v, k) => (sum[j * 3 + k] += v));
    }
    for (let i = 0; i < mesh.nv; i++) {
      const size = Math.hypot(...sum.subarray(i * 3, i * 3 + 3)) || 1;
      for (let k = 0; k < 3; k++)
        normal[(mesh.v + i) * 4 + k] = Math.round((sum[i * 3 + k] / size) * 127);
      normal[(mesh.v + i) * 4 + 3] = part[mesh.v + i];
    }
  }
  const [vertBuffer, normalBuffer] = [store(vert), store(normal)];
  const [spotBuffer, turnBuffer] = [store(u16(head.flowerPos)), store(u8(head.flowerTurn))];
  const faceBuffer = store(face, gl.ELEMENT_ARRAY_BUFFER);
  let first = 0;
  const flowers = head.flowerMesh.map((mesh, i) => {
    const vao = array(() => {
      bind(vertBuffer, [[0, 3, gl.UNSIGNED_SHORT, true, 6, mesh.v * 6, 0]]);
      bind(normalBuffer, [[1, 4, gl.BYTE, true, 4, mesh.v * 4, 0]]);
      bind(spotBuffer, [[2, 3, gl.UNSIGNED_SHORT, true, 6, first * 6, 1]]);
      bind(turnBuffer, [[3, 4, gl.UNSIGNED_BYTE, true, 4, first * 4, 1]]);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, faceBuffer);
    });
    first += head.flowerCount[i];
    return { vao, faces: mesh.nf, from: mesh.f * 2, count: head.flowerCount[i] };
  });
  const flySource = u16(head.flies);
  const flyCount = flySource.length / 4;
  const flies = array(() =>
    bind(
      store(
        Float32Array.from(flySource, (v, i) => {
          const { lo, hi } = head.flies;
          return lo[i % 4] + (v / 65535) * (hi[i % 4] - lo[i % 4]);
        }),
      ),
      [[0, 4, gl.FLOAT, false, 0, 0, 0]],
    ),
  );

  // ---------- 그릴 곳 ----------
  const samples = Math.min(
    4,
    (gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) as Int32Array)[0] ?? 0,
  );
  let targets: Record<string, Target> = {};
  let sharp: { frame: WebGLFramebuffer; buffers: WebGLRenderbuffer[] } | undefined;
  function target(width: number, height: number, format: number = gl.RGBA16F): Target {
    const [frame, texture] = [gl.createFramebuffer(), gl.createTexture()];
    [width, height] = [Math.max(1, Math.round(width)), Math.max(1, Math.round(height))];
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, format, width, height);
    wrap(gl.TEXTURE_2D, gl.LINEAR);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    return { frame, texture, width, height };
  }
  function resize(width: number, height: number) {
    if (canvas.width === width && canvas.height === height && sharp) return;
    for (const t of Object.values(targets)) {
      gl.deleteFramebuffer(t.frame);
      gl.deleteTexture(t.texture);
    }
    if (sharp) {
      gl.deleteFramebuffer(sharp.frame);
      for (const buffer of sharp.buffers) gl.deleteRenderbuffer(buffer);
    }
    [canvas.width, canvas.height] = [width, height];
    const light = gl.R11F_G11F_B10F;
    targets = {
      scene: target(width, height),
      focus: target(width, height),
      mirror: target(width / 2, height / 2, light),
    };
    for (const [name, size] of [
      ['A', 4],
      ['B', 8],
      ['C', 16],
    ] as const) {
      targets[`glow${name}`] = target(width / size, height / size, light);
      targets[`half${name}`] = target(width / size, height / size, light);
    }
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    const buffers = [
      [gl.RGBA16F, gl.COLOR_ATTACHMENT0],
      [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT],
    ].map(([format, attachment]) => {
      const buffer = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, width, height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, attachment, gl.RENDERBUFFER, buffer);
      return buffer;
    });
    sharp = { frame, buffers };
    // 여기에서 멈추지 않으면 오류 없이 까만 화면만 그려진다.
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw new Error('장면을 그릴 버퍼를 만들 수 없습니다.');
  }

  // ---------- 한 장면 ----------
  // invalidateFramebuffer는 Metal에서 부를 때마다 1ms쯤 더 걸려 쓰지 않는다.
  const onto = (frame: WebGLFramebuffer | null, width: number, height: number) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.viewport(0, 0, width, height);
  };
  const cover = () => {
    gl.bindVertexArray(empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  /** t는 도입 장면의 진행도(0~1), time은 흐른 시간(초). time이 0이면 원본과 같은 자세로 멈춘다. */
  function draw(t: number, time: number) {
    const { width, height } = canvas;
    const view = pose(t, width / height);
    const scale = width / view.half[0] / 2; // 탄젠트 1에 해당하는 픽셀 수
    const turn = ((6.5 + 98.7 * view.door ** 1.15) * Math.PI) / 180;
    const uLeaf = [Math.cos(turn), Math.sin(turn)];
    const indoors = view.eye[1] < 0.4; // 문짝이 화면에서 벗어나기 전까지
    const [cos, sin] = view.turn;
    // 바깥은 문틈으로 보이는 만큼만 그린다. 가장자리는 초점이 흐려지는 폭만큼 넉넉히 잡는다.
    const away = -view.eye[1];
    const framed = away > 0.25;
    const row = (slope: number) =>
      ((slope * cos - sin) / (cos + slope * sin) / view.half[1] / 2 + 0.5) * height;
    const margin = Math.ceil(scale * 0.016) + 6;
    const side = framed ? (0.488 / (away * cos - 1.4 * Math.abs(sin))) * scale + margin : width;
    const [left, right] = [Math.max(0, width / 2 - side), Math.min(width, width / 2 + side)];
    const bottom = framed ? Math.max(0, row(-view.eye[2] / away) - margin) : 0;
    const top = framed ? Math.min(height, row((2.268 - view.eye[2]) / away) + margin) : height;
    const clip = (low: number, high: number, ratio = 1) => {
      const [x, y] = [Math.floor(left * ratio), Math.floor(low * ratio)];
      const [w, h] = [Math.ceil(right * ratio) - x, Math.ceil(high * ratio) - y];
      gl.scissor(x, y, Math.max(0, w), Math.max(0, h));
    };
    const common = (flip: number, ratio: number) => ({
      uLeaf,
      uEye: view.eye,
      uTurn: view.turn,
      uHalf: view.half,
      uFlip: flip,
      uTime: time,
      uScale: scale * ratio,
    });
    const back = (flip: number, ratio: number) => {
      const values = common(flip, ratio);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      use.sky({ ...values, tMilky, uMilky: head.milky });
      cover();
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
      const [p, k] = [head.starPos, head.starTone];
      use.stars({ ...values, uPosRange: [...p.lo, ...p.hi], uToneRange: [...k.lo, ...k.hi] });
      gl.bindVertexArray(stars);
      gl.drawArrays(gl.POINTS, 0, starCount);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      for (const [tPlate, uFar] of [
        [tFar, 520],
        [tNear, 250],
      ] as const) {
        use.hills({ ...values, tPlate, uFar });
        cover();
      }
      gl.disable(gl.BLEND);
    };
    const lights = (flip: number, ratio: number) => {
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      gl.depthMask(false);
      use.windows({ ...common(flip, ratio), uTrain: view.train });
      gl.bindVertexArray(windows);
      gl.drawArrays(gl.TRIANGLES, 0, panes.length / 10);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    };
    const { scene, focus, mirror } = targets;
    gl.enable(gl.SCISSOR_TEST);
    onto(mirror.frame, mirror.width, mirror.height);
    // 호수에 비치는 높이만 그린다.
    clip(Math.max(bottom, row(-0.3)), Math.min(top, row(0.09)), 0.5);
    back(1, 0.5);
    use.solid({ ...common(1, 0.5), uTrain: view.train });
    gl.bindVertexArray(solids);
    gl.drawArrays(gl.TRIANGLES, 0, trainCount);
    lights(1, 0.5);

    onto(sharp!.frame, width, height);
    gl.depthMask(true);
    clip(bottom, top);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    clip(Math.max(bottom, row(-0.017)), top); // 수평선 아래는 호수와 풀이 덮는다.
    back(0, 1);
    clip(bottom, top);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    const values = common(0, 1);
    use.flower({
      ...values,
      uVertLow: range.lo,
      uVertHigh: range.hi,
      uPosLow: head.flowerPos.lo,
      uPosHigh: head.flowerPos.hi,
      uTurnLow: head.flowerTurn.lo,
      uTurnHigh: head.flowerTurn.hi,
    });
    for (const flower of flowers) {
      gl.bindVertexArray(flower.vao);
      gl.drawElementsInstanced(
        gl.TRIANGLES,
        flower.faces,
        gl.UNSIGNED_SHORT,
        flower.from,
        flower.count,
      );
    }
    use.grass({ ...values, uMark: indoors ? MARK : 0 });
    const slope = (sin - view.half[1] * cos) / (cos + view.half[1] * sin); // 화면 아래 끝의 기울기
    const open = Math.min(view.half[0], framed ? 0.488 / away : Infinity) + 0.015;
    for (const part of grass) {
      if (view.eye[2] + (part.end + away) * slope > 0.5 || part.end < view.eye[1]) continue;
      if ([part.near, part.end].every((y) => part.inner * spread(y) > open * (y + away) + 0.45))
        continue;
      gl.bindVertexArray(part.vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, part.points, part.count);
    }
    use.solid({ ...values, uTrain: view.train });
    gl.bindVertexArray(solids);
    gl.drawArrays(gl.TRIANGLES, 0, solidCount);
    lights(0, 1);
    use.lake({ ...values, tMirror: mirror.texture, uSize: [width, height] });
    gl.bindVertexArray(empty);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, sharp!.frame);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, scene.frame);
    gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);

    onto(focus.frame, width, height);
    const lens = { uFocus: view.focus, uAperture: view.aperture, uSize: [width, height] };
    // 문 가운데까지의 거리
    const uDoor = 1 / Math.max(0.05, 0.115 + 0.483 * uLeaf[1] - view.eye[1]);
    use.focus({ ...values, ...lens, uDoor, uMark: MARK, tScene: scene.texture });
    cover();
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    use.flies({ ...values, ...lens, tScene: scene.texture });
    gl.bindVertexArray(flies);
    gl.drawArrays(gl.POINTS, 0, flyCount);
    gl.disable(gl.BLEND);
    gl.disable(gl.SCISSOR_TEST);

    if (indoors) {
      onto(scene.frame, width, height);
      use.room({
        ...values,
        ...lens,
        tScene: focus.texture,
        tLight,
        tDetail,
        uMark: MARK,
        uAngle: (15 * view.door ** (1.15 / 1.5) + 0.5) / ANGLES,
        uLever: smooth(1.6, 1.78, turn),
        uGloss: 2 - 1.2 * smooth(0.55, 1, turn),
      });
      cover();
    }

    const grade = {
      ...values,
      tScene: indoors ? scene.texture : focus.texture,
      tLut,
      uExposure: view.exposure,
      uMist: indoors ? 0 : 0.042 * Math.max(0, 1.06 - view.eye[1]),
    };
    const wide = (width * view.full) / view.half[0]; // 자르기 전 원본의 너비
    let source: Target | undefined;
    for (const [name, size, sigma] of [
      ['A', 4, 0.0035],
      ['B', 8, 0.011],
      ['C', 16, 0.035],
    ] as const) {
      const [glow, half] = [targets[`glow${name}`], targets[`half${name}`]];
      onto(glow.frame, glow.width, glow.height);
      if (source) use.shrink({ tScene: source.texture });
      else use.bright({ ...grade, uSize: [width, height] });
      cover();
      const uSigma = (sigma * wide) / size;
      onto(half.frame, half.width, half.height);
      use.spread({ tScene: glow.texture, uStep: [1 / glow.width, 0], uSigma });
      cover();
      onto(glow.frame, glow.width, glow.height);
      use.spread({ tScene: half.texture, uStep: [0, 1 / glow.height], uSigma });
      cover();
      source = glow;
    }
    onto(null, width, height);
    use.finish({
      ...grade,
      tGlowA: targets.glowA.texture,
      tGlowB: targets.glowB.texture,
      tGlowC: targets.glowC.texture,
      uCrop: [view.half[0] / view.full, (view.half[1] / view.full) * 1.6],
    });
    cover();
  }
  /** 셰이더가 그릴 때에야 컴파일에 실패하는 기기에서는 오류 없이 까만 화면만 나오므로 직접 묻는다. */
  function verify() {
    const code = gl.getError();
    if (code !== gl.NO_ERROR) throw new Error(`장면을 그리지 못했습니다(${code}).`);
  }
  return { draw, resize, verify };
}
