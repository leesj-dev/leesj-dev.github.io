// 입력 칸이나 선택 상자에 딸린 목록. shadcn/ui select의 모양을 따른다.
interface Item {
  text: string;
  icon?: Node;
  selected?: boolean;
}
let count = 0;

/** anchor의 아래에 목록을 연다. 초점은 anchor에 두고 고른 항목만 표시한다. */
export function listbox(anchor: HTMLElement, pick: (index: number) => void) {
  const list = Object.assign(document.createElement('span'), {
    id: `listbox-${++count}`,
    popover: 'manual',
    role: 'listbox',
    className:
      'fixed inset-auto m-0 max-h-60 max-w-80 overflow-y-auto rounded-md border bg-popover p-1 text-sm font-normal text-popover-foreground shadow-md',
  });
  anchor.after(list);
  anchor.setAttribute('aria-controls', list.id);
  anchor.ariaExpanded = 'false';
  let active = -1;

  const isOpen = () => list.matches(':popover-open');
  function close() {
    if (isOpen()) list.hidePopover();
    anchor.ariaExpanded = 'false';
    anchor.removeAttribute('aria-activedescendant');
    active = -1;
  }
  function mark(index: number) {
    active = index;
    anchor.removeAttribute('aria-activedescendant');
    for (const [i, option] of [...list.children].entries()) {
      option.toggleAttribute('data-active', i === index);
      if (i !== index) continue;
      anchor.setAttribute('aria-activedescendant', option.id);
      option.scrollIntoView({ block: 'nearest' });
    }
  }
  /** 자리가 모자라면 위에 놓는다. */
  function place() {
    const { left, top, bottom, width } = anchor.getBoundingClientRect();
    list.style.minWidth = `${width}px`;
    const above = innerHeight - bottom < list.offsetHeight + 8 && top > innerHeight - bottom;
    list.style.left = `${Math.max(8, Math.min(left, innerWidth - list.offsetWidth - 8))}px`;
    list.style.top = `${above ? top - list.offsetHeight - 4 : bottom + 4}px`;
  }
  function open(items: Item[]) {
    list.replaceChildren(
      ...items.map(({ text, icon, selected }, i) => {
        const option = Object.assign(document.createElement('span'), {
          id: `${list.id}-${i}`,
          role: 'option',
          ariaSelected: String(Boolean(selected)),
          className:
            "relative flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-sm py-1.5 pr-8 pl-2 data-active:bg-accent data-active:text-accent-foreground aria-selected:after:absolute aria-selected:after:top-1/2 aria-selected:after:right-3 aria-selected:after:h-2.5 aria-selected:after:w-1.5 aria-selected:after:-translate-y-[60%] aria-selected:after:rotate-45 aria-selected:after:border-r-[1.5px] aria-selected:after:border-b-[1.5px] aria-selected:after:border-current aria-selected:after:content-['']",
        });
        if (icon) option.append(icon);
        option.append(
          Object.assign(document.createElement('span'), {
            className: 'truncate',
            textContent: text,
          }),
        );
        option.onpointermove = () => active !== i && mark(i);
        option.onclick = (e) => {
          e.preventDefault();
          choose(i);
        };
        return option;
      }),
    );
    if (!isOpen()) list.showPopover();
    anchor.ariaExpanded = 'true';
    place();
    mark(items.findIndex(({ selected }) => selected));
  }
  function choose(index: number) {
    close();
    pick(index);
  }

  // 목록을 눌러도 anchor의 초점이 풀리지 않게 한다.
  list.addEventListener('mousedown', (e) => e.preventDefault());
  anchor.addEventListener('blur', close);
  addEventListener('resize', close);
  addEventListener('scroll', (e) => e.target !== list && isOpen() && place(), true);
  return {
    isOpen,
    open,
    close,
    mark,
    move(step: number) {
      const size = list.children.length;
      mark(active < 0 && step < 0 ? size - 1 : (active + step + size) % size);
    },
    /** 표시한 항목을 고른다. 표시한 항목이 없으면 거짓을 돌려준다. */
    accept() {
      if (!isOpen() || active < 0) return false;
      choose(active);
      return true;
    },
  };
}

/** anchor를 누르거나 방향키를 치면 목록이 열린다. */
export function dropdown(anchor: HTMLElement, items: () => Item[], pick: (index: number) => void) {
  const list = listbox(anchor, pick);

  // select는 운영체제의 목록이 열리지 않게 막고 직접 연다.
  anchor.addEventListener('mousedown', (e) => {
    if (e.button || anchor.matches(':disabled')) return;
    e.preventDefault();
    anchor.focus();
    if (list.isOpen()) list.close();
    else list.open(items());
  });
  anchor.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.key === 'Tab') return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!list.isOpen()) {
      if (!step && e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      return list.open(items());
    }
    e.preventDefault();
    if (step) list.move(step);
    else if (e.key === 'Enter' || e.key === ' ') list.accept();
    else if (e.key === 'Escape') list.close();
    else {
      const found = items().findIndex(({ text }) =>
        text.toLowerCase().startsWith(e.key.toLowerCase()),
      );
      if (found >= 0) list.mark(found);
    }
  });
}

/** 직접 적거나 목록에서 고른다. words가 참이면 띄어쓰기로 나눈 낱말마다 고른다. */
export function combobox(input: HTMLInputElement, options: () => string[], words = false) {
  const typed = () => (words ? input.value.split(/\s+/) : [input.value.trim()]);
  let values: string[] = [];
  let picking = false;

  const list = listbox(input, (index) => {
    const kept = words ? typed() : [];
    // 낱말을 적다가 고르면 그 낱말을 바꾸고, 다 적은 뒤에 고르면 더한다.
    if (!options().includes(kept.at(-1) ?? '')) kept.pop();
    input.value = [...kept, values[index]].join(' ');
    picking = true;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    picking = false;
  });
  /** filter가 거짓이면 적힌 값과 관계없이 모두 보여 준다. */
  function open(filter: boolean) {
    const query = filter ? typed().at(-1)!.toLowerCase() : '';
    values = options()
      .filter((value) => value.toLowerCase().includes(query))
      .filter((value) => !words || !typed().includes(value));
    if (!values.length || (filter && values.length === 1 && values[0] === input.value))
      return list.close();
    list.open(values.map((text) => ({ text, selected: text === input.value })));
  }

  input.addEventListener('input', () => picking || open(true));
  input.addEventListener('click', () => (list.isOpen() ? list.close() : open(false)));
  input.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) {
      e.preventDefault();
      if (list.isOpen()) list.move(step);
      else open(false);
    } else if (e.key === 'Enter') {
      if (list.accept()) e.preventDefault();
    } else if (e.key === 'Escape' && list.isOpen()) {
      e.preventDefault();
      list.close();
    }
  });
}
