import { hhmm } from './planning.js';
import {
  days,
  short,
  weekday,
  add,
  sameWeek,
  template,
  minute,
  validBells,
  lessons,
  bells,
} from './calendar.js';

export const key = (v) =>
  v
    .toLowerCase()
    .replace(/[abcehkmoptxy]/g, (ch) => 'авсенкмортху'['abcehkmoptxy'.indexOf(ch)])
    .replace(/[\s.,\-:—]+/g, '');
const dict = [
  ['вероятн', 'Вероятность и статистика'],
  ['вероят', 'Вероятность и статистика'],
  ['вер и стат', 'Вероятность и статистика'],
  ['лит', 'Литература'],
  ['биол', 'Биология'],
  ['геогр', 'География'],
  ['хим', 'Химия'],
  ['инд.пр', 'Индивидуальный проект'],
  ['рус', 'Русский язык'],
  ['руск', 'Русский язык'],
  ['русс', 'Русский язык'],
  ['матем', 'Математика'],
  ['англ яз', 'Английский язык'],
  ['общест', 'Обществознание'],
  ['о6щ', 'Обществознание'],
  ['з.общ', 'Обществознание'],
  ['ф-ра', 'Физкультура'],
  ['обзр', 'ОБЗР'],
  ['информ', 'Информатика'],
  ['общ', 'Обществознание'],
  ['э общ', 'Обществознание'],
  ['физ-ра', 'Физкультура'],
  ['рус яз', 'Русский язык'],
  ['русск', 'Русский язык'],
  ['алг', 'Алгебра'],
  ['ист', 'История'],
  ['истор', 'История'],
  ['мат', 'Математика'],
  ['литер', 'Литература'],
  ['геом', 'Геометрия'],
  ['англ', 'Английский язык'],
  ['физ', 'Физика'],
  ['инф', 'Информатика'],
  ['пед/псих', 'Психология'],
];
export const dayIndex = (v) => days.findIndex((d, i) => [key(d), key(short[i])].includes(key(v)));
export const modes = ['Неделя', 'Один день', 'Разовые изменения', 'Замены', 'Отмена', 'Кабинеты', 'Звонки'];
export const scopes = ['На дату', 'На период', 'Каждую неделю'];
const clock = (t) => t.replace('.', ':').padStart(5, '0');
export function subjectMap(s) {
  return new Map(
    [
      ...dict.map(([, v]) => [v, v]),
      ...dict,
      ...s.week
        .flat()
        .filter(Boolean)
        .map((x) => [x.name, x.name]),
      ...s.aliases,
    ].map(([a, b]) => [key(a), b]),
  );
}
export function parse(text, s, mode) {
  const map = subjectMap(s);
  const rows = [],
    errors = [];
  let day = -1,
    i = 0;
  for (let line of text.split(/\n/)) {
    line = line
      .trim()
      .replace(/\s*[|]\s*$/, '')
      .replace(/^[|]\s*/, '')
      .replace(/\t+/g, ' ');
    if (!line) continue;
    const first = line.split(/[ :;,]/)[0],
      w = dayIndex(first);
    if (w !== -1) {
      if (day !== w) i = 0;
      day = w;
      line = line.slice(first.length).replace(/^[\s:;,]+/, '');
      if (!line) continue;
    }
    const when = line.match(/(\d{1,2}[:.]\d\d)\s*[-–—]\s*(\d{1,2}[:.]\d\d)/);
    let time = when ? clock(when[1]) + '-' + clock(when[2]) : '';
    if (time) line = line.replace(when[0], '').trim();
    if (mode === 6 && when && /\d/.test(when.input[when.index - 1] || '')) {
      errors.push(when.input);
      continue;
    }
    const slot = line.match(/^(?:урок\s*)?(\d{1,3})(?:[.):\- ]+|$)(?:урок\s*)?/i);
    i = slot ? Number(slot[1]) : i + 1;
    line = line
      .slice(slot?.[0].length || 0)
      .replace(/^[-—: ]+/, '')
      .replace(/^.*(?:→|->|вместо .*? на )\s*/i, '')
      .trim();
    const glued = line.match(/^(.+?)(\d{1,4}[а-яa-z]?)$/i);
    if (glued && map.has(key(glued[1]))) line = glued[1].trim() + ' ' + glued[2];
    const rm = line.match(/(?:^|\s+)(?:каб(?:инет)?\.?\s*|№\s*|\|\s*)(.+)$|(?:^|\s+)(\d{1,4}[а-яa-z]?)$/i);
    const room = (rm?.[1] || rm?.[2] || '').trim();
    if (rm) line = line.slice(0, rm.index).trim();
    const cancel = mode === 4 || /^(отмен|снят|нет$|[-—]+$)/i.test(line);
    const name = map.get(key(line)) || line;
    if (
      !i ||
      (line + room).includes('?') ||
      (mode === 6 && (!time || line.match(/\d/))) ||
      (mode === 5 && !room) ||
      (mode !== 6 && mode !== 5 && !cancel && !name) ||
      (time && !validBells([time])) ||
      (mode === 0 && day < 0)
    ) {
      errors.push(
        (day >= 0 ? short[day] + ' ' : '') + i + ' · ' + (line || time || 'проверьте номер и день'),
      );
      continue;
    }
    rows.push({
      day,
      slot: i,
      room,
      name,
      cancel,
      time,
      uncertain: !cancel && mode < 5 && !map.has(key(line)),
    });
  }
  return { rows, errors };
}
// Cluster word boxes by baseline and split columns at midpoints of day headings.
export function table(words, fallback) {
  const headers = words.filter((w) => dayIndex(w.text) >= 0);
  const mid = (w) => (w.bbox.x0 + w.bbox.x1) / 2,
    cy = (w) => (w.bbox.y0 + w.bbox.y1) / 2;
  const cols = headers
    .filter((h) => Math.abs(cy(h) - cy(headers[0])) < Math.max(14, h.bbox.y1 - h.bbox.y0))
    .sort((a, b) => mid(a) - mid(b));
  if (cols.length < 2) return fallback;
  const groups = [];
  for (const w of words.sort((a, b) => cy(a) - cy(b))) {
    if (cy(w) <= cols[0].bbox.y1) continue;
    let g = groups.at(-1);
    if (!g || cy(w) - g.y > Math.max(10, (w.bbox.y1 - w.bbox.y0) * 0.62)) {
      g = { y: cy(w), cells: cols.map(() => []) };
      groups.push(g);
    }
    if (mid(w) < mid(cols[0]) - (mid(cols[1]) - mid(cols[0])) * 0.55 && /^\d+[.)]?$/.test(w.text)) {
      g.number = parseInt(w.text);
      continue;
    }
    const c = cols.reduce((a, b) => (Math.abs(mid(w) - mid(a)) < Math.abs(mid(w) - mid(b)) ? a : b));
    g.cells[cols.indexOf(c)].push(w);
  }
  return cols
    .map(
      (h, j) =>
        h.text +
        '\n' +
        groups
          .map((g, i) =>
            g.cells[j].length
              ? (g.number || i + 1) +
                ' ' +
                g.cells[j]
                  .sort((a, b) => mid(a) - mid(b))
                  .map((w) => w.text)
                  .join(' ')
              : '',
          )
          .join('\n'),
    )
    .join('\n');
}
export function changes(s, rows, { scope, from, to, mode, generate }) {
  const predicted = new Map();
  const result = [],
    used = new Set();
  const dates =
    scope === 1
      ? Array.from({ length: 1 + (Date.parse(to) - Date.parse(from)) / 86400000 }, (_, i) => add(from, i))
      : [from];
  for (const row of rows) {
    const ds =
      scope === 2 && row.day >= 0
        ? [sameWeek(from, row.day)]
        : dates.filter((d) => row.day < 0 || weekday(d) === row.day);
    for (const d of ds) {
      const w = weekday(d),
        base = template(s, d),
        weekly = scope === 2;
      const items = weekly ? base.week[w] : lessons(s, d),
        times = weekly ? base.bells[w] : bells(s, d);
      const i = row.slot - 1,
        old = items[i],
        loc = (weekly ? days[w] : d) + ' · ' + row.slot;
      if (used.has(loc)) throw Error('Повторяется строка ' + loc);
      used.add(loc);
      function setTime(j, time) {
        result.push({
          label: (weekly ? days[w] : d) + ' · ' + (j + 1) + ' · Время ' + (times[j] || '—') + ' → ' + time,
          apply(n) {
            const target = weekly ? template(n, d).bells[w] : (n.specialBells[d] ??= [...bells(n, d)]);
            target[j] = time;
          },
        });
      }
      if (row.time && row.time !== times[i]) setTime(i, row.time);
      if (generate && mode < 4 && !row.cancel) {
        if (i > 60) throw Error('Проверьте номер урока.');
        const group = weekly ? w : d;
        if (!predicted.has(group)) {
          const planned = [...times];
          for (const other of rows)
            if (other.time && (other.day === w || other.day < 0)) planned[other.slot - 1] = other.time;
          predicted.set(group, planned);
        }
        const planned = predicted.get(group);
        for (let j = 0; j <= i; j++)
          if (!planned[j]) {
            const start = j ? minute(planned[j - 1].slice(6)) + generate.gap : minute(generate.first);
            if (!Number.isFinite(start) || start + generate.length >= 1440)
              throw Error('Проверьте длительность уроков и перемен.');
            if (!j) {
              const morning =
                !weekly && Object.hasOwn(s.morningDates, d) ? s.morningDates[d] : base.morning[w];
              if (morning && start < minute(morning[2]))
                throw Error(days[w] + ' · первое занятие должно начаться после ' + morning[2]);
            }
            planned[j] = hhmm(start) + '-' + hhmm(start + generate.length);
            setTime(j, planned[j]);
          }
      }
      if (mode === 6) continue;
      if (mode === 5 && !old) throw Error(loc + ' · нет урока для смены кабинета');
      const next = row.cancel
        ? null
        : {
            name: mode === 5 ? old.name : row.name,
            room: row.explicitRoom ? row.room : row.room || (old?.name === row.name ? old.room : ''),
          };
      if ((!next && !old) || (next?.name === old?.name && next?.room === old?.room)) continue;
      const moved = next && items.findIndex((v) => v?.name === next.name);
      const kind = !next
        ? 'Отмена'
        : !old
          ? 'Добавление'
          : old.name === next.name
            ? 'Кабинет'
            : moved >= 0
              ? 'Перестановка'
              : 'Замена';
      const fmt = (v) => (v ? v.name + ' ' + v.room : '—');
      result.push({
        label:
          loc +
          ' · ' +
          kind +
          ' · ' +
          fmt(old) +
          ' → ' +
          fmt(next) +
          (row.uncertain ? ' · проверьте название' : ''),
        apply(n) {
          const target = weekly
            ? template(n, d).week[w]
            : (n.overrides[d] ??= structuredClone(lessons(n, d)));
          while (target.length <= i) target.push(null);
          target[i] = next;
        },
      });
    }
  }
  return result;
}
