import { finishTask, cancelButton } from './completion.js';
import { fileRead, fileField } from './library.js';
import { local, daily, minute, add } from './calendar.js';
import { activity, subjects, priorities, planKinds } from './model.js';
import { btn, esc, field, select, options, save, empty, dateText, fmtMin } from './ui.js';
export const titles = {
  task: 'Задание',
  note: 'Заметка',
  grade: 'Оценка',
  mock: 'Пробник',
  event: 'Событие',
  goal: 'Цель',
  log: 'Время учёбы',
};
export function allSubjects(s) {
  return [
    ...new Set([
      ...subjects,
      ...Object.values(s.overrides)
        .flat()
        .filter(Boolean)
        .map((x) => x.name),
      ...(s.second?.week.flat() || []).filter(Boolean).map((x) => x.name),
      ...s.week
        .flat()
        .filter(Boolean)
        .map((x) => x.name),
      ...s.records.map((x) => x.subject).filter(Boolean),
    ]),
  ].sort();
}
export function row(r) {
  if (r.type === 'task') {
    const late = !r.done && r.date < local().date;
    const meta = [r.kind, r.tags, !r.done && r.percent ? r.percent + '%' : ''].filter(Boolean).join(' · ');
    const when =
      (r.done ? 'Выполнено · ' : late ? 'Просрочено · ' : '') + dateText(r.done ? r.finished : r.date);
    return btn(
      'record',
      '<span><span class="task-meta"><b>' +
        esc(r.subject) +
        '</b><time>' +
        esc(when) +
        '</time></span>' +
        '<strong>' +
        esc(r.title) +
        '</strong><small>' +
        esc(meta) +
        (r.priority === 'Высокий' && !r.done ? ' · Высокий приоритет' : '') +
        '</small></span><b>' +
        (r.done ? '✓' : '›') +
        '</b>',
      r.id,
      'entry land-task' + (late ? ' late' : '') + (r.done ? ' finished' : ''),
    );
  }
  const secondary = [
    r.subject,
    r.type === 'event'
      ? r.start + ' · ' + fmtMin(r.minutes)
      : r.type === 'note'
        ? r.category
        : r.type === 'log'
          ? fmtMin(r.minutes)
          : '',
    dateText(r.date),
  ]
    .filter(Boolean)
    .join(' · ');
  const tag =
    r.type === 'mock' || r.type === 'grade'
      ? r.score
      : r.star
        ? '★'
        : r.done
          ? '✓'
          : r.priority === 'Высокий'
            ? '↑'
            : '›';
  return btn(
    'record',
    '<span><strong>' +
      esc(r.title) +
      '</strong><small>' +
      esc(secondary) +
      '</small></span><b>' +
      esc(tag) +
      '</b>',
    r.id,
    'entry ' + (r.done ? 'finished' : ''),
  );
}
export const rows = (list, msg) =>
  list.length
    ? '<div class="entries">' +
      list
        .map((r) =>
          r.type === 'task' && r.done
            ? '<div class="done-row">' + row(r) + cancelButton(r) + '</div>'
            : row(r),
        )
        .join('') +
      '</div>'
    : empty(msg);
