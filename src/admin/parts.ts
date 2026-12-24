// PASAT 글을 `## 문제`, `## 해설` 같은 정해진 제목으로 나눈다. 고치지 않은 부분은 원문 그대로 다시 잇는다.
export const titles = ['문제', '해설', '정답', 'Comment', 'History'] as const;
export type Title = (typeof titles)[number];
interface Part {
  title: Title;
  /** 제목 줄 */
  head: string;
  text: string;
  /** 다음 제목 앞의 빈 줄과 구분선 */
  tail: string;
  /** 원문에 없던 부분. 적은 것이 없으면 저장하지 않는다. */
  added?: boolean;
}
export interface Parts {
  lead: string;
  list: Part[];
}

/** 필요한 제목이 없거나 겹치면 undefined를 돌려준다. */
export function split(body: string): Parts | undefined {
  // 코드 블록 안의 `##`은 제목이 아니다.
  const masked = body.replace(/^(```|~~~).*\n[^]*?^\1/gm, (code) => code.replace(/#/g, ' '));
  const found = [...masked.matchAll(/^## +(문제|해설|정답|Comment|History) *(?:\n|$)/gm)];
  const names = found.map(([, title]) => title);
  const needed = titles.filter((title) => title !== 'Comment');
  if (new Set(names).size !== names.length || needed.some((title) => !names.includes(title)))
    return;
  const list = found.map(({ 0: head, 1: title, index }, i): Part => {
    const rest = body.slice(index + head.length, found[i + 1]?.index);
    let end = rest.trimEnd().length;
    for (;;) {
      const rule = /(?:^|\n)[ \t]*\n(?:---|- - -)$/.exec(rest.slice(0, end));
      if (!rule) break;
      end = rest.slice(0, rule.index).trimEnd().length;
    }
    return { title: title as Title, head, text: rest.slice(0, end), tail: rest.slice(end) };
  });
  if (!names.includes('Comment'))
    list.splice(names.indexOf('History'), 0, {
      title: 'Comment',
      head: '## Comment\n',
      text: '',
      tail: '\n\n',
      added: true,
    });
  return { lead: body.slice(0, found[0].index), list };
}

export function join({ lead, list }: Parts) {
  const kept = list.filter(({ text, added }) => text || !added);
  // 비어 있던 부분을 채우면 구분선 앞에 빈 줄을 넣는다. 글에 바로 이어진 `---`는 글을 제목으로 바꾼다.
  const gap = ({ text, tail }: Part) => (text && /^\n[-]/.test(tail) ? '\n' : '');
  const body = lead + kept.map((part) => part.head + part.text + gap(part) + part.tail).join('');
  if (split(body)?.list.filter(({ added }) => !added).length !== kept.length)
    throw new Error('본문에는 문제, 해설, 정답, Comment, History를 제목 2로 쓸 수 없습니다.');
  return body;
}

export interface Entry {
  mark: string;
  label: string;
  date: string;
}
/** `* 최초 출제일: 2022.04.14.` 꼴의 줄만 있으면 나누어 돌려준다. */
export function entries(text: string): Entry[] | undefined {
  const lines = text.split('\n').filter((line) => line.trim());
  const list = lines.map((line) => /^([*-] +)([^:]+?): *(.*?) *$/.exec(line));
  if (list.every((match) => match))
    return list.map((match) => ({ mark: match![1], label: match![2], date: match![3] }));
}
export const record = (list: Entry[]) =>
  list.map(({ mark, label, date }) => `${mark}${label}: ${date}`.trimEnd()).join('\n');
