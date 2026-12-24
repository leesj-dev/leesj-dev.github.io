// 달력이 쓰는 날짜 계산. 날짜는 시간대와 관계없이 `2026-01-31` 꼴의 글로 다룬다.
const iso = (date: Date) => date.toISOString().slice(0, 10);

export const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });

/** `2026-01-31 09:00:00`이나 `2026.01.31.`을 읽는다. 없는 날짜면 undefined를 돌려준다. */
export function parse(text: string) {
  const match = /^(\d{4})[-.](\d{2})[-.](\d{2})\.?(?: ((?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d))?$/.exec(
    text.trim(),
  );
  if (!match) return;
  const day = match.slice(1, 4).join('-');
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || iso(date) !== day) return;
  return { day, time: match[4] as string | undefined };
}
/** time이 없으면 날짜만 적는 꼴로 돌려준다. */
export const format = (day: string, time?: string) =>
  time === undefined ? `${day.replaceAll('-', '.')}.` : `${day} ${time}`;

export function addDays(day: string, count: number) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return iso(date);
}
/** 옮긴 달에 없는 날이면 그 달의 마지막 날로 맞춘다. */
export function addMonths(day: string, count: number) {
  const [year, month, date] = day.split('-').map(Number);
  const last = new Date(Date.UTC(year, month + count, 0)).getUTCDate();
  return iso(new Date(Date.UTC(year, month - 1 + count, Math.min(date, last))));
}
export const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();

/** 그 달이 들어 있는 여섯 주. 달을 넘겨도 높이가 바뀌지 않게 늘 여섯 주를 돌려준다. */
export function weeks(day: string) {
  const first = `${day.slice(0, 7)}-01`;
  const start = addDays(first, -weekday(first));
  return Array.from({ length: 6 }, (_, week) =>
    Array.from({ length: 7 }, (_, i) => addDays(start, week * 7 + i)),
  );
}

/** `9`, `0930`, `9:30`, `16:07:50`처럼 적은 시각을 24시간제의 `16:07:50` 꼴로 맞춘다. */
export function clock(text: string) {
  const digits = text.trim().replace(/^(\d)(?=:|$|\d\d$)/, '0$1');
  const match = /^(\d{2})(?::?(\d{2}))?(?::?(\d{2}))?$/.exec(digits);
  if (!match) return;
  const [hour, minute, second] = match.slice(1).map((part) => part ?? '00');
  if (Number(hour) > 23 || Number(minute) > 59 || Number(second) > 59) return;
  return `${hour}:${minute}:${second}`;
}