export function conflicts(s, r) {
  const blocks = [
    ...daily(s, r.date).entries.map((x) => ({ title: x.name, a: minute(x.start), b: minute(x.end) })),
    ...s.records
      .filter((x) => x.type === 'event' && x.date === r.date && x.id !== r.id)
      .map((x) => ({ title: x.title, a: minute(x.start), b: minute(x.start) + x.minutes })),
  ];
  return blocks.find((x) => minute(r.start) < x.b && minute(r.start) + r.minutes > x.a);
}
export function editor(ctx, type, id = '', preset = {}) {
  const s = ctx.data(),
    old = s.records.find((r) => r.id === id);
  const r = old ?? {
    title: '',
    subject: '',
    body: '',
    date: ctx.date(),
    kind: type === 'event' ? 'Учёба' : activity[0],
    priority: priorities[0],
    minutes: 45,
    start: '16:00',
    ...preset,
  };
  const subj =
    '<label>Предмет<input maxlength="70" name="subject" list="subject-list" value="' +
    esc(r.subject) +
    '" ' +
    (['grade', 'task'].includes(type) ? 'required' : '') +
    '><datalist id="subject-list">' +
    options(allSubjects(s), '') +
    '</datalist></label>';
  let fields = '';
  if (!['mock', 'grade', 'log'].includes(type))
    fields += field('title', 'Название', 'text', r.title, 'required maxlength="180"');
  fields += field(
    'date',
    ['task', 'goal'].includes(type) ? 'Срок' : 'Дата',
    'date',
    r.date,
    'required min="1900-01-01" max="2299-12-31"',
  );
  if (type === 'task' && r.done)
    fields +=
      '<p class="hint">Выполнено ' +
      dateText(r.finished) +
      (r.finished > r.date ? ' · с опозданием' : ' · в срок') +
      '</p>';
  if (type !== 'goal')
    fields +=
      (r.ege && type === 'task') || type === 'mock'
        ? select(
            'subject',
            'Предмет экзамена',
            [...new Set([...subjects, r.subject].filter(Boolean))],
            r.subject,
          )
        : subj;
  if (type === 'task')
    fields +=
      select('kind', 'Вид задания', [...new Set([...activity, ...s.categories, r.kind])], r.kind) +
      select('priority', 'Приоритет', priorities, r.priority) +
      '<label class="check"><input type="checkbox" name="ege" ' +
      (r.ege ? 'checked' : '') +
      '>Подготовка к экзамену</label><label class="check"><input type="checkbox" name="done" ' +
      (r.done ? 'checked' : '') +
      '>Выполнено / просмотрено</label>';
  if (type === 'event')
    fields +=
      select('kind', 'Вид события', planKinds, r.kind) +
      select('priority', 'Приоритет', priorities, r.priority) +
      field('start', 'Начало', 'time', r.start, 'required') +
      field('minutes', 'Длительность, мин', 'number', r.minutes, 'required min="1" max="1440"');
  if (type === 'note')
    fields +=
      field('category', 'Категория', 'text', r.category, 'maxlength="80"') +
      '<label class="check"><input name="star" type="checkbox" ' +
      (r.star ? 'checked' : '') +
      '>В избранное</label>';
  if (type === 'grade' || type === 'mock')
    fields += field(
      'score',
      type === 'grade' ? 'Оценка от 1 до 5' : 'Результат пробника',
      'number',
      r.score ?? '',
      'required min="' +
        (type === 'grade' || r.subject === 'Базовая математика' ? 1 : 0) +
        '" max="' +
        (type === 'grade' ? 5 : [...s.exam, ...s.archived].find((x) => x.name === r.subject)?.max || 100) +
        '"',
    );
  if (type === 'goal')
    fields +=
      '<label class="check"><input name="done" type="checkbox" ' +
      (r.done ? 'checked' : '') +
      '>Цель достигнута</label>';
  if (type === 'log')
    fields +=
      field(
        'minutes',
        'Фактически занимался, мин',
        'number',
        Math.round(r.minutes),
        'required min="' + (old && old.minutes < 0.5 ? 0 : 1) + '" max="1440" step="1"',
      ) +
      '<label class="check"><input type="checkbox" name="ege" ' +
      (r.ege ? 'checked' : '') +
      '>Подготовка к экзамену</label>';
  fields +=
    '<label>' +
    ({ note: 'Текст', grade: 'Комментарий' }[type] || 'Описание') +
    '<textarea name="body" maxlength="12000" rows="3">' +
    esc(r.body) +
    '</textarea></label>';
  if (type === 'task') {
    fields += field('estimate', 'Оценка времени, мин', 'number', r.estimate || '', 'min="1" max="600"');
    if (old) fields += btn('task-plan', 'Шаги, время и фокус', id, 'primary');
  }
  if (type === 'task') {
    fields +=
      field('percent', 'Готовность, %', 'number', r.done ? 100 : r.percent || 0, 'min="0" max="100"') +
      field('tags', 'Теги', 'text', r.tags, 'maxlength="300"') +
      field('custom', 'Новая категория', 'text', '', 'maxlength="70"') +
      fileField(r);
    if (!old)
      fields +=
        select('repeat', 'Повтор', ['Ежедневно', 'Еженедельно'], 'Еженедельно') +
        field('copies', 'Всего повторений', 'number', 1, 'required min="1" max="365"');
  }
  if (type === 'event' && !old)
    fields += field(
      'weeks',
      'Повторять еженедельно, всего занятий',
      'number',
      1,
      'required min="1" max="52"',
    );
  if (old && type === 'mock') fields += btn('mock-error', 'Записать ошибку пробника', id);
  if (old && type === 'task' && r.ege) fields += btn('task-review', 'Повторить тему позже', id);
  if (old) fields += btn('erase', 'Удалить запись', id, 'danger');
  ctx.modal(titles[type], fields + save, async (f) => {
    const item = {
      ...old,
      id: old?.id ?? crypto.randomUUID(),
      type,
      title: f.get('title')?.trim() || titles[type],
      subject: (f.get('subject') || '').trim(),
      date: f.get('date'),
      body: f.get('body').trim(),
    };
    if (type === 'grade' || type === 'mock') {
      item.score = Number(f.get('score'));
      item.title = type === 'grade' ? 'Оценка · ' + item.subject : 'Пробник · ' + item.subject;
    }
    if (type === 'task' || type === 'event') {
      item.kind = f.get('kind');
      item.priority = f.get('priority');
    }
    if (type === 'task' || type === 'log') item.ege = f.has('ege');
    if (
      type === 'task' &&
      item.ege &&
      !subjects.includes(item.subject) &&
      !(old?.ege && item.subject === old.subject)
    )
      throw Error('Сначала выберите предмет в настройках экзаменов.');
    if (type === 'event' || type === 'log') item.minutes = Number(f.get('minutes'));
    if (type === 'log' && old && item.minutes === Math.round(old.minutes)) item.minutes = old.minutes;
    if (type === 'goal' || type === 'task') item.done = f.has('done');
    if (type === 'task') {
      item.tags = f.get('tags').trim();
      item.kind = f.get('custom').trim() || item.kind;
      item.percent = item.done ? 100 : Number(f.get('percent'));
      if (old?.done && !item.done && item.percent === 100) item.percent = 0;
      item.done = item.percent === 100;
      if (f.get('estimate')) item.estimate = Number(f.get('estimate'));
      else delete item.estimate;
      await fileRead(f, item);
    }
    if (type === 'task') {
      if (item.done && !old?.done) finishTask(s, item, local().date, false, old?.percent ?? 0);
      else if (item.done && old?.completion) item.completion = { ...old.completion, quick: false };
      else if (!item.done) {
        item.finished = '';
        delete item.completion;
      }
    }
    if (type === 'note') {
      item.category = f.get('category').trim();
      item.star = f.has('star');
    }
    if (type === 'event') {
      item.start = f.get('start');
      if (minute(item.start) + item.minutes > 1440) throw Error('Событие должно закончиться до полуночи.');
      const clash = conflicts(ctx.data(), item);
      if (clash) throw Error('В это время уже запланировано: ' + clash.title + '. Выберите другой интервал.');
    }
    return ctx.update(
      (n) => {
        const i = n.records.findIndex((x) => x.id === item.id);
        if (i < 0) n.records.push(item);
        else n.records[i] = item;
        if (type === 'task') {
          if (!activity.includes(item.kind) && !n.categories.includes(item.kind))
            n.categories.push(item.kind);
          if (!old)
            for (let k = 1; k < Number(f.get('copies')); k++)
              n.records.push({
                ...item,
                completion: undefined,
                id: crypto.randomUUID(),
                date: add(item.date, k * (f.get('repeat') === 'Ежедневно' ? 1 : 7)),
                done: false,
                finished: '',
                percent: 0,
              });
        }
        if (type === 'event' && !old) {
          const weeks = Number(f.get('weeks'));
          for (let w = 1; w < weeks; w++) {
            const copy = { ...item, id: crypto.randomUUID(), date: add(item.date, 7 * w) };
            const overlap = conflicts(n, copy);
            if (overlap) throw Error(copy.date + ' · занято: ' + overlap.title);
            n.records.push(copy);
          }
        }
      },
      titles[type] + ' · ' + item.title,
    );
  });
  if (type === 'task') {
    const f = document.querySelector('dialog form').elements;
    f.percent.oninput = () => {
      f.done.checked = Number(f.percent.value) === 100;
    };
    f.done.onchange = () => {
      f.percent.value = f.done.checked
        ? 100
        : old?.done
          ? (old.completion?.previous ?? 0)
          : (old?.percent ?? 0);
    };
  }
  if (type === 'mock') {
    const sub = document.querySelector('dialog [name=subject]');
    sub.onchange = () => {
      const input = document.querySelector('dialog [name=score]');
      input.max = [...s.exam, ...s.archived].find((x) => x.name === sub.value)?.max || 100;
      input.min = sub.value === 'Базовая математика' ? 1 : 0;
    };
  }
}
export function dailyMinutes(s, date, through = date) {
  const events = s.records.filter((r) => r.date === date && (r.type !== 'log' || date <= through));
  return {
    actual: events.filter((r) => r.type === 'log').reduce((a, r) => a + r.minutes, 0),
    ege: events.filter((r) => r.type === 'log' && r.ege).reduce((a, r) => a + r.minutes, 0),
    planned:
      daily(s, date).entries.reduce((a, r) => a + minute(r.end) - minute(r.start), 0) +
      events.filter((r) => r.type === 'event' && r.kind !== 'Личное').reduce((a, r) => a + r.minutes, 0),
  };
}
