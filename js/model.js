import { schools } from './schools.js';
import { clocks, faces } from './faces.js';
import { validWallpaper } from './wallpaper.js';
import { validDate, validBells, initial, local } from './calendar.js';
import { validate as validateSchedule } from './storage.js';

import { upgrade, checkV3, checkRecord } from './schema.js';
import { iconNames } from './subject-icons.js';
const legacy = ['Русский язык', 'История', 'Обществознание', 'Базовая математика'];
export const subjects = [...legacy];
export const cards = {
  windows: 'Свободное время',
  agenda: 'События',
  load: 'Нагрузка',
  countdown: 'Даты экзаменов',
  ...{
    lesson: 'До звонка',
    progress: 'Учебный день',
    tasks: 'Домашние задания',
    deadlines: 'Ближайшие дедлайны',
    exam: 'Подготовка к экзаменам',
    notes: 'Быстрые заметки',
    schedule: 'Уроки сегодня',
  },
};
export const priorities = ['Обычный', 'Высокий', 'Низкий'];
export const activity = ['Домашнее задание', 'Вебинар', 'Практика', 'Пробник', 'Конспект', 'Повторение'];
export const planKinds = ['Учёба', 'Подготовка к экзамену', 'Личное', 'Подготовка к ЕГЭ'];
const text = (v, n) => typeof v === 'string' && v.length <= n;
const number = (v, a, b) => Number.isFinite(v) && v >= a && v <= b;
const date = (d) => validDate(d) && d >= '1900-01-01' && d <= '2299-12-31';
export const clockTime = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const defined = (v, n) => text(v, n) && v.trim().length > 0;
const check = (ok) => {
  if (!ok) throw Error('Проверьте формат данных. Восстановление прервано до сохранения.');
};
export const defaultMorning = [
  null,
  ['Разговоры о важном · подъём флага', '08:00', '08:25'],
  null,
  null,
  ['Россия — мои горизонты', '08:00', '08:20'],
  null,
  null,
];
export function migrate(value = initial()) {
  if (value.version === 2) return validate(upgrade(value));
  validateSchedule(value);
  return upgrade({
    ...structuredClone(value),
    version: 2,
    records: [],
    subjectIcons: [],
    morning: structuredClone(defaultMorning),
    morningDates: {},
    layout: Object.keys(cards),
    hidden: [],
    history: [],
    timer: null,
    graduation: '',
    exam: legacy.map(() => ({ date: '', target: null })),
    reminders: false,
  });
}
export function validate(s) {
  check(s?.version === 2);
  check(validWallpaper(s.wallpaper));
  check(
    s.portrait === undefined ||
      (typeof s.portrait === 'string' &&
        s.portrait.length <= 350000 &&
        /^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(s.portrait)),
  );
  check(s.customOrder === undefined || typeof s.customOrder === 'boolean');
  validateSchedule({
    ...s,
    version: 1,
    theme: ['midnight', 'glass', 'material'].includes(s.theme) ? 'dark' : s.theme,
  });
  const morning = (m) =>
    m === null ||
    (Array.isArray(m) && m.length === 3 && defined(m[0], 100) && validBells([m[1] + '-' + m[2]]));
  check(
    Array.isArray(s.morning) &&
      s.morning.length === 7 &&
      s.morning.every(morning) &&
      s.morningDates &&
      typeof s.morningDates === 'object' &&
      Object.entries(s.morningDates).every(([k, v]) => date(k) && morning(v)),
  );
  check(
    Array.isArray(s.subjectIcons) &&
      s.subjectIcons.every((v) => v && defined(v.subject, 70) && iconNames.includes(v.icon)),
  );
  check(
    Array.isArray(s.layout) &&
      s.layout.length === Object.keys(cards).length &&
      new Set(s.layout).size === s.layout.length &&
      s.layout.every((k) => Object.hasOwn(cards, k)) &&
      Array.isArray(s.hidden) &&
      s.hidden.every((k) => s.layout.includes(k)),
  );
  check(
    (s.graduation === '' || date(s.graduation)) &&
      typeof s.reminders === 'boolean' &&
      Array.isArray(s.exam) &&
      s.schema === 3 &&
      s.exam.every(
        (v, i) => v && (v.date === '' || date(v.date)) && (v.target === null || number(v.target, 1, v.max)),
      ),
  );
  check(Array.isArray(s.history) && s.history.every((h) => h && text(h.title, 500) && Number.isFinite(h.at)));
  check(
    s.timer === null ||
      (s.timer &&
        ['focus', 'break', 'watch'].includes(s.timer.mode) &&
        number(s.timer.start, 0, 9e12) &&
        (s.timer.mode === 'watch' ||
          (Number.isInteger(s.timer.minutes) && number(s.timer.minutes, 1, 180))) &&
        (s.timer.pauses === undefined ||
          (Array.isArray(s.timer.pauses) &&
            s.timer.pauses.every(
              (pair, i, all) =>
                Array.isArray(pair) &&
                pair.length === 2 &&
                number(pair[0], i ? all[i - 1][1] : s.timer.start, 9e12) &&
                (pair[1] === null ? i === all.length - 1 : number(pair[1], pair[0], 9e12)),
            ))) &&
        text(s.timer.subject, 70) &&
        typeof s.timer.ege === 'boolean'),
  );
  const design = (v) =>
    v &&
    (v.school === undefined || Object.hasOwn(schools, v.school)) &&
    ['Стандарт', 'Orbit', 'Paper', 'Aurora', 'Mono'].includes(v.style) &&
    (v.cards === undefined || faces.includes(v.cards)) &&
    ['Лента', 'Шкала', 'Ежедневник'].includes(v.view) &&
    clocks.includes(v.clock) &&
    ['Цветные', 'Контурные', 'Монохромные'].includes(v.icons) &&
    ['Как на телефоне', 'Минимум', 'Выразительные'].includes(v.motion) &&
    /^#[0-9a-f]{6}$/i.test(v.accent);
  check(s.look === undefined || design(s.look));
  check(
    s.looks === undefined ||
      (Array.isArray(s.looks) && s.looks.every((v) => design(v) && defined(v.name, 40))),
  );
  check(
    !s.planning ||
      (clockTime(s.planning.start) &&
        clockTime(s.planning.end) &&
        s.planning.start < s.planning.end &&
        Number.isInteger(s.planning.travel) &&
        number(s.planning.travel, 0, 240)),
  );
  check(
    !s.planning ||
      ((s.planning.limit == null ||
        (Number.isInteger(s.planning.limit) && number(s.planning.limit, 1, 1440))) &&
        ((!s.planning.lunchStart && !s.planning.lunchEnd) ||
          (clockTime(s.planning.lunchStart) &&
            clockTime(s.planning.lunchEnd) &&
            s.planning.lunchStart < s.planning.lunchEnd))),
  );
  check(!s.bag || (date(s.bag.date) && text(s.bag.text, 400)));
  check(
    s.practice === undefined ||
      (Array.isArray(s.practice) &&
        s.practice.every(
          (v) =>
            v &&
            defined(v.id, 80) &&
            defined(v.title, 180) &&
            text(v.body, 3000) &&
            date(v.date) &&
            defined(v.subject, 70) &&
            ['review', 'error', 'oral'].includes(v.kind) &&
            (v.repeatAt === undefined || date(v.repeatAt)) &&
            Array.isArray(v.attempts) &&
            v.attempts.every(
              (t) =>
                date(t.date) &&
                text(t.audio, 2800000) &&
                (!t.audio ||
                  /^data:audio\/[a-z0-9.+-]+(?:;codecs=[a-z0-9.,_-]+)?;base64,[a-z0-9+/=]+$/i.test(t.audio)),
            ),
        )),
  );
  const courses = checkV3(s, check, morning);
  const seen = new Set();
  check(
    Array.isArray(s.records) &&
      s.records.every((r) => {
        if (
          !r ||
          !defined(r.id, 80) ||
          seen.has(r.id) ||
          !defined(r.title, 180) ||
          !date(r.date) ||
          !text(r.subject, 70) ||
          !text(r.body, 12000)
        )
          return false;
        seen.add(r.id);
        checkRecord(r, check);
        if (
          (r.taskId !== undefined && !defined(r.taskId, 80)) ||
          (r.estimate !== undefined && (!Number.isInteger(r.estimate) || !number(r.estimate, 1, 600))) ||
          (r.resume !== undefined && !text(r.resume, 300)) ||
          (r.steps !== undefined &&
            (!Array.isArray(r.steps) ||
              !r.steps.every((v) => v && defined(v.title, 4000) && typeof v.done === 'boolean')))
        )
          return false;
        switch (r.type) {
          case 'task':
            return (
              priorities.includes(r.priority) &&
              defined(r.kind, 70) &&
              typeof r.ege === 'boolean' &&
              (!r.ege || courses.some((c) => c.name === r.subject)) &&
              typeof r.done === 'boolean' &&
              (r.done ? date(r.finished) : r.finished === '')
            );
          case 'grade':
            return Number.isInteger(r.score) && number(r.score, 1, 5) && defined(r.subject, 70);
          case 'mock':
            return (
              courses.some((c) => c.name === r.subject) &&
              Number.isInteger(r.score) &&
              number(
                r.score,
                r.subject === 'Базовая математика' ? 1 : 0,
                courses.find((c) => c.name === r.subject && (!r.examMode || c.mode === r.examMode))?.max ??
                  -1,
              )
            );
          case 'note':
            return text(r.category, 80) && typeof r.star === 'boolean';
          case 'goal':
            return typeof r.done === 'boolean';
          case 'event':
            return (
              (r.done === undefined || typeof r.done === 'boolean') &&
              planKinds.includes(r.kind) &&
              priorities.includes(r.priority) &&
              clockTime(r.start) &&
              Number.isInteger(r.minutes) &&
              number(r.minutes, 1, 1440) &&
              +r.start.slice(0, 2) * 60 + +r.start.slice(3) + r.minutes <= 1440
            );
          case 'log':
            return (
              Number.isFinite(r.minutes) && number(r.minutes, 1 / 60, 1440) && typeof r.ege === 'boolean'
            );
          default:
            return false;
        }
      }),
  );
  return s;
}
export const fromLegacy = () => {
  const raw = localStorage.getItem('school-dashboard.v1');
  return migrate(raw === null ? initial() : JSON.parse(raw));
};
export const due = (r, d = local().date) => r.type === 'task' && !r.done && r.date < d;
export function progress(list) {
  const done = list.filter((r) => r.done).length;
  return { done, total: list.length, pct: list.length ? Math.round((done * 100) / list.length) : null };
}
