import { finishTask, cancelButton } from './completion.js';
import { local, add, weekday, label, minute, daily } from './calendar.js';
import { estimate, free, event, hhmm, eventEnded } from './planning.js';
import { dailyMinutes, row, rows, conflicts } from './records.js';
import { esc, btn, stat, section, empty, heading, dateText, fmtMin, save, select, field } from './ui.js';
export function natural(text, d = local().date) {
  const a = text.split(',').map((x) => x.trim()),
    subject = a.length > 1 ? a.shift() : '';
  let title = a.join(', '),
    date = d;
  title = title.replace(
    /(?:,\s*|\s+)(?:(?:к|на)\s+)?(завтра|сегодня|послезавтра|понедельник|вторник|сред|четверг|пятниц|суббот|воскресен)[а-яё]*$/i,
    (_, k) => {
      const t = k.toLowerCase(),
        i = ['воскресен', 'понедельник', 'вторник', 'сред', 'четверг', 'пятниц', 'суббот'].indexOf(t);
      date = add(d, i < 0 ? ['сегодня', 'завтра', 'послезавтра'].indexOf(t) : (i - weekday(d) + 7) % 7 || 7);
      return '';
    },
  );
  return { title, subject, date };
}
const open = (s) => s.records.filter((x) => x.type === 'task' && !x.done);
const rank = { Высокий: 0, Обычный: 1, Низкий: 2 };
export function remaining(s, r) {
  const mins = r.estimate || estimate(s, r).minutes;
  const logged = s.records
    .filter((x) => x.type === 'log' && x.taskId === r.id)
    .reduce((a, r) => a + r.minutes, 0);
  return Math.max(0, Math.ceil(mins - Math.max(logged, (mins * (r.percent || 0)) / 100)));
}
export function distribute(s, start, count, preferred) {
  const list = open(s).sort(
    (a, b) =>
      Number(b.id === preferred) - Number(a.id === preferred) ||
      a.date.localeCompare(b.date) ||
      rank[a.priority] - rank[b.priority],
  );
  const budgets = new Map();
  const end = add(start, count - 1),
    slots = [],
    events = [],
    rest = [];
  for (let d = start; d <= end; d = add(d, 1)) for (const [a, b] of free(s, d)) slots.push({ date: d, a, b });
  for (const r of list) {
    const limit = r.date < start ? end : r.date;
    const planned = s.records
      .filter((x) => x.taskId === r.id && x.type === 'event' && !eventEnded(x) && x.date <= limit)
      .reduce((a, x) => a + x.minutes, 0);
    let length = Math.ceil(remaining(s, r) - planned);
    for (const slot of slots) {
      if (length <= 0 || slot.date > limit) break;
      while (length > 0 && slot.b - slot.a >= Math.min(length, 15)) {
        const budget =
          budgets.get(slot.date) ??
          (s.planning?.limit || 1440) -
            s.records
              .filter((v) => v.type === 'event' && v.date === slot.date && v.kind !== 'Личное')
              .reduce((a, v) => a + v.minutes, 0);
        if (budget < Math.min(length, 15)) break;
        const minutes = Math.min(length, 45, slot.b - slot.a, budget);
        budgets.set(slot.date, budget - minutes);
        events.push(event(r, { date: slot.date, start: hhmm(slot.a), minutes }));
        slot.a += minutes + 10;
        length -= minutes;
      }
    }
    if (length > 0) rest.push(r.title + ' · ' + fmtMin(length));
  }
  return { events, rest };
}
export function replan(c, preferred = '') {
  const s = c.data(),
    clock = local();
  const openIds = new Set(open(s).map((t) => t.id));
  const candidates = s.records.filter(
    (r) =>
      r.type === 'event' &&
      !r.done &&
      r.kind !== 'Личное' &&
      openIds.has(r.taskId) &&
      r.date === clock.date &&
      minute(r.start) * 60 > clock.sec,
  );
  const shadow = { ...s, records: s.records.filter((r) => !candidates.includes(r)) };
  const plan = distribute(shadow, clock.date, 7, preferred);
  const lines = (list) =>
    list
      .map(
        (r) =>
          '<p>' +
          esc(dateText(r.date) + ' · ' + r.start + ' · ' + r.title + ' · ' + fmtMin(r.minutes)) +
          '</p>',
      )
      .join('');
  c.modal(
    'Перестроить план',
    '<label>Что запланировать в первую очередь<select name="planFirst"><option value="">По срокам и приоритету</option>' +
      open(s)
        .map(
          (t) =>
            '<option value="' +
            esc(t.id) +
            '"' +
            (preferred === t.id ? ' selected' : '') +
            '>' +
            esc(t.title) +
            '</option>',
        )
        .join('') +
      '</select></label>' +
      section('Снять с сегодняшнего плана', lines(candidates) || empty('Нет блоков заданий.')) +
      section('Новый план', lines(plan.events) || empty('Нет свободных блоков.')) +
      (plan.rest.length ? section('Не помещается', empty(plan.rest.join(' / '))) : '') +
      (candidates.length || plan.events.length ? save : ''),
    () =>
      c.update((n) => {
        if (s !== c.data()) throw Error('План изменился. Откройте предварительный просмотр ещё раз.');
        const remove = new Set(candidates.map((r) => r.id));
        n.records = n.records.filter((r) => !remove.has(r.id));
        for (const e of plan.events) {
          if (conflicts(n, e)) throw Error('Время уже занято.');
          n.records.push(e);
        }
      }, 'Перестроение плана'),
  );
  document.querySelector('dialog [name=planFirst]').onchange = (e) => replan(c, e.target.value);
}
export function propose(c, days) {
  const s = c.data(),
    d = add(local().date, 1),
    p = distribute(s, d, days);
  c.modal(
    days === 1 ? 'План на завтра' : 'Следующие семь дней',
    empty(
      'Сначала ближайший срок, затем высокий приоритет. Блоки до 45 мин, между ними 10 мин. Учтены дорога, расписание и события. Без оценки берём историю или 45 мин. Сроки не меняются.',
    ) +
      p.events
        .map(
          (x) =>
            '<div class="entry">' +
            dateText(x.date) +
            ' · ' +
            x.start +
            ' · ' +
            esc(x.title) +
            ' · ' +
            fmtMin(x.minutes) +
            '</div>',
        )
        .join('') +
      (p.rest.length ? section('Не помещается', empty(p.rest.join(' / '))) : '') +
      (p.events.length
        ? '<button type="submit" class="primary">Добавить в план</button>'
        : empty('Нет новых блоков для добавления.')),
    () =>
      c.update(
        (n) => {
          if (s !== c.data()) throw Error('Постройте план заново.');
          for (const e of p.events) {
            if (conflicts(n, e)) throw Error('Время уже занято');
            n.records.push(e);
          }
        },
        'План на ' + days + ' дн.',
      ),
  );
}
export function board(list) {
  return (
    '<div class="lanes">' +
    ['К выполнению', 'В работе', 'Готово']
      .map((name, i) =>
        section(
          name,
          list
            .filter((v) => (v.done ? 2 : v.percent || v.steps?.some((t) => t.done) ? 1 : 0) === i)
            .map(
              (v) =>
                row(v) +
                (i === 2 ? cancelButton(v) : btn('stage', i ? 'Завершить' : 'Начать', v.id, 'textbtn')),
            )
            .join('') || empty('Пусто'),
        ),
      )
      .join('') +
    '</div>'
  );
}
export function bulk(c) {
  const items = open(c.data());
  c.modal(
    'Изменить несколько задач',
    items
      .map(
        (r) =>
          '<label class="check"><input type="checkbox" name="task" value="' +
          esc(r.id) +
          '">' +
          esc(r.title) +
          ' · ' +
          dateText(r.date) +
          '</label>',
      )
      .join('') +
      select('op', 'Действие', ['Перенести', 'Завершить', 'Высокий', 'Низкий', 'Обычный'], 'Перенести') +
      field('date', 'Новый срок', 'date', add(local().date, 1), 'required') +
      save,
    (f) => {
      const ids = f.getAll('task'),
        op = f.get('op');
      if (!ids.length) throw Error('Выберите задачу.');
      return c.update(
        (s) =>
          s.records
            .filter((r) => ids.includes(r.id))
            .forEach((r) => {
              if (op === 'Перенести') r.date = f.get('date');
              else if (op === 'Завершить') finishTask(s, r);
              else r.priority = op;
            }),
        'Групповая правка',
      );
    },
  );
}
const sum = (a, f) => a.reduce((n, x) => n + f(x), 0);
export function widgets(s, c) {
  const windows = free(s, c.date, c),
    day = dailyMinutes(s, c.date),
    tasks = open(s).filter((r) => r.date <= c.date);
  return {
    windows: section(
      'Свободное время',
      empty(windows.map(([a, b]) => hhmm(a) + '–' + hhmm(b)).join(' · ') || 'На сегодня свободных окон нет'),
      btn('propose', 'На завтра', '1', 'textbtn'),
    ),
    agenda: section(
      'События',
      rows(
        s.records
          .filter((r) => r.date === c.date && r.type === 'event')
          .sort((a, b) => a.start.localeCompare(b.start)),
        'Событий на сегодня нет',
      ),
      btn('create', 'Добавить', 'event', 'textbtn'),
    ),
    load: section(
      'Нагрузка сегодня',
      '<div class="numbers">' +
        stat('В плане', fmtMin(day.planned)) +
        stat('По таймеру и записям', fmtMin(day.actual)) +
        stat('Остаток задач', fmtMin(sum(tasks, (x) => remaining(s, x)))) +
        '</div>',
    ),
    countdown: section(
      'Ближайшие экзамены',
      s.exam
        .filter((v) => v.date >= c.date)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((v) => btn('exam-sub', esc(v.name) + ' · ' + dateText(v.date), s.exam.indexOf(v), 'entry'))
        .join('') || empty('Нет назначенных дат'),
    ),
  };
}
export function report(s, d, monthly, chart) {
  const start = monthly ? d.slice(0, 8) + '01' : add(d, -((weekday(d) + 6) % 7)),
    dates = [];
  for (let x = start; monthly ? x.slice(0, 7) === start.slice(0, 7) : dates.length < 7; x = add(x, 1))
    dates.push(x);
  const through = local().date;
  const a = s.records.filter((v) => dates.includes(v.date) && v.date <= through),
    logs = a.filter((x) => x.type === 'log'),
    grades = a.filter((x) => x.type === 'grade'),
    goals = s.records.filter((x) => x.type === 'goal');
  const series = dates.map((k) => ({ label: dateText(k), ...dailyMinutes(s, k, through), date: k }));
  const complete = s.records.filter(
      (x) => x.type === 'task' && x.done && dates.includes(x.finished) && x.finished <= through,
    ),
    today = through;
  const available = sum(dates, (x) => sum(free(s, x), ([a, b]) => b - a)),
    work = sum(
      open(s).filter((r) => r.date <= dates.at(-1)),
      (r) => remaining(s, r),
    );
  return (
    section(
      monthly ? 'Отчёт за месяц' : 'Отчёт за неделю',
      '<div class="numbers">' +
        stat('Задачи', complete.length) +
        stat('Закрыто с опозданием', complete.filter((r) => r.finished > r.date).length) +
        stat('Цели за всё время', goals.filter((x) => x.done).length + ' / ' + goals.length) +
        '</div>' +
        empty(
          grades.length
            ? 'Средняя оценка по записям · ' + (sum(grades, (v) => v.score) / grades.length).toFixed(2)
            : 'Оценок за период нет',
        ),
    ) +
    section(
      'Плановая нагрузка',
      chart(
        series.map((x) => ({ ...x, value: x.planned, info: x.label + ' · ' + fmtMin(x.planned) })),
        Math.max(...series.map((x) => x.planned)),
        'Занятия и события',
      ),
    ) +
    section(
      'Календарь активности',
      '<div class="heat">' +
        series
          .map((x) => btn('activity-day', Number(x.date.slice(-2)), x.date, x.actual ? 'selected' : ''))
          .join('') +
        '</div>' +
        empty('Цветом отмечены дни с записями времени. Нажмите на дату для подробностей.'),
    ) +
    section(
      'Время по предметам',
      [...new Set(logs.map((x) => x.subject))]
        .map(
          (k) =>
            '<div class="entry">' +
            esc(k || 'Без предмета') +
            '<b>' +
            fmtMin(
              sum(
                logs.filter((x) => x.subject === k),
                (x) => x.minutes,
              ),
            ) +
            '</b></div>',
        )
        .join('') || empty('Нет записей за период'),
    ) +
    (dates.at(-1) >= today
      ? section(
          'Прогноз',
          empty(
            'На открытые задачи до конца периода нужно около ' +
              fmtMin(work) +
              '. Свободно ' +
              fmtMin(available) +
              '. Расчёт по оценкам или истории, без оценки — 45 мин. Свободное время не включает уже запланированные блоки.',
          ),
        )
      : '')
  );
}
export function alerts(s) {
  const d = local().date,
    items = open(s)
      .filter((r) => r.date <= add(d, 1))
      .sort((a, b) => a.date.localeCompare(b.date));
  const hits = s.records.filter((r) => r.type === 'event' && r.date >= d && conflicts(s, r));
  return (
    heading('Уведомления', 'Ближайшие сроки и пересечения') +
    section('Конфликты', rows(hits, 'Пересечений с занятиями нет')) +
    section(
      'До завтра включительно',
      rows(items, 'Срочных задач нет'),
      items.length ? btn('bulk', 'Перенести') : '',
    ) +
    section(
      'Напоминания',
      empty('В браузере работают при открытом приложении.'),
      btn('tab', 'Настроить', 'settings'),
    )
  );
}
