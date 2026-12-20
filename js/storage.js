import { template, initial, validBells, validDate, weekday } from './calendar.js';
const key = 'school-dashboard.v1',
  backupKey = key + '.backup';
const obj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const str = (v, n) => typeof v === 'string' && v.length <= n;
const rows = (v) =>
  Array.isArray(v) &&
  v.every((x) => x === null || (obj(x) && str(x.name, 70) && x.name.trim() && str(x.room, 40)));
const dict = (v, fn) => obj(v) && Object.entries(v).every(([k, a]) => validDate(k) && fn(a));
export function validate(s) {
  if (
    !obj(s) ||
    s.version !== 1 ||
    !Array.isArray(s.week) ||
    s.week.length !== 7 ||
    !s.week.every(rows) ||
    !Array.isArray(s.bells) ||
    s.bells.length !== 7 ||
    !s.bells.every(validBells) ||
    !dict(s.overrides, rows) ||
    !dict(s.specialBells, validBells) ||
    (s.dayMode !== undefined && !dict(s.dayMode, (v) => ['school', 'off'].includes(v))) ||
    !Array.isArray(s.off) ||
    !s.off.every((n) => Number.isInteger(n) && n >= 0 && n < 7) ||
    !Array.isArray(s.holidays) ||
    !s.holidays.every(
      (v) => obj(v) && validDate(v.from) && validDate(v.to) && v.from <= v.to && str(v.name, 70),
    ) ||
    !['dark', 'light', 'system', 'custom'].includes(s.theme) ||
    !['accent', 'surface', 'background', 'ink'].every((k) => /^#[a-f\d]{6}$/i.test(s[k])) ||
    typeof s.alerts !== 'boolean' ||
    typeof s.compact !== 'boolean' ||
    !Number.isInteger(s.round) ||
    s.round < 0 ||
    s.round > 36
  )
    throw Error('Файл содержит неподдерживаемые или неполные данные.');
  const fits = (a, b) => !a.some((x, i) => x && !b[i]);
  if (
    !s.week.every((a, w) => fits(a, s.bells[w])) ||
    ![...new Set([...Object.keys(s.overrides), ...Object.keys(s.specialBells)])].every((k) =>
      fits(
        s.overrides[k] ?? template(s, k).week[weekday(k)],
        s.specialBells[k] ?? template(s, k).bells[weekday(k)],
      ),
    )
  )
    throw Error('Для одного из уроков нет звонка. Добавьте интервал или освободите слот.');
  return s;
}
export const load = () => {
  const x = localStorage.getItem(key);
  return x ? validate(JSON.parse(x)) : initial();
};
export function persist(next, old) {
  validate(next);
  localStorage.setItem(backupKey, JSON.stringify(old));
  localStorage.setItem(key, JSON.stringify(next));
}
export const restore = () => {
  const x = localStorage.getItem(backupKey);
  if (!x) throw Error('Пока нет предыдущей версии.');
  return validate(JSON.parse(x));
};
