import { label, weekday, add, local } from './calendar.js';
export const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export const btn = (action, title, x = '', cls = '') =>
  '<button type="button" data-act="' +
  action +
  '" data-x="' +
  esc(x) +
  '" class="' +
  cls +
  '">' +
  title +
  '</button>';
export const paths = {
  home: 'M3 10.5 12 3l9 7.5V21h-6v-7H9v7H3z',
  week: 'M4 6h16v15H4z M8 3v6m8-6v6M4 11h16',
  tasks: 'M6 4h13v17H5V4h3 M9 3h6v3H9z M8 13l2 2 5-5',
  exam: 'm2 9 10-5 10 5-10 5z M6 11v5q6 5 12 0v-5 M22 9v7',
  more: 'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z',
  search: 'M16 16l5 5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
  focus: 'M9 3h6 M12 3v3 M19 7l2-2 M20 14a8 8 0 1 1-16 0 8 8 0 0 1 16 0 M12 9v5l3 1',
  notes: 'M5 3h14v12l-6 6H5z M13 21v-6h6 M8 8h8m-8 4h5',
  stats: 'M3 3v18h18 M6 16l5-6 4 3 6-8',
  grade: 'M4 4h16v16H4z M7 14l3-7 3 7m-5-2h4 M15 10h3m-1.5-1.5v3',
  goals: 'M4 21V3m1 1c5-4 9 4 15 0v9c-6 4-10-4-15 0',
  settings: 'M3 6h6m4 0h8M3 12h12m4 0h2M3 18h3m4 0h11 M9 3v6m6 0v6m-9 0v6',
  plus: 'M12 5v14M5 12h14',
  arrow: 'm9 5 7 7-7 7',
  lesson: 'M3 6c4-2 6-1 9 1 3-2 5-3 9-1v12c-4-2-6-1-9 1-3-2-5-3-9-1z M12 7v12',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 6v6l4 2',
  bell: 'M4 17l2-3V9a6 6 0 0 1 12 0v5l2 3zM10 20a2 2 0 0 0 4 0',
};
export const icon = (k) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  paths[k] +
  '"/></svg>';
export const dateText = (d) => label(d, { day: 'numeric', month: 'short' });
export const heading = (title, sub = '', action = '') =>
  '<div class="screenhead"><div><h1>' +
  esc(title) +
  '</h1>' +
  (sub ? '<p>' + esc(sub) + '</p>' : '') +
  '</div>' +
  action +
  '</div>';
export const section = (name, body, action = '') =>
  '<section class="unit"><div class="sectionhead"><h2>' +
  esc(name) +
  '</h2>' +
  action +
  '</div>' +
  body +
  '</section>';
export const empty = (txt) => '<p class="empty">' + esc(txt) + '</p>';
export const panel = (body) => '<div class="panel">' + body + '</div>';
export const stat = (label, value) =>
  '<div class="metric"><strong>' + esc(value) + '</strong><small>' + esc(label) + '</small></div>';
export const field = (name, label, type, value = '', extra = '') =>
  '<label>' +
  esc(label) +
  '<input name="' +
  name +
  '" type="' +
  type +
  '" value="' +
  esc(value) +
  '" ' +
  extra +
  '></label>';
export const options = (values, current) =>
  values
    .map(
      (v) =>
        '<option ' + (v === current ? 'selected ' : '') + 'value="' + esc(v) + '">' + esc(v) + '</option>',
    )
    .join('');
export const select = (name, label, values, current) =>
  '<label>' + esc(label) + '<select name="' + name + '">' + options(values, current) + '</select></label>';
export const save = '<footer><button class="primary" type="submit">Сохранить</button></footer>';
export function monthGrid(date, badges, act) {
  const first = date.slice(0, 7) + '-01',
    start = add(first, -((weekday(first) + 6) % 7)),
    today = local().date;
  return (
    '<div class="month"><div class="spread">' +
    btn('month-shift', '‹', '-1') +
    '<b>' +
    esc(label(date, { month: 'long', year: 'numeric' })) +
    '</b>' +
    btn('month-shift', '›', '1') +
    '</div><div class="month-grid">' +
    ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((d) => '<small>' + d + '</small>').join('') +
    Array.from({ length: 42 }, (_, i) => {
      const d = add(start, i),
        n = badges(d);
      return btn(
        act,
        Number(d.slice(-2)) + (n ? '<sup>' + n + '</sup>' : ''),
        d,
        (d === date ? 'selected ' : '') +
          (d === today ? 'today ' : '') +
          (d.slice(0, 7) !== date.slice(0, 7) ? 'muted' : ''),
      );
    }).join('') +
    '</div></div>'
  );
}
export const fmtMin = (n) => {
  const total = Math.round(n);
  return total >= 60 ? Math.floor(total / 60) + ' ч ' + (total % 60) + ' мин' : total + ' мин';
};
export const tabs = (act, items, selected) =>
  '<div class="segments">' +
  items.map(([k, v]) => btn(act, esc(v), k, k === selected ? 'selected' : '')).join('') +
  '</div>';
