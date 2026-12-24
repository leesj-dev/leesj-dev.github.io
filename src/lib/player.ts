// 턴테이블 플레이어(src/components/Player.astro)의 동작
export interface Song {
  title: string;
  year: string;
  href: string;
}
interface Options {
  count: () => number;
  song: (index: number) => Song;
  /** 곡을 올릴 때 부른다. */
  load?: (index: number) => void;
  sync?: (state: 'playing' | 'paused') => void;
}

// 곡마다 [배경 두 색, 판, 홈, 라벨]이 다른 디스크를 올린다.
const pressings = [
  ['#ff8a4f', '#ee4f35', '#17171c', '#fff', '#ffb0cf'],
  ['#1f38ec', '#6a8cff', '#f4f6ff', '#1f38ec', '#f9d64c'],
  ['#ffb300', '#ffdf4f', '#2f55f0', '#fff', '#fff3d6'],
  ['#04874a', '#57d481', '#17171c', '#fff', '#f9d64c'],
  ['#4a1fd0', '#9a6bff', '#ff9fc6', '#7a1f4f', '#fff'],
  ['#ffc6ef', '#fe96bc', '#e5304a', '#fff', '#ffe3ea'],
  ['#00798a', '#35c3b7', '#ff7a45', '#7a2508', '#fff0dc'],
];
const clock = (s: number) =>
  Number.isFinite(s)
    ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
    : '–:––';

export function createPlayer(player: HTMLElement, options: Options) {
  const { count, song } = options;
  const audio = player.querySelector('audio')!;
  const range = player.querySelector('input')!;
  const now = player.querySelector('.now')!;
  const time = player.querySelector('.time')!;
  const pressed = player.querySelector('.pressed');
  const button = (action: string) =>
    player.querySelector<HTMLButtonElement>(`[data-action=${action}]`)!;
  const [toggle, previous, next] = [button('toggle'), button('previous'), button('next')];
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let current = 0;

  // 실제 LP와 같은 분당 33⅓회전. 멈추거나 시작할 때는 모터처럼 서서히 속도를 바꾼다.
  const spin = player
    .querySelector('.disc')
    ?.animate(
      { transform: ['rotate(0deg)', 'rotate(360deg)'] },
      { duration: 1800, iterations: Infinity },
    );
  spin?.pause();
  let speed = 0;
  let frame = 0;
  function rotate(target: number) {
    if (!spin) return;
    cancelAnimationFrame(frame);
    if (still.matches) target = speed = 0;
    if (target) spin.play();
    const step = () => {
      speed = target > speed ? Math.min(target, speed + 0.03) : Math.max(target, speed - 0.03);
      spin.playbackRate = speed;
      if (speed !== target) frame = requestAnimationFrame(step);
      else if (!speed) spin.pause();
    };
    step();
  }

  const deck = player.querySelector<SVGElement>('.deck');
  const platter = player.querySelector<SVGElement>('.platter');
  let change = 0;
  function press(index: number) {
    if (!deck || !platter) return;
    if (index !== current && !still.matches) {
      // 쓰던 디스크는 밀려 나가고, 다음 디스크가 반대쪽에서 들어온다.
      const way = index > current ? 1 : -1;
      const id = ++change;
      const timing = { duration: 700, easing: 'cubic-bezier(0.6, 0, 0.1, 1)' };
      for (const old of deck.querySelectorAll('.old')) old.remove();
      const old = platter.cloneNode(true) as SVGElement;
      old.classList.add('old');
      const angle = getComputedStyle(platter.querySelector('.disc')!).transform;
      old.querySelector<SVGElement>('.disc')!.style.transform = angle;
      platter.before(old);
      player.dataset.changing = '';
      old.animate({ transform: ['none', `translateX(${-400 * way}px)`] }, timing).onfinish = () =>
        old.remove();
      platter.animate({ transform: [`translateX(${400 * way}px)`, 'none'] }, timing).onfinish =
        () => {
          if (id === change) delete player.dataset.changing;
        };
    }
    const [from, to, vinyl, groove, label] = pressings[index % pressings.length];
    for (const [name, value] of Object.entries({ from, to }))
      deck.style.setProperty(`--${name}`, value);
    for (const [name, value] of Object.entries({ vinyl, groove, label }))
      platter.style.setProperty(`--${name}`, value);
  }

  function progress() {
    const ratio = audio.duration ? audio.currentTime / audio.duration : 0;
    range.value = String(ratio * 1000);
    player.style.setProperty('--progress', String(ratio));
    range.setAttribute('aria-valuetext', clock(audio.currentTime));
    time.textContent = `${clock(audio.currentTime)} / ${clock(audio.duration)}`;
  }
  /** 곡의 이름과 순서만 바뀌었을 때 표시를 맞춘다. */
  function update(index = current) {
    current = index;
    const { title, year } = song(index);
    now.textContent = title;
    if (pressed) pressed.textContent = year;
    next.disabled = index === count() - 1;
  }
  // 불러오기가 끝나기 전에 다른 곡으로 넘어가면 play()가 AbortError를 던진다. 재생 실패는 error 이벤트에서 알린다.
  const start = () => audio.play().catch(() => {});
  function load(index: number) {
    press(index);
    options.load?.(index);
    audio.src = song(index).href;
    update(index);
    progress();
  }
  function play(index: number) {
    if (index < 0 || index >= count()) return;
    load(index);
    start();
  }
  function sync() {
    const state = audio.paused ? 'paused' : 'playing';
    player.dataset.state = state;
    options.sync?.(state);
    rotate(audio.paused ? 0 : 1);
    toggle.setAttribute('aria-label', audio.paused ? '재생' : '일시정지');
  }
  const flip = () => (audio.paused ? start() : audio.pause());

  toggle.onclick = flip;
  previous.onclick = () => {
    if (audio.currentTime > 3 || !current) audio.currentTime = 0;
    else play(current - 1);
  };
  next.onclick = () => play(current + 1);
  range.oninput = () => {
    if (audio.duration) audio.currentTime = (Number(range.value) / 1000) * audio.duration;
  };
  audio.onplay = audio.onpause = sync;
  audio.ontimeupdate = audio.onloadedmetadata = progress;
  audio.onended = () => play(current + 1);
  audio.onerror = () => {
    now.textContent = `${song(current).title} 파일을 재생할 수 없습니다.`;
    sync();
  };
  return { audio, start, flip, load, play, update };
}
