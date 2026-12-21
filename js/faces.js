import { esc, btn, icon } from './ui.js';
import { minute, label } from './calendar.js';
import { subjectBadge } from './subject-icons.js';

export const faces = ['Классика', 'Стекло', 'Табло', 'Ежедневник', 'Мозаика', 'Шкала', 'ЕГЭLAND'];
export const clocks = [
  'Кольцо',
  'Полоса',
  'Цифры',
  'Перекидной',
  'Обводка',
  'Крупные цифры',
  'Шкала',
  'По дизайну',
];
const recommended = [0, 0, 3, 4, 5, 6, 5];
export const faceOf = (look) => Math.max(0, faces.indexOf(look?.cards));
export function clockOf(look) {
  const choice = clocks.indexOf(look?.clock);
  return choice < 0 || choice === 7 ? recommended[faceOf(look)] : choice;
}

const wave =
  '<svg aria-hidden="true" class="sd-wave" viewBox="0 0 380 160" fill="none">' +
  Array.from({ length: 26 }, (_, j) => {
    const i = j * 1.3;
    return (
      '<path d="M-10 ' +
      (34 + i * 2.35) +
      ' C125 ' +
      (180 - i * 5.2) +
      ' 185 ' +
      (15 + i * 5.4) +
      ' 400 ' +
      (65 - i * 2.7) +
      '" stroke="currentColor" opacity="' +
      (0.15 + i * 0.009) +
      '" stroke-width=".8"/>'
    );
  }).join('') +
  '</svg>';
const flower =
  '<svg class="sd-flower" aria-hidden="true" viewBox="0 0 140 140" fill="none" stroke="currentColor" stroke-width="3.1">' +
  Array.from(
    { length: 12 },
    (_, i) => '<ellipse cx="70" cy="70" rx="64" ry="25" transform="rotate(' + 15 * i + ' 70 70)"/>',
  ).join('') +
  '</svg>';
const mark =
  '<svg class="sd-mark" aria-hidden="true" viewBox="0 0 165 80" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M120 7C75-6 -6 15 4 46S153 90 161 39C166 5 78 1 43 14M137 10C98-3 6 6 8 37"/></svg>';
const dial =
  '<svg aria-hidden="true" viewBox="0 0 160 160" fill="none"><circle cx="80" cy="80" r="73" stroke="currentColor" opacity=".19" stroke-width="6"/><circle class="sd-arc" cx="80" cy="80" r="73" stroke="currentColor" stroke-width="6" stroke-linecap="round" pathLength="100" stroke-dasharray="100" transform="rotate(-90 80 80)"/><circle cx="80" cy="80" r="63" stroke="currentColor" stroke-width="4" opacity=".46" pathLength="120" stroke-dasharray=".36 1.64"/></svg>';

export function timerMarkup(type, caption, start = '', end = '', sample = false) {
  return (
    '<div class="sd-watch t' +
    type +
    '">' +
    (type === 0 ? dial : '') +
    '<div class="sd-value"><strong ' +
    (sample ? '' : 'id="count"') +
    ' role="timer"></strong>' +
    (type === 4 ? mark : '') +
    '</div><small>' +
    esc(caption) +
    '</small>' +
    (type === 1 || type === 6 ? '<div class="sd-rule"></div>' : '') +
    (type === 6
      ? '<div class="sd-flex sd-ends"><span>' + esc(start) + '</span><span>' + esc(end) + '</span></div>'
      : '') +
    '</div>'
  );
}

// Each tile is updated only when its digit changes. The value comes from the school's clock.
export function paintTime(el, value, part) {
  const watch = el.closest('.sd-watch');
  if (!watch) {
    el.textContent = value;
    return;
  }
  const text = String(value).replace(/^(\d):(?=\d\d$)/, '0$1:');
  watch.classList.toggle('long-time', text.length > 5);
  watch.style.setProperty('--elapsed', 100 * part + '%');
  const arc = watch.querySelector('.sd-arc');
  if (arc) arc.style.strokeDashoffset = 100 * part;
  if (el.textContent === text) return;
  if (watch.classList.contains('t3')) {
    if (el.children.length !== text.length)
      el.replaceChildren(...Array.from(text, (x) => document.createElement(x === ':' ? 'em' : 'span')));
    [...el.children].forEach((tile, i) => {
      if (tile.textContent === text[i]) return;
      const digit = document.createElement('b');
      digit.textContent = text[i];
      tile.replaceChildren(digit);
    });
  } else if (watch.classList.contains('t6')) {
    el.innerHTML = esc(text).replaceAll(':', '<em>:</em>');
  } else el.textContent = text;
}

