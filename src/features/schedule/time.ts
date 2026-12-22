export type Lesson = { name: string; room: string };
export type Morning = readonly [string, string, string] | null;
export type Entry = Lesson & { slot: number; start: string; end: string };
export type WeeklySchedule = { week: (Lesson | null)[][]; bells: string[][]; morning: Morning[] };
export type Schedule = WeeklySchedule & {
  alternate?: boolean;
  second?: WeeklySchedule;
  specialBells: Record<string, string[]>;
  morningDates?: Record<string, Morning>;
  overrides: Record<string, (Lesson | null)[]>;
  off: number[];
  dayMode?: Record<string, 'off' | 'school'>;
  holidays: { from: string; to: string; name: string }[];
};
export const add = (day: string, n: number) =>
  new Date(Date.parse(day + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
export const weekday = (d: string) => new Date(d + 'T12:00:00Z').getUTCDay();
export const sameWeek = (date: string, day: number) => add(date, ((day + 6) % 7) - ((weekday(date) + 6) % 7));
export function even(d: string) {
  const thursday = sameWeek(d, 4);
  return (
    Math.ceil(((Date.parse(thursday) - Date.parse(thursday.slice(0, 4) + '-01-01')) / 86400000 + 1) / 7) %
      2 ===
    0
  );
}
export function template(s: Schedule, d: string): WeeklySchedule {
  if (s.alternate && even(d)) {
    if (!s.second) throw Error('Для чётной недели нет шаблона.');
    return s.second;
  }
  return s;
}
export const lessons = (s: Schedule, d: string) => s.overrides[d] ?? template(s, d).week[weekday(d)]!;
export const bells = (s: Schedule, d: string) => s.specialBells[d] ?? template(s, d).bells[weekday(d)]!;
export const minute = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
export function validBells(rows: unknown): rows is string[] {
  let end = -1;
  return (
    Array.isArray(rows) &&
    rows.every((row: unknown) => {
      if (typeof row !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/.test(row))
        return false;
      const a = minute(row.slice(0, 5)),
        b = minute(row.slice(6));
      const ok = a >= end && b > a;
      end = b;
      return ok;
    })
  );
}
function morningAt(s: Schedule, d: string): Morning {
  const w = weekday(d);
  if (Object.hasOwn(s.morningDates ?? {}, d)) return s.morningDates?.[d] ?? null;
  if (s.morning) return template(s, d).morning[w] ?? null;
  return w === 1
    ? ['Разговоры о важном · подъём флага', '08:00', '08:25']
    : w === 4
      ? ['Россия — мои горизонты', '08:00', '08:20']
      : null;
}
const conflict = (m: Morning | undefined, b: string[] | undefined) =>
  !!(m && b?.[0] && m[2] > b[0].slice(0, 5));
export function preventNewOverlaps(before: Schedule, next: Schedule) {
  // Previously imported inconsistent records stay readable until corrected.
  const all = (s: Schedule) => {
    const conflicts = new Set<string>();
    for (const [idx, week] of [s, s.second].entries()) {
      week?.morning?.forEach((m, day) => {
        if (conflict(m, week.bells[day]))
          conflicts.add('неделя ' + (idx + 1) + ', ' + ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'][day]);
      });
    }
    for (const d of new Set([...Object.keys(s.specialBells), ...Object.keys(s.morningDates ?? {})])) {
      if (conflict(morningAt(s, d), bells(s, d))) conflicts.add(d);
    }
    return conflicts;
  };
  const previous = all(before);
  for (const key of all(next))
    if (!previous.has(key))
      throw Error('Нулевое занятие пересекается с первым уроком (' + key + '). Измените один из интервалов.');
}
export function daily(s: Schedule, d: string) {
  const w = weekday(d),
    b = bells(s, d),
    entries: Entry[] = [],
    holiday = s.holidays.find((h) => h.from <= d && d <= h.to);
  const mode = s.dayMode?.[d];
  if (mode === 'off') return { kind: 'off', entries };
  if (mode !== 'school' && (holiday || s.off.includes(w)))
    return { kind: holiday ? 'holiday' : 'off', entries, holiday };
  const morning = morningAt(s, d);
  if (morning && !conflict(morning, b))
    entries.push({ name: morning[0], room: '', slot: 0, start: morning[1], end: morning[2] });
  lessons(s, d).forEach((item, i) => {
    const range = b[i];
    if (item && range) entries.push({ ...item, slot: i + 1, start: range.slice(0, 5), end: range.slice(6) });
  });
  return { kind: entries.length ? 'school' : 'off', entries };
}
export function state(s: Schedule, clock: { date: string; sec: number }) {
  const { date, sec } = clock,
    day = daily(s, date),
    e = day.entries;
  const active = e.find((v) => minute(v.start) * 60 <= sec && sec < minute(v.end) * 60);
  const next = e.find((v) => minute(v.start) * 60 > sec);
  const kind = !e.length ? day.kind : active ? 'active' : !next ? 'done' : next === e[0] ? 'before' : 'break';
  const until = active ? minute(active.end) * 60 : next ? minute(next.start) * 60 : null;
  const previous = e.filter((v) => minute(v.end) * 60 <= sec).at(-1);
  return {
    ...day,
    kind,
    active,
    next,
    until,
    previous,
    completed: e.filter((v) => v.slot && minute(v.end) * 60 <= sec).length,
    total: e.filter((v) => v.slot).length,
    first: e[0],
    last: e.at(-1),
  };
}
