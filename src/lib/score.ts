// 한 줄 악보를 음원의 재생 위치에 맞춰 흘려보낸다. 악보는 scripts/score.mjs로 만든다.
interface Points {
  xs: number[];
  events: [seconds: number, index: number][];
}
interface Data {
  parts: [name: string, y: number][];
  notes: Points;
  bars: Points;
  end: number;
}
type Curve = [seconds: number, x: number][];

function interpolate(curve: Curve, value: number, from: 0 | 1, to: 0 | 1) {
  let last = curve[0];
  for (const point of curve) {
    if (point[from] > value) {
      if (value <= last[from]) return last[to];
      const ratio = (value - last[from]) / (point[from] - last[from]);
      return last[to] + ratio * (point[to] - last[to]);
    }
    last = point;
  }
  return last[to];
}

export function followScore(
  panel: HTMLElement,
  audio: HTMLAudioElement,
  // 악보를 펴거나 접는 순간을 감싼다. 받은 함수를 부르면 화면이 바뀐다.
  transition: (apply: () => void) => void,
) {
  const view = panel.querySelector<HTMLElement>('.view')!;
  const strip = panel.querySelector<HTMLElement>('.strip')!;
  const labels = panel.querySelector<HTMLElement>('.parts')!;
  const measure = panel.querySelector<HTMLElement>('.measure')!;
  const cursor = panel.querySelector<HTMLElement>('.cursor')!;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let url = '';
  let ready = false;
  let open = true;
  let notes: Curve = [];
  let bars: Curve = [];
  // 도돌이표를 펼쳐 이은 거리. 끌어서 이동할 때 시각을 되찾는 데 쓴다.
  let path: Curve = [];
  let positions: Curve = [];
  let events: Points['events'] = [];
  let sounding: SVGElement[][] = [];
  let lit: SVGElement[] = [];
  let left = 0;
  let end = 0;
  let width = 0;
  let height = 1;
  let frame = 0;
  let drag: { id: number; x: number; from: number; time?: number } | undefined;

  const scale = () => view.clientHeight / height;
  let shift = 0;
  let target = 0;
  let lag = 0;
  let drawn = 0;

  function draw(time: number) {
    const k = scale();
    const x = (interpolate(notes, time, 0, 1) - left) * k;
    // 움직임은 마디 단위로 고르게, 재생선은 음표에 정확히 맞춘다.
    const bar = Math.max(
      0,
      bars.findLastIndex(([at], i) => at <= time && i < bars.length - 1),
    );
    const start = (bars[bar][1] - left) * k;
    const anchor = still.matches && !drag ? start : (interpolate(bars, time, 0, 1) - left) * k;
    const goal = Math.max(
      0,
      Math.min(anchor - view.clientWidth * 0.3, width * k - view.clientWidth),
    );
    // 되돌이표나 건너뛰기로 위치가 크게 바뀌면 짧게 미끄러지며 따라잡는다.
    const now = performance.now();
    lag *= Math.exp((drawn - now) / 90);
    if (still.matches || drag) lag = 0;
    else if (Math.abs(goal - target) > 60) lag += target - goal;
    if (Math.abs(lag) < 0.5) lag = 0;
    drawn = now;
    target = goal;
    shift = goal + lag;
    strip.style.transform = `translateX(${-shift}px)`;
    cursor.style.transform = `translateX(${x - shift}px)`;
    const stop = Math.min(...bars.map((b) => b[1]).filter((b) => b > bars[bar][1]), end);
    measure.style.transform = `translateX(${start - shift}px)`;
    measure.style.width = `${(stop - left) * k - start}px`;
    const event = events.findLast(([at]) => at <= time);
    const next = (time > 0 && event && sounding[event[1]]) || [];
    if (next === lit) return;
    for (const note of lit) if (!next.includes(note)) note.classList.remove('on');
    for (const note of next) note.classList.add('on');
    lit = next;
  }
  function tick() {
    cancelAnimationFrame(frame);
    if (panel.hidden) return;
    draw(drag?.time ?? audio.currentTime);
    if (!audio.paused || lag) frame = requestAnimationFrame(tick);
  }
  function show() {
    if (panel.hidden !== (ready && open)) return tick();
    transition(() => {
      panel.hidden = !(ready && open);
      tick();
    });
  }

  async function load(next = '') {
    if (next === url) return;
    url = next;
    drag = undefined;
    if (!next) {
      ready = false;
      return show();
    }
    // 악보가 있는 곡끼리 이어질 때는 새 악보가 준비될 때까지 이전 악보를 둔다.
    const response = await fetch(next).catch(() => undefined);
    if (url !== next) return;
    if (!response?.ok) return load();
    const text = await response.text();
    if (url !== next) return;
    const svg = document.adoptNode(
      new DOMParser().parseFromString(text, 'image/svg+xml').documentElement,
    ) as unknown as SVGSVGElement;
    const data: Data = JSON.parse(svg.dataset.score!);
    const jumps = data.bars.events.flatMap(([at, bar], i, all): Curve => {
      const previous = all[i - 1]?.[1];
      if (previous === undefined || bar === previous + 1) return [];
      return [[at, data.bars.xs[previous + 1] ?? data.end]];
    });
    // 되돌아가기 직전에는 마디 끝까지 간 다음 새 위치로 옮긴다.
    const curve = ({ xs, events }: Points): Curve => {
      const points: Curve = events.flatMap(([at, i], n): Curve => {
        const before = events[n - 1]?.[0] ?? -1;
        return [...jumps.filter((jump) => jump[0] > before && jump[0] <= at), [at, xs[i]]];
      });
      const [at] = points.at(-1)!;
      return [...points, [at + 2, data.end]];
    };
    const commit = () => {
      ({ x: left, width, height } = svg.viewBox.baseVal);
      end = data.end;
      notes = curve(data.notes);
      bars = curve(data.bars);
      let distance = 0;
      path = notes.map(([at, x], i) => {
        if (i && at > notes[i - 1][0]) distance += Math.max(0, x - notes[i - 1][1]);
        return [at, distance];
      });
      events = data.notes.events;
      sounding = data.notes.xs.map(() => []);
      for (const note of svg.querySelectorAll<SVGElement>('[data-at]')) {
        const [from, to] = note.dataset.at!.split(' ').map(Number);
        for (let i = from; i < to; i++) sounding[i].push(note);
      }
      lit = [];
      positions = events.map(([at, i]) => [at, data.notes.xs[i]]);
      strip.replaceChildren(svg);
      if (!panel.hidden && !still.matches) strip.animate({ opacity: [0, 1] }, 250);
      labels.replaceChildren(
        ...data.parts.map(([name, y]) => {
          const label = document.createElement('span');
          label.textContent = name;
          label.style.top = `${y * 100}%`;
          return label;
        }),
      );
      // 보표가 적은 악보는 지나치게 커지지 않도록 CSS에서 높이를 줄인다.
      const root = panel.parentElement!.parentElement!;
      root.style.setProperty('--units', String(height));
      root.toggleAttribute('data-ensemble', data.parts.length >= 4);
      ready = true;
      panel.hidden = !open;
      target = lag = 0;
      tick();
    };
    if (open) transition(() => url === next && commit());
    else commit();
  }

  // 악보를 끌면 그만큼 앞뒤로 이동하고, 누르면 그 음표부터 재생한다.
  view.onpointerdown = (e) => {
    if (e.button || !ready) return;
    drag = { id: e.pointerId, x: e.clientX, from: interpolate(path, audio.currentTime, 0, 1) };
    view.setPointerCapture(e.pointerId);
  };
  view.onpointermove = (e) => {
    if (drag?.id !== e.pointerId) return;
    const moved = e.clientX - drag.x;
    if (drag.time === undefined && Math.abs(moved) < 5) return;
    drag.time = interpolate(path, drag.from - moved / scale(), 1, 0);
    tick();
  };
  view.onpointerup = (e) => {
    if (drag?.id !== e.pointerId) return;
    let time = drag.time;
    if (time === undefined) {
      const x = left + (e.clientX - view.getBoundingClientRect().left + shift) / scale();
      const distance = ([at, noteX]: Curve[number]) =>
        Math.abs(noteX - x) * 1000 + Math.abs(at - audio.currentTime);
      time = positions.reduce((a, b) => (distance(b) < distance(a) ? b : a))[0];
      if (audio.paused) audio.play().catch(() => {});
    }
    drag = undefined;
    audio.currentTime = time;
    tick();
  };
  view.onpointercancel = () => {
    drag = undefined;
    tick();
  };
  for (const event of ['play', 'pause', 'seeked', 'timeupdate'])
    audio.addEventListener(event, tick);
  new ResizeObserver(tick).observe(view);

  return {
    load,
    get open() {
      return open;
    },
    set open(value: boolean) {
      open = value;
      show();
    },
  };
}