const span = (a, b) => a + ' – ' + b;
const pair = (a, b, cls = '') =>
  '<div class="sd-flex ' + cls + '"><span>' + a + '</span><span>' + b + '</span></div>';
const title = (name) =>
  '<div class="sd-title' + (name.length > 11 ? ' multiline' : '') + '">' + esc(name) + '</div>';
const live = (t) => '<div class="sd-status">' + esc(t) + '</div>';
const panel = (html, cls) => '<div class="sd-panel ' + cls + '">' + html + '</div>';
const unit = (s) => (['Вуз', 'Колледж'].includes(s.level) ? 'Пара' : 'Урок');
const room = (v) => (v.room ? 'каб. ' + esc(v.room) : '');
const gap = (s) => (s.active && s.next ? minute(s.next.start) - minute(s.active.end) : 0);
export function lessonFace(data, s, sample = false) {
  const v = s.active,
    f = faceOf(data.look),
    clock = clockOf(data.look);
  const until = s.until !== null;
  const caption = v ? 'До звонка' : s.kind === 'break' ? 'До конца перемены' : 'До начала';
  const period = v
    ? span(v.start, v.end)
    : s.kind === 'before'
      ? 'Начало в ' + s.first.start
      : s.kind === 'break'
        ? span(s.previous.end, s.next.start)
        : '';
  const labelText = v
    ? v.slot
      ? unit(data) + ' ' + v.slot
      : 'Утреннее занятие'
    : s.kind === 'break'
      ? 'Перемена'
      : 'До занятий';
  const name =
    v?.name ??
    {
      break: 'Перемена',
      before: 'До занятий',
      off: 'Выходной',
      done: 'Занятия закончились',
      holiday: s.holiday?.name || 'Каникулы',
    }[s.kind];
  const meta = [v ? labelText : '', v && room(v)].filter(Boolean).join(' · ');
  const pause = gap(s) > 0 ? 'Перемена ' + gap(s) + ' мин' : '';
  const watch = until
    ? timerMarkup(
        clock,
        caption,
        v?.start || s.previous?.end || '00:00',
        s.active?.end || s.next?.start,
        sample,
      )
    : '';
  const details = title(name);
  if (!until) {
    const note =
      s.kind === 'done'
        ? 'Последний звонок в ' + s.last.end
        : s.kind === 'holiday'
          ? 'До ' + label(s.holiday.to, { day: 'numeric', month: 'long' }) + ' включительно'
          : 'Сегодня занятий нет';
    const extra = ['', 'sd-glass', 'sd-board', 'sd-paper', 'sd-subject', 'sd-idle-track', 'sd-land'][f];
    return panel(
      (f === 1 ? wave : f === 4 ? flower : '') + details + '<div>' + esc(note) + '</div>',
      'sd-idle ' + extra,
    );
  }
  const bottom = pause ? pair(icon('bell') + 'Перемена', v.end + ' · ' + gap(s) + ' мин', 'sd-pause') : '';
  const head =
    '<div class="sd-info">' +
    (v ? live('Сейчас') : '') +
    details +
    (meta ? '<div>' + meta + '</div>' : '') +
    '<div>' +
    period +
    '</div></div>';
  switch (f) {
    case 1:
      return panel(wave + '<div class="sd-split">' + head + watch + '</div>' + bottom, 'sd-glass');
    case 2:
      return panel(
        details +
          pair(meta, period, 'sd-meta') +
          watch +
          (pause ? '<div class="sd-after">' + pause + '</div>' : ''),
        'sd-board',
      );
    case 3:
      return panel(
        pair(v ? labelText : 'Сегодня', v && v.room ? 'Кабинет ' + esc(v.room) : '', 'sd-print') +
          details +
          '<div class="sd-split"><b>' +
          period +
          '</b>' +
          watch +
          '</div>' +
          bottom,
        'sd-paper',
      );
    case 4:
      return (
        '<div class="sd-tiles">' +
        panel(
          flower + '<b>' + [v ? labelText : '', period].filter(Boolean).join(' · ') + '</b>' + details,
          'sd-subject',
        ) +
        panel(watch + (pause ? '<small>' + pause + '</small>' : ''), 'sd-yellow') +
        (v?.room
          ? panel(
              'Кабинет<strong class="' +
                (v.room.length > 3 ? 'room-long' : '') +
                '">' +
                esc(v.room) +
                '</strong>',
              'sd-room',
            )
          : '') +
        '</div>'
      );
    case 5:
      return (
        '<div class="sd-track">' +
        pair(live(caption), v ? labelText : '', 'sd-meta') +
        watch +
        (clock === 6 ? '' : pair(period, '', 'sd-period')) +
        '</div>'
      );
    case 6:
      return panel(
        '<div class="land-stage">' +
          '<div class="land-tag">' +
          (v ? meta : 'Сегодня') +
          '</div>' +
          details +
          '<div class="land-time">' +
          period +
          '</div></div>' +
          watch +
          (pause ? '<div class="land-gap">' + icon('bell') + pause + '</div>' : ''),
        'sd-land',
      );
    default:
      return panel('<div class="sd-split">' + head + watch + '</div>' + bottom, 'sd-classic');
  }
}

