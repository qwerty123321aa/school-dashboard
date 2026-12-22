import { validDate } from './calendar.js';
import { validate } from './storage.js';

export const modes = ['ЕГЭ', 'ОГЭ', 'Школьные', 'Вступительные', 'Свои экзамены', 'Отключены'];
export const levels = ['Школа', 'Лицей', 'Гимназия', 'Колледж', 'Вуз', 'Другое'];
export const topics = ['Не изучено', 'Изучается', 'Изучено', 'Повторить', 'Уверенно освоено'];
export const catalogue = [
  'Русский язык',
  'Математика',
  'Базовая математика',
  'Профильная математика',
  'Обществознание',
  'История',
  'Информатика',
  'Физика',
  'Химия',
  'Биология',
  'География',
  'Литература',
  'Английский язык',
  'Немецкий язык',
  'Французский язык',
  'Испанский язык',
  'Китайский язык',
];
export const course = (name, mode) => ({
  name,
  mode,
  date: '',
  max: name === catalogue[2] ? 5 : mode === 'ЕГЭ' ? 100 : 5,
  target: null,
  current: null,
  color: ['#8cafff', '#6ed5b5', '#eead80', '#c4a2ff'][name.length % 4],
  source: '',
  topics: [],
  minutes: 0,
  priority: 'Обычный',
});
const trio = (s) => structuredClone({ week: s.week, bells: s.bells, morning: s.morning });
export function toggleCycle(s, enabled) {
  if (enabled && !s.second) s.second = trio(s);
  s.alternate = enabled;
}
export function upgrade(s) {
  if (s.schema !== undefined) return s;
  if (!Array.isArray(s.exam) || s.exam.length !== 4) throw Error('Неполная копия экзаменов 2.0');
  const names = ['Русский язык', 'История', 'Обществознание', 'Базовая математика'];
  const extra = ['windows', 'agenda', 'load', 'countdown'].filter((x) => !s.layout.includes(x));
  return {
    ...s,
    schema: 3,
    ready: true,
    zone: 'Asia/Vladivostok',
    level: 'Школа',
    group: '11',
    shift: 'Первая',
    alternate: false,
    mode: 'ЕГЭ',
    exam: s.exam.map((v, i) => ({
      ...course(names[i], 'ЕГЭ'),
      source: 'EGEland',
      date: v.date,
      target: v.target,
    })),
    archived: [],
    font: 'Manrope',
    scale: 100,
    haptic: false,
    hiddenPages: [],
    aliases: [],
    imports: [],
    library: [],
    categories: [],
    layout: [...s.layout, ...extra],
    hidden: [...s.hidden, ...extra],
  };
}
export function blank(s, seed) {
  const week = () => Array.from({ length: 7 }, () => []);
  return {
    ...s,
    ready: !!seed,
    week: week(),
    bells: week(),
    morning: Array(7).fill(null),
    group: '',
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    accent: '#a9c1ff',
    exam: [],
    mode: 'Отключены',
    layout: [
      'lesson',
      'progress',
      'agenda',
      'tasks',
      'schedule',
      'exam',
      'deadlines',
      'windows',
      'load',
      'countdown',
      'notes',
    ],
    hidden: ['load', 'windows', 'notes', 'deadlines'],
    ...seed,
  };
}
const text = (v, n = 100) => typeof v === 'string' && v.length <= n;
const named = (v, n = 70) => text(v, n) && v.trim();
const int = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
const attachment = (v) =>
  !v ||
  (named(v.name, 240) &&
    text(v.payload, 7100000) &&
    /^data:application\/octet-stream;base64,[\w+/=]+$/.test(v.payload));
export function checkRecord(r, check) {
  check(
    (r.completion === undefined ||
      (r.type === 'task' &&
        r.done &&
        r.completion &&
        Number.isSafeInteger(r.completion.at) &&
        r.completion.at >= 0 &&
        typeof r.completion.quick === 'boolean' &&
        int(r.completion.previous, 99))) &&
      attachment(r.file) &&
      (r.percent === undefined || int(r.percent, 100)) &&
      (r.tags === undefined || text(r.tags, 300)),
  );
}
export function checkV3(s, check, morning) {
  check(
    text(s.zone) &&
      levels.includes(s.level) &&
      text(s.group, 40) &&
      ['Первая', 'Вторая'].includes(s.shift) &&
      typeof s.ready === 'boolean' &&
      typeof s.alternate === 'boolean',
  );
  new Intl.DateTimeFormat('ru', { timeZone: s.zone });
  if (s.second) {
    validate({
      ...s,
      version: 1,
      theme: 'dark',
      week: s.second.week,
      bells: s.second.bells,
      alternate: false,
      overrides: {},
      specialBells: {},
    });
    check(
      Array.isArray(s.second.morning) && s.second.morning.length === 7 && s.second.morning.every(morning),
    );
  } else check(!s.alternate);
  check(
    ['Manrope', 'Системный', 'Georgia'].includes(s.font) &&
      int(s.scale, 130) &&
      s.scale >= 90 &&
      modes.includes(s.mode) &&
      Array.isArray(s.archived),
  );
  check(s.mode !== 'Отключены' || !s.exam.length);
  check(!(s.exam.some((c) => c.name === catalogue[2]) && s.exam.some((c) => c.name === catalogue[3])));
  const courses = [...s.exam, ...s.archived];
  check(new Set(courses.map((v) => JSON.stringify([v.mode, v.name]))).size === courses.length);
  check(new Set(s.exam.map((v) => v.name)).size === s.exam.length && s.exam.every((v) => v.mode === s.mode));
  for (const c of courses) {
    check(
      named(c.name) &&
        (c.customColor === undefined || typeof c.customColor === 'boolean') &&
        modes.includes(c.mode) &&
        int(c.max, 10000) &&
        c.max > 0 &&
        (c.name !== catalogue[2] || c.max === 5) &&
        [c.current, c.target].every((v) => v === null || int(v, c.max)) &&
        (!c.date || validDate(c.date)) &&
        text(c.source) &&
        /^#[a-f\d]{6}$/i.test(c.color) &&
        int(c.minutes, 10080) &&
        text(c.priority) &&
        Array.isArray(c.topics) &&
        c.topics.every((t) => named(t.name, 200) && topics.includes(t.status)),
    );
  }
  check(
    Array.isArray(s.aliases) &&
      s.aliases.every((x) => Array.isArray(x) && x.length === 2 && x.every((k) => named(k))),
  );
  check([s.categories, s.hiddenPages].every((a) => Array.isArray(a) && a.every((x) => named(x))));
  check(
    !s.actions ||
      (Array.isArray(s.actions) && s.actions.every((v) => Number.isFinite(v.at) && text(v.title, 500))),
  );
  check(Array.isArray(s.imports) && s.imports.every((v) => Number.isFinite(v.at) && text(v.title, 300)));
  check(
    Array.isArray(s.library) &&
      s.library.every(
        (v) =>
          named(v.id, 80) &&
          named(v.title, 180) &&
          text(v.subject, 70) &&
          text(v.body, 12000) &&
          text(v.link, 1500) &&
          (!v.link || /^https?:\/\/\S+$/i.test(v.link)) &&
          ['resource', 'project', 'card'].includes(v.type) &&
          attachment(v.file) &&
          text(v.category, 80) &&
          validDate(v.date) &&
          int(v.level, 20),
      ),
  );
  return courses;
}
