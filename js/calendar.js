import { add, daily } from '../src/features/schedule/time.ts';
export {
  add,
  weekday,
  sameWeek,
  even,
  template,
  lessons,
  bells,
  minute,
  daily,
  state,
  validBells,
  preventNewOverlaps,
} from '../src/features/schedule/time.ts';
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
export function local(now = new Date()) {
  const p = Object.fromEntries(stamp.formatToParts(now).map((i) => [i.type, i.value]));
  return {
    date: p.year + '-' + p.month + '-' + p.day,
    time: p.hour + ':' + p.minute,
    sec: +p.hour * 3600 + +p.minute * 60 + +p.second,
  };
}
export const label = (d, options) =>
  new Intl.DateTimeFormat('ru-RU', { timeZone: 'UTC', ...options }).format(new Date(d + 'T12:00:00Z'));
export const validDate = (d) =>
  typeof d === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  Number.isFinite(Date.parse(d + 'T12:00:00Z')) &&
  add(d, 0) === d;
export function tomorrow(s, date) {
  let d = add(date, 1);
  for (let i = 0; i < 370; i++) {
    const x = daily(s, d);
    if (x.entries.length) return { date: d, entry: x.entries[0] };
    d = add(d, 1);
  }
  return null;
}
