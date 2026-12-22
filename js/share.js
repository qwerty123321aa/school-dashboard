import { native, saveToDevice } from '../src/native/bridge.ts';
import { add, weekday, days, template, validBells, local } from './calendar.js';
import { esc, btn, empty } from './ui.js';
import { review } from './importer.js';
export const link = native
  ? 'https://qwerty123321aa.github.io/school-dashboard/'
  : new URL('./', globalThis.location?.href || import.meta.url).href;
export function download(name, blob) {
  if (native) return saveToDevice(name, blob);
  const a = document.createElement('a');
  a.download = name;
  a.href = URL.createObjectURL(blob);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
// Explicit allowlist. No dated overrides, profile, calendar exceptions or record metadata.
export function clean(s) {
  const days = Array.from({ length: 7 }, (_, i) => i);
  if (![s.week, s.bells, s.morning].every((a) => Array.isArray(a) && a.length === 7))
    throw Error('Нужны семь дней в шаблоне.');
  return {
    format: 'SchoolWeek-1',
    week: days.map((i) => {
      if (!validBells(s.bells[i]) || !Array.isArray(s.week[i])) throw Error('Проверьте звонки.');
      return s.week[i].map((r, j) => {
        if (r === null) return null;
        if (
          !s.bells[i][j] ||
          typeof r.name !== 'string' ||
          !r.name.trim() ||
          r.name.length > 70 ||
          typeof r.room !== 'string' ||
          r.room.length > 40
        )
          throw Error('Проверьте уроки.');
        return { name: r.name, room: r.room };
      });
    }),
    bells: s.bells.map((a) => [...a]),
    morning: s.morning.map((v, i) => {
      if (v === null) return null;
      if (
        !Array.isArray(v) ||
        typeof v[0] !== 'string' ||
        !v[0].trim() ||
        v[0].length > 100 ||
        !validBells([v[1] + '-' + v[2]]) ||
        v[2] > s.bells[i][0]?.slice(0, 5)
      )
        throw Error('Проверьте нулевой урок.');
      return [v[0], v[1], v[2]];
    }),
  };
}
const desc = (s, i) =>
  [
    ...(s.morning[i] ? [s.morning[i][1] + '–' + s.morning[i][2] + ' ' + s.morning[i][0]] : []),
    ...s.bells[i].map((b, j) => b + ' ' + (s.week[i][j] ? s.week[i][j].name + ' ' + s.week[i][j].room : '—')),
  ].join('\n');
export async function readWeek(file) {
  if (!file || file.size > 2000000) throw Error('Выберите шаблон JSON до 2 МБ.');
  const raw = JSON.parse(await file.text());
  if (raw.format !== 'SchoolWeek-1')
    throw Error('Нужен шаблон SchoolWeek-1. Полная копия восстанавливается в настройках.');
  return clean(raw);
}
export function templateDiff(data, s, d) {
  const target = template(data, d);
  return [1, 2, 3, 4, 5, 6, 0]
    .filter((i) => desc(s, i) !== desc(target, i))
    .map((i) => ({
      label: days[i] + '\n' + (desc(target, i) || 'Пусто') + '\n→\n' + (desc(s, i) || 'Очистить день'),
      apply(n) {
        for (const k of ['week', 'bells', 'morning']) template(n, d)[k][i] = s[k][i];
      },
    }));
}
const icsText = (s) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/[,;]/g, '\\$&');
function ics(s, d) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//School Dashboard//RU'];
  for (let j = 0; j < 7; j++) {
    const date = add(d, j),
      i = weekday(date),
      day = date.replaceAll('-', '');
    const event = (name, room, a, b) =>
      lines.push(
        'BEGIN:VEVENT',
        'UID:' + crypto.randomUUID() + '@school-dashboard',
        'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z',
        'DTSTART:' + day + 'T' + a.replace(':', '') + '00',
        'DTEND:' + day + 'T' + b.replace(':', '') + '00',
        'SUMMARY:' + icsText(name),
        'LOCATION:' + icsText(room),
        'END:VEVENT',
      );
    const m = s.morning[i];
    if (m) event(m[0], '', m[1], m[2]);
    s.week[i].forEach((v, k) => {
      if (v) event(v.name, v.room, ...s.bells[i][k].split('-'));
    });
  }
  return [...lines, 'END:VCALENDAR', ''].join('\r\n');
}
export function share(c) {
  c.modal(
    'Поделиться',
    '<div id="qr" role="img" aria-label="QR-код для открытия School Dashboard"></div>',
    () => false,
  );
  const code = window.qrcode(0, 'M');
  code.addData(link);
  code.make();
  document.querySelector('#qr').innerHTML = code.createSvgTag(6, 24);
}
export function weekFiles(c) {
  const d = add(c.date(), -(weekday(c.date()) + 6) % 7),
    s = clean(template(c.data(), d));
  const json = new File([JSON.stringify(s, null, 2)], 'week.json', { type: 'application/json' });
  c.modal(
    'Файлы расписания',

    btn('link', 'Скопировать ссылку') +
      '<section id="print"><h2>Шаблон недели с ' +
      d +
      '</h2>' +
      [1, 2, 3, 4, 5, 6, 0]
        .map((i) => '<b>' + days[i] + '</b><p>' + esc(desc(s, i) || 'Нет уроков') + '</p>')
        .join('') +
      '</section>' +
      empty(
        'Только предметы, звонки и кабинеты из шаблона. Проверьте текст названий. ICS использует местное время календаря и только эту неделю.',
      ) +
      '<div class="quick">' +
      btn('json-week', 'JSON') +
      btn('pdf-week', 'Печать / PDF') +
      btn('ics', 'ICS') +
      '</div>' +
      (navigator.share
        ? btn(
            'share-week',
            navigator.canShare?.({ files: [json] }) ? 'Отправить шаблон' : 'Отправить текст недели',
            '',
            'primary',
          )
        : '') +
      btn('read-week', 'Загрузить шаблон JSON'),
    () => false,
  );
  const on = (key, fn) =>
    document.querySelector('[data-act="' + key + '"]')?.addEventListener('click', async () => {
      try {
        await fn();
      } catch (e) {
        if (e.name !== 'AbortError') c.error(e);
      }
    });
  on('link', async () => {
    await navigator.clipboard.writeText(link);
    document.querySelector('[data-act=link]').textContent = 'Ссылка скопирована';
  });
  on('json-week', () => download(json.name, json));
  on('pdf-week', () => window.print());
  on('ics', () => download('week.ics', new Blob([ics(s, d)], { type: 'text/calendar' })));
  on('share-week', () =>
    navigator.share(
      navigator.canShare?.({ files: [json] })
        ? { files: [json] }
        : { text: document.querySelector('#print').innerText, url: link },
    ),
  );
}
export function openWeek(c) {
  c.modal(
    'Шаблон недели',
    '<label>Файл JSON<input type="file" name="file" required accept=".json"></label><button class="primary" type="submit">Сравнить</button>',
    async (f) => {
      const d = c.date(),
        s = await readWeek(f.get('file'));
      review(c, templateDiff(c.data(), s, d), 'Шаблон недели · ' + d);
      return false;
    },
  );
}
