export let ZONE = 'Asia/Vladivostok';
export const days = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
export const short = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
export const DEFAULT_BELLS = [
  [],
  ['08:30-09:10', '09:25-10:05', '10:20-11:00', '11:10-11:50', '11:55-12:35', '12:40-13:20', '13:25-13:55'],
  ['08:00-08:35', '08:45-09:20', '09:35-10:10', '10:25-11:00', '11:10-11:45', '11:50-12:25', '12:30-13:05'],
  ['08:00-08:40', '08:50-09:30', '09:45-10:25', '10:40-11:20', '11:30-12:10', '12:20-13:00', '13:05-13:45'],
  ['08:25-09:00', '09:05-09:45', '10:00-10:40', '10:55-11:35', '11:45-12:25', '12:30-13:10', '13:15-13:55'],
  [],
  [],
];
DEFAULT_BELLS[5] = [...DEFAULT_BELLS[3]];
const week = [
  [],
  [
    'Алгебра|14',
    'Вероятность и статистика|14',
    'Русский язык|13',
    'Обществознание',
    'Обществознание|3',
    'Литература|13',
    'Физкультура',
  ],
  [
    'Геометрия',
    'Литература|13',
    'Английский язык',
    'Информатика',
    'История',
    'Химия|15',
    'Индивидуальный проект',
  ],
  [
    'Алгебра|14',
    'Алгебра|14',
    'Обществознание|4',
    'Английский язык',
    'Русский язык|13',
    'География|11',
    'Физкультура',
  ],
  ['Геометрия|14', 'Физика|6', 'Обществознание|3', 'Биология|1', 'Обществознание|3', 'Английский язык'],
  ['Алгебра|14', 'Геометрия|14', 'ОБЗР|19', 'История|3', 'Литература|13', 'Физика|6', 'Психология'],
  [],
];
export const initial = () => ({
  version: 1,
  week: week.map((d) =>
    d.map((v) => {
      const [name, room = ''] = v.split('|');
      return { name, room };
    }),
  ),
  bells: structuredClone(DEFAULT_BELLS),
  overrides: {},
  specialBells: {},
  dayMode: {},
  off: [0, 6],
  holidays: [],
  theme: 'dark',
  accent: '#9bdcff',
  surface: '#171b21',
  background: '#000000',
  ink: '#f4f6fa',
  compact: false,
  round: 24,
  alerts: false,
});
let stamp;
export function setZone(zone) {
  if (stamp && ZONE === zone) return;
  ZONE = zone;
  stamp = new Intl.DateTimeFormat('sv-SE', {
    timeZone: ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
}
setZone(ZONE);
export function epoch(d, time = '00:00') {
  const wall = Date.parse(d + 'T' + time + ':00Z');
  let guess = wall;
  for (let i = 0; i < 4; i++) {
    const p = local(new Date(guess)),
      diff = wall - Date.parse(p.date + 'T' + p.time + ':00Z');
    if (!diff) return guess;
    guess += diff;
  }
  return guess;
}
export function even(d) {
  const thursday = add(d, 3 - ((weekday(d) + 6) % 7));
  return (
    Math.ceil(((Date.parse(thursday) - Date.parse(thursday.slice(0, 4) + '-01-01')) / 86400000 + 1) / 7) %
      2 ===
    0
  );
}
export const template = (s, d) => (s.alternate && even(d) ? s.second : s);
export function local(now = new Date()) {
  const p = Object.fromEntries(stamp.formatToParts(now).map((i) => [i.type, i.value]));
  return {
    date: p.year + '-' + p.month + '-' + p.day,
    time: p.hour + ':' + p.minute,
    sec: +p.hour * 3600 + +p.minute * 60 + +p.second,
  };
}
export const add = (day, n) =>
  new Date(Date.parse(day + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
export const weekday = (d) => new Date(d + 'T12:00:00Z').getUTCDay();
export const label = (d, options) =>
  new Intl.DateTimeFormat('ru-RU', { timeZone: 'UTC', ...options }).format(new Date(d + 'T12:00:00Z'));
export const minute = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
export const validDate = (d) =>
  typeof d === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  Number.isFinite(Date.parse(d + 'T12:00:00Z')) &&
  add(d, 0) === d;
export function validBells(rows) {
  let end = -1;
  return (
    Array.isArray(rows) &&
    rows.every((row) => {
      if (typeof row !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/.test(row))
        return false;
      const [a, b] = row.split('-').map(minute);
      const ok = a >= end && b > a;
      end = b;
      return ok;
    })
  );
}
export const lessons = (s, d) => s.overrides[d] ?? template(s, d).week[weekday(d)];
export const bells = (s, d) => s.specialBells[d] ?? template(s, d).bells[weekday(d)];
export function daily(s, d) {
  const w = weekday(d),
    b = bells(s, d),
    entries = [],
    holiday = s.holidays.find((h) => h.from <= d && d <= h.to);
  const mode = s.dayMode?.[d];
  if (mode === 'off') return { kind: 'off', entries };
  if (mode !== 'school' && (holiday || s.off.includes(w)))
    return { kind: holiday ? 'holiday' : 'off', entries, holiday };
  const morning = Object.hasOwn(s.morningDates ?? {}, d)
    ? s.morningDates[d]
    : s.morning
      ? template(s, d).morning[w]
      : w === 1
        ? ['Разговоры о важном · подъём флага', '08:00', '08:25']
        : w === 4
          ? ['Россия — мои горизонты', '08:00', '08:20']
          : null;
  if (morning && (!b.length || minute(b[0].split('-')[0]) >= minute(morning[2])))
    entries.push({ name: morning[0], room: '', slot: 0, start: morning[1], end: morning[2] });
  lessons(s, d).forEach((item, i) => {
    if (item && b[i]) {
      const [start, end] = b[i].split('-');
      entries.push({ ...item, slot: i + 1, start, end });
    }
  });
  return { kind: entries.length ? 'school' : 'off', entries };
}
export function state(s, clock) {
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
export function tomorrow(s, date) {
  let d = add(date, 1);
  for (let i = 0; i < 370; i++) {
    const x = daily(s, d);
    if (x.entries.length) return { date: d, entry: x.entries[0] };
    d = add(d, 1);
  }
  return null;
}
