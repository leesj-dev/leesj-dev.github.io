// 손잡이를 끌거나 손잡이에서 화살표 키를 눌러 목록의 순서를 바꾼다. 다른 줄은 끄는 동안 자리를 비켜 준다.
export function sortable(
  list: HTMLElement,
  handle: string,
  move: (from: number, to: number) => void,
) {
  const rowOf = (target: EventTarget | null) =>
    (target as Element).closest(handle)?.closest<HTMLElement>('li');

  list.addEventListener('pointerdown', (e) => {
    const row = rowOf(e.target);
    if (!row || e.button) return;
    // 글자가 선택되지 않게 막으면 초점도 옮겨 가지 않으므로 직접 옮긴다.
    e.preventDefault();
    const grip = (e.target as Element).closest<HTMLElement>(handle)!;
    grip.focus({ preventScroll: true });
    grip.setPointerCapture(e.pointerId);
    const rows = [...list.children] as HTMLElement[];
    const from = rows.indexOf(row);
    const top = list.getBoundingClientRect().top;
    const boxes = rows.map((item) => {
      const box = item.getBoundingClientRect();
      return { top: box.top - top, height: box.height };
    });
    const grabbed = e.clientY - top;
    let [y, to, frame] = [e.clientY, from, 0];
    row.dataset.dragging = '';
    list.dataset.sorting = '';

    const place = () => {
      const limit = [-boxes[from].top, boxes.at(-1)!.top - boxes[from].top];
      const wanted = y - list.getBoundingClientRect().top - grabbed;
      const offset = Math.min(limit[1], Math.max(limit[0], wanted));
      row.style.transform = `translateY(${offset}px)`;
      const center = boxes[from].top + offset + boxes[from].height / 2;
      to = boxes.filter(({ top, height }, i) => i !== from && top + height / 2 < center).length;
      rows.forEach((item, i) => {
        if (i === from) return;
        const shift = i > from && i <= to ? -1 : i < from && i >= to ? 1 : 0;
        item.style.transform = shift ? `translateY(${shift * boxes[from].height}px)` : '';
      });
    };
    // 화면 끝에 가까이 가면 목록을 넘긴다.
    const scroll = () => {
      const edge = 72;
      const over = y < edge ? y - edge : y > innerHeight - edge ? y - innerHeight + edge : 0;
      if (over) {
        scrollBy({ top: over / 5, behavior: 'instant' });
        place();
      }
      frame = requestAnimationFrame(scroll);
    };
    scroll();

    const events = new AbortController();
    const { signal } = events;
    const finish = (done: boolean) => {
      events.abort();
      cancelAnimationFrame(frame);
      delete list.dataset.sorting;
      delete row.dataset.dragging;
      for (const item of rows) item.style.transform = '';
      if (done && to !== from) move(from, to);
    };
    grip.addEventListener(
      'pointermove',
      (event) => {
        y = event.clientY;
        place();
      },
      { signal },
    );
    grip.addEventListener('pointerup', () => finish(true), { signal });
    grip.addEventListener('pointercancel', () => finish(false), { signal });
    addEventListener('keydown', (event) => event.key === 'Escape' && finish(false), { signal });
  });
  list.addEventListener('keydown', (e) => {
    const row = rowOf(e.target);
    const step = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!row || !step) return;
    e.preventDefault();
    const from = [...list.children].indexOf(row);
    if (list.children[from + step]) move(from, from + step);
  });
}