function upcoming(data, s, c, future) {
  const f = faceOf(data.look);
  const next = s.entries.filter((x) => minute(x.start) * 60 > c.sec);
  const row = (time, name, where = '', extra = '', img = '') =>
    '<div class="sd-row ' +
    extra +
    '"><time>' +
    time +
    '</time>' +
    img +
    '<b>' +
    esc(name) +
    '</b><small>' +
    where +
    '</small></div>';
  const preview = next
    .slice(0, 3)
    .map((v) => row(v.start, v.name, room(v), '', f === 5 ? '' : subjectBadge(v.name, data)))
    .join('');
  const later = future
    ? '<div class="sd-later"><small>Далее · ' +
      label(future.date, { weekday: 'short', day: 'numeric', month: 'long' }) +
      '</small>' +
      row(future.entry.start, future.entry.name, room(future.entry)) +
      '</div>'
    : '';
  const link = btn('open-today', 'Все занятия ' + icon('arrow'), '', 'sd-all');
  if (f === 5 && s.until !== null) {
    const now = s.active
      ? row(c.time, s.active.name, room(s.active), 'sd-current')
      : row(c.time, s.kind === 'break' ? 'Перемена' : 'До занятий', '', 'sd-current');
    const pause = gap(s) > 0 ? row(s.active.end, 'Перемена · ' + gap(s) + ' мин', '', 'sd-gap') : '';
    return (
      '<div class="sd-axis">' +
      now +
      pause +
      preview +
      '</div>' +
      pair(link, s.last ? 'До ' + s.last.end : '', 'sd-end') +
      (later ? panel(later, 'sd-later-box') : '')
    );
  }
  if (!preview) return later ? panel(later, 'sd-later-box') : '';
  const heading = pair('<strong>Дальше</strong>', link, 'sd-heading');
  return f === 3
    ? panel(
        heading +
          preview +
          (next.length > 3
            ? btn('open-today', 'Ещё ' + (next.length - 3) + ' ' + icon('arrow'), '', 'sd-all sd-tail')
            : ''),
        'sd-paper-list',
      )
    : heading + panel(preview, 'sd-rows');
}
function progressFace(s) {
  if (!s.total) return '';
  const points = s.entries
    .filter((v) => v.slot)
    .map(
      (v, index) =>
        '<i class="' + (v === s.active ? 'in-class' : index < s.completed ? 'finished' : '') + '"></i>',
    )
    .join('');
  return panel(
    pair('<strong>Учебный день</strong>', '<span id="percent"></span> · до ' + s.last.end) +
      '<div class="sd-segments">' +
      points +
      '</div>' +
      pair(
        'Пройдено ' + s.completed + ' · осталось ' + (s.total - s.completed),
        '<span id="remaining"></span>',
        'sd-foot',
      ),
    'sd-day',
  );
}
export function designDashboard(data, c, s, homeCards, future, order) {
  const f = faceOf(data.look);
  if (!f) return;
  homeCards.lesson = lessonFace(data, s);
  homeCards.progress = progressFace(s);
  if (!data.hidden.includes('lesson')) {
    const visible = order.filter((k) => !data.hidden.includes(k) && homeCards[k]);
    const afterDay = f !== 5 && visible[visible.indexOf('lesson') + 1] === 'progress';
    const key = afterDay ? 'progress' : 'lesson';
    homeCards[key] += '<div class="sd-next">' + upcoming(data, s, c, future) + '</div>';
  }
}
