import { finishTask, caption, kinds, quickTitle, completed, cancelButton } from './completion.js';
import { btn, esc, icon } from './ui.js';
import { local } from './calendar.js';
import { catalogue, course } from './schema.js';
const themes = [
  ['Аа', '#9e286d', '#ffb9cf'],
  ['π', '#2944b1', '#b5deff'],
  ['√x', '#155c79', '#9bf3dc'],
  ['∑', '#3535ad', '#babaff'],
  ['§', '#983715', '#ffcd87'],
  ['1703', '#5b24bc', '#d5b8ff'],
  ['01', '#3e389b', '#a1fff1'],
  ['v·t', '#2055ad', '#a4dbff'],
  ['H₂O', '#236a64', '#8df8ef'],
  ['ДНК', '#307030', '#c8f89d'],
  ['N', '#125d84', '#a9e3ff'],
  ['«Я»', '#a52a4b', '#ffc8c2'],
  ['Hi!', '#ae2645', '#ffbfc0'],
  ['ß', '#78400e', '#ffde90'],
  ['Ç', '#2846a2', '#b9ceff'],
  ['¡Sí!', '#9f291e', '#ffcb9c'],
  ['文', '#902d56', '#ffb1d1'],
];
export function motif(name) {
  const i = catalogue.indexOf(name);
  if (i >= 0) return themes[i];
  let hash = 0;
  for (const x of name) hash = (hash * 31 + x.codePointAt(0)) % 360;
  return [
    Array.from(name).slice(0, 2).join('').toUpperCase(),
    'hsl(' + hash + ' 60% 33%)',
    'hsl(' + hash + ' 86% 85%)',
  ];
}
export function coursePalette(cfg) {
  const base = motif(cfg.name);
  if (!cfg.color || (cfg.color === course(cfg.name, cfg.mode).color && !cfg.customColor)) return base;
  return [
    base[0],
    'color-mix(in srgb,' + cfg.color + ' 55%,#130621)',
    'color-mix(in srgb,' + cfg.color + ' 48%,white)',
  ];
}
export function examArt(name) {
  const [symbol, shade, tint] = motif(name);
  const style = '--shade:' + shade + ';--tint-art:' + tint;
  const line = 'stroke="#1b112a" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"';
  const art =
    name === 'Базовая математика'
      ? '<rect x="22" y="9" width="67" height="90" rx="12" fill="white"/><rect x="32" y="19" width="47" height="22" rx="4" fill="#dfff49"/><path d="M33 59h14M40 52v14M64 59h14M34 79l12 12M46 79 34 91M65 80h13M65 88h13"/>'
      : name === 'Информатика'
        ? '<rect x="11" y="17" width="88" height="63" rx="7" fill="white"/><path d="M11 31h88M22 24h1M30 24h1M39 44 26 55l13 11M70 44l13 11-13 11M51 69l8-28"/><path d="M11 80h88l7 10q0 5-6 5H10q-6 0-6-5Z" fill="#dfff49"/>'
        : name === 'Биология'
          ? '<path d="M19 82Q-2 23 95 11Q94 109 19 82Z" fill="#dfff49"/><path d="M9 96 76 31M45 60 43 40M58 48l19 2M29 76l33-5" fill="none"/>'
          : name === 'Химия'
            ? '<path d="M37 9H73V20H66V45L95 86Q98 98 84 98H26Q12 98 15 86L44 45V20H37Z" fill="white"/><path d="M32 62Q45 57 57 61T78 62L95 86Q98 98 84 98H26Q12 98 15 86Z" fill="#dfff49"/><circle cx="42" cy="80" r="5" fill="white"/><circle cx="61" cy="72" r="2"/>'
            : name === 'Физика'
              ? '<g fill="none" stroke="white"><ellipse cx="55" cy="55" rx="50" ry="19"/><ellipse cx="55" cy="55" rx="50" ry="19" transform="rotate(60 55 55)"/><ellipse cx="55" cy="55" rx="50" ry="19" transform="rotate(-60 55 55)"/></g><circle cx="55" cy="55" r="12" fill="#dfff49"/><circle cx="83" cy="19" r="6" fill="#dfff49"/>'
              : name === 'География'
                ? '<circle cx="55" cy="55" r="43" fill="white"/><ellipse cx="55" cy="55" rx="22" ry="43" fill="#dfff49"/><path d="M13 55h84M55 12v86M20 31q37 12 70 0M20 79q37-12 70 0" fill="none"/>'
                : name === 'История'
                  ? '<path d="M12 38 55 12 98 38Z" fill="#dfff49"/><path d="M18 38h74v8H18zM23 46h10v32H23zM50 46h10v32H50zM77 46h10v32H77zM17 78h76v8H17zM10 86h90v8H10z" fill="#fff4e1"/><circle cx="55" cy="29" r="4" fill="white"/>'
                  : name === 'Обществознание'
                    ? '<path d="M42 20h42q13 0 13 13v24Q97 68 84 68v16L66 68H42Z" fill="#dfff49"/><path d="M12 35q0-12 12-12h34q12 0 12 12v28q0 10-12 10H40L24 87V73q-12 0-12-10Z" fill="#fff"/><path d="M24 42h32M24 54h20"/>'
                    : name === 'Русский язык'
                      ? '<path d="M10 20Q30 12 53 27Q76 12 96 20V80Q73 73 53 89Q34 73 10 80Z" fill="white"/><path d="M53 28v60M20 39l22 4M20 51l14 3M64 46l21-5M64 58l16-4"/><path d="M70 18v18l7-6 7 3V16Z" fill="#dfff49"/>'
                      : '<rect x="17" y="12" width="74" height="81" rx="10" fill="white"/><path d="M18 32h72M32 6v14M76 6v14"/><text x="54" y="72" fill="#321551" stroke="none" text-anchor="middle" font-family="Oswald,sans-serif" font-weight="700" font-size="' +
                        (symbol.length > 2 ? 25 : 32) +
                        '">' +
                        esc(symbol) +
                        '</text>';
  return (
    '<svg class="course-art" aria-hidden="true" viewBox="0 0 110 110" style="' +
    style +
    '"><g ' +
    line +
    ' transform="rotate(10 55 55)">' +
    art +
    '</g><path fill="#dfff49" d="M11 1l4 10 10 4-10 4-4 10-3-10-8-4 8-4ZM93 74l4 10 10 4-10 4-4 10-4-10-10-4 10-4Z"/></svg>'
  );
}
export function subjectHeader(cfg) {
  const [, shade, tint] = coursePalette(cfg);
  return (
    '<div class="subject-banner" style="--shade:' +
    shade +
    ';--tint-art:' +
    tint +
    '"><div><b>' +
    esc(cfg.source || cfg.mode) +
    '</b><h1>' +
    esc(cfg.name) +
    '</h1></div>' +
    examArt(cfg.name) +
    btn('exam-config', icon('settings'), '', 'iconbtn') +
    '</div>'
  );
}
export { kinds };
export function quickChecks(list, index) {
  return (
    '<div class="checks">' +
    kinds
      .map((kind, i) => {
        const items = list.filter((r) => r.kind === kind);
        const due = items.filter((r) => !r.done).sort((a, b) => a.date.localeCompare(b.date))[0];
        const done = items.filter((r) => r.done).length;
        return (
          '<div class="check-pair">' +
          btn(
            'exam-plus',
            '<span><small>' +
              caption[i] +
              '</small><strong>' +
              done +
              '<i aria-hidden="true">✓</i></strong><em>' +
              (due ? 'Выполнить · ' + esc(due.title) : '＋ Отметить') +
              '</em></span>',
            index + '|' + i,
            'check-tile',
          ) +
          (due ? btn('exam-choose', 'Выбрать задание', index + '|' + i, 'textbtn') : '') +
          cancelButton(completed(items)[0]) +
          '</div>'
        );
      })
      .join('') +
    '</div>'
  );
}
export function completeExam(n, index, k, date = local().date, choice) {
  const subject = n.exam[index]?.name,
    kind = kinds[k];
  if (!kind || !subject) throw Error('Выберите предмет и вид задания.');
  const items = n.records.filter(
    (r) =>
      r.type === 'task' &&
      r.ege &&
      r.subject === subject &&
      r.kind === kind &&
      (!r.examMode || r.examMode === n.mode),
  );
  const pending = items.filter((r) => !r.done);
  const entry =
    choice === undefined
      ? pending.sort((a, b) => a.date.localeCompare(b.date))[0]
      : pending.find((r) => r.id === choice);
  if (choice && !entry) throw Error('Задание уже изменилось. Выберите его заново.');
  if (entry) {
    finishTask(n, entry, date);
    return entry.title;
  }
  const title = quickTitle(k, date);
  n.records.push({
    type: 'task',
    id: crypto.randomUUID(),
    title,
    subject,
    date,
    kind,
    priority: 'Обычный',
    ege: true,
    body: '',
  });
  finishTask(n, n.records.at(-1), date, true);
  return caption[k];
}
