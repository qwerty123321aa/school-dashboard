import { add, local, minute, daily, weekday, days } from './calendar.js';
import { free, hhmm } from './planning.js';
import { conflicts, rows } from './records.js';
import { btn, esc, heading, icon, section, field, save, dateText, tabs, fmtMin, empty } from './ui.js';

export function available(s, d, length, clock = local()) {
  const ranges = free(s, d, clock).filter(([a, b]) => b - a >= length);
  const options = ranges.flatMap(([a, b]) =>
    [a, Math.floor((a + b - length) / 2 / 5) * 5, b - length].filter((x) => x >= a && x + length <= b),
  );
  return [...new Set([...ranges.map((x) => x[0]), ...options])]
    .slice(0, 4)
    .sort((a, b) => a - b)
    .map(hhmm);
}
function agenda(s, d) {
  const appointments = s.records.filter((x) => x.date === d && x.type === 'event');
  const lessonRows = daily(s, d).entries.map((l) => ({
    a: l.start,
    html:
      '<div class="page-item school-item"><time>' +
      l.start +
      '</time><span><b>' +
      esc(l.name) +
      '</b><small>До ' +
      l.end +
      (l.room ? ' · каб. ' + esc(l.room) : '') +
      '</small></span></div>',
  }));
  const personal = appointments.map((x) => ({
    a: x.start,
    html:
      '<div class="page-item ' +
      (x.done ? 'checked-item' : '') +
      '">' +
      btn(
        'record',
        '<time>' +
          x.start +
          '</time><span><b>' +
          esc(x.title) +
          '</b><small>До ' +
          hhmm(minute(x.start) + x.minutes) +
          ' · ' +
          esc(x.kind) +
          (x.priority === 'Высокий' ? ' · Важно' : '') +
          '</small></span>',
        x.id,
        'page-content',
      ) +
      '<button type="button" class="journal-check" data-act="journal-check" data-x="' +
      esc(x.id) +
      '" aria-label="Готово · ' +
      esc(x.title) +
      '" aria-pressed="' +
      !!x.done +
      '">' +
      (x.done ? '✓' : '') +
      '</button></div>',
  }));
  const sorted = [...lessonRows, ...personal].sort((a, b) => a.a.localeCompare(b.a));
  return sorted.length
    ? '<div class="page-list">' + sorted.map((x) => x.html).join('') + '</div>'
    : empty('Записей пока нет. Можно добавить первое дело.');
}
export function journal(c, view) {
  const d = c.date(),
    s = c.data(),
    today = local().date,
    first = add(d, -((weekday(d) + 6) % 7)),
    week = view === 'Неделя';
  const selected = s.records.filter((x) => x.date === d),
    events = selected.filter((x) => x.type === 'event');
  const minutes = events.reduce((a, x) => a + x.minutes, 0);
  const tasks = selected.filter((x) => x.type === 'task' && !x.done);
  const note = selected.find((x) => x.type === 'note' && x.category === 'Ежедневник');
  const freeTime = free(s, d);
  return (
    heading(
      'Ежедневник',
      week ? 'Моя неделя' : days[weekday(d)] + ' · ' + dateText(d),
      btn('journal-add', icon('plus') + ' Дело', '', 'add'),
    ) +
    '<div class="quick journal-links">' +
    btn('tab', 'План недели', 'board') +
    btn('tab', 'Перенос на шкале', 'drag') +
    btn('availability', 'Часы дня') +
    '</div>' +
    tabs(
      'plan-view',
      [
        ['День', 'День'],
        ['Неделя', 'Неделя'],
      ],
      view,
    ) +
    '<div class="week-step">' +
    btn('journal-step', '‹', week ? -7 : -1) +
    '<input type="date" id="date" aria-label="Дата ежедневника" min="1900-01-01" max="2299-12-31" value="' +
    d +
    '">' +
    btn('journal-step', '›', week ? 7 : 1) +
    '</div>' +
    (d !== today ? btn('pick-date', 'Сегодня', today, 'textbtn') : '') +
    (week
      ? Array.from({ length: 7 }, (_, i) => {
          const a = add(first, i);
          return section(
            days[weekday(a)] + ' · ' + dateText(a),
            agenda(s, a),
            btn('journal-day', 'Открыть', a, 'textbtn'),
          );
        }).join('')
      : '<div class="journal-summary"><strong>Дела · ' +
        events.filter((x) => x.done).length +
        ' из ' +
        events.length +
        '</strong><span>В плане ' +
        fmtMin(minutes) +
        '</span></div>' +
        '<div class="journal-help"><b>Свободное время</b><div class="quick">' +
        (freeTime.length
          ? freeTime.map(([a, b]) => btn('journal-add', hhmm(a) + ' – ' + hhmm(b), hhmm(a))).join('')
          : '<small>Нет свободных окон в заданных часах.</small>') +
        '</div>' +
        btn('journal-add', 'Подобрать время для дела', '', 'textbtn') +
        '</div>' +
        section('Планы на день', agenda(s, d), btn('create', 'Подробно ＋', 'event', 'textbtn')) +
        section(
          'Заметка дня',
          btn('journal-note', esc(note?.body || 'Что важно не забыть?'), '', 'journal-memo'),
        ) +
        (tasks.length ? section('Сдать в этот день', rows(tasks, '')) : ''))
  );
}
export function quickEvent(c, at) {
  const s = c.data(),
    d = c.date(),
    window = free(s, d).find(([a]) => hhmm(a) === at);
  const duration = window ? Math.min(window[1] - window[0], 30) : 30;
  c.modal(
    'Личное дело',
    field(
      'title',
      'Что запланировать',
      'text',
      '',
      'required maxlength="180" placeholder="Например, тренировка"',
    ) +
      field('date', 'День', 'date', d, 'required min="1900-01-01" max="2299-12-31"') +
      '<div class="grid2">' +
      field('start', 'Начало', 'time', at || available(s, d, duration)[0] || '', 'required') +
      field('minutes', 'Минуты', 'number', duration, 'required min="1" max="1440"') +
      '</div>' +
      '<div id="advice"></div><label class="check"><input type="checkbox" name="important">Важное дело</label>' +
      '<label>Заметка<textarea name="body" maxlength="12000" rows="2"></textarea></label>' +
      save,
    (f) => {
      const item = {
        type: 'event',
        id: crypto.randomUUID(),
        date: f.get('date'),
        start: f.get('start'),
        minutes: Number(f.get('minutes')),
        title: f.get('title').trim(),
        body: f.get('body').trim(),
        kind: 'Личное',
        priority: f.has('important') ? 'Высокий' : 'Обычный',
        subject: '',
        done: false,
      };
      if (!item.title) throw Error('Введите название дела.');
      if (minute(item.start) + item.minutes > 1440) throw Error('Дело выходит за границу дня.');
      const overlap = conflicts(c.data(), item);
      if (overlap)
        throw Error('В это время уже запланировано «' + overlap.title + '». Выберите другое время.');
      return c
        .update((n) => n.records.push(item), 'Ежедневник · ' + item.title)
        .then(() => {
          if (item.date !== d) c.setDate(item.date);
        });
    },
  );
  const form = document.querySelector('#sheet form'),
    area = form.querySelector('#advice'),
    f = form.elements;
  function suggest() {
    if (!f.date.value || !f.minutes.checkValidity()) {
      area.replaceChildren();
      return;
    }
    const minutes = +f.minutes.value,
      slots = available(c.data(), f.date.value, minutes);
    area.innerHTML =
      '<small>' +
      (slots.length
        ? 'Подойдёт по расписанию с учётом дороги'
        : 'В заданных часах нет подходящего окна. Время можно указать вручную.') +
      '</small><div class="quick">' +
      slots
        .map(
          (start) =>
            '<button type="button" data-at="' +
            start +
            '">' +
            start +
            ' – ' +
            hhmm(minute(start) + minutes) +
            '</button>',
        )
        .join('') +
      '</div>';
    for (const b of area.querySelectorAll('button')) {
      b.classList.toggle('selected', b.dataset.at === f.start.value);
      b.onclick = () => {
        f.start.value = b.dataset.at;
        suggest();
      };
    }
  }
  f.date.oninput = f.minutes.oninput = f.start.oninput = suggest;
  suggest();
}
export function journalNote(c) {
  const date = c.date(),
    old = c.data().records.find((r) => r.type === 'note' && r.date === date && r.category === 'Ежедневник');
  c.modal(
    'Заметка · ' + dateText(date),
    '<label>Запись дня<textarea name="body" rows="7" maxlength="12000">' +
      esc(old?.body) +
      '</textarea></label><p class="hint">Запись также появится в заметках. Чтобы убрать её, сохраните пустое поле.</p>' +
      save,
    (f) =>
      c.update((n) => {
        const body = f.get('body').trim();
        if (old) {
          if (body) n.records.find((r) => r.id === old.id).body = body;
          else n.records = n.records.filter((r) => r.id !== old.id);
        } else if (body)
          n.records.push({
            type: 'note',
            title: 'Заметка · ' + dateText(date),
            body,
            date,
            id: crypto.randomUUID(),
            category: 'Ежедневник',
            star: false,
            subject: '',
          });
      }, 'Заметка дня'),
  );
}
