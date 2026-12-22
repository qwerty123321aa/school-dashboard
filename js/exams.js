import { modes, topics, catalogue, course } from './schema.js';
import { esc, btn, save, section, heading, field, select, icon, empty, fmtMin } from './ui.js';
import { subjectBadge, picker } from './subject-icons.js';
import { rows } from './records.js';
import { priorities } from './model.js';
import { local, add, weekday } from './calendar.js';

const sources = [
  'Самостоятельно',
  'EGEland',
  'Умскул',
  '100балльный репетитор',
  'Сотка',
  'Фоксфорд',
  'Репетитор',
];
export function examFields(s) {
  const names = [...new Set([...catalogue, ...s.exam.map((v) => v.name), ...s.archived.map((v) => v.name)])];
  return (
    select('mode', 'Тип экзаменов', modes, s.mode) +
    '<div class="catalog">' +
    names
      .map(
        (name) =>
          '<label class="check" data-math="' +
          (catalogue.slice(2, 4).includes(name) ? 1 : 0) +
          '"><input type="checkbox" name="course" value="' +
          esc(name) +
          '" ' +
          (s.exam.some((v) => v.name === name) ? 'checked' : '') +
          '>' +
          subjectBadge(name, s) +
          esc(name) +
          '</label>',
      )
      .join('') +
    '</div>' +
    field('other', 'Свой предмет или экзамен', 'text', '', 'maxlength="70"') +
    empty('Для ОГЭ выберите «Математика». При отключении предметов их записи сохраняются.')
  );
}
export function bindExam(form) {
  const mode = form.elements.mode;
  const sync = () => {
    form.querySelector('.catalog').hidden = mode.value === 'Отключены';
    form.elements.other.parentElement.hidden = mode.value === 'Отключены';
    for (const l of form.querySelectorAll('[data-math="1"]')) l.hidden = mode.value !== 'ЕГЭ';
    form.querySelector('[value="Математика"]').parentElement.hidden = mode.value === 'ЕГЭ';
  };
  mode.onchange = sync;
  sync();
  form.querySelectorAll('[data-math="1"] input').forEach(
    (el) =>
      (el.onchange = () => {
        if (el.checked)
          for (const e of form.querySelectorAll('[data-math="1"] input')) if (el !== e) e.checked = false;
      }),
  );
}
export function choose(s, f) {
  const mode = f.get('mode'),
    all = [...s.exam, ...s.archived];
  let names = [...new Set([...f.getAll('course'), f.get('other').trim()].filter(Boolean))];
  if (mode === 'ЕГЭ') names = names.filter((x) => x !== 'Математика');
  if (mode !== 'ЕГЭ') names = names.filter((x) => !catalogue.slice(2, 4).includes(x));
  if (mode === 'Отключены') names = [];
  if (names.includes(catalogue[2]) && names.includes(catalogue[3]))
    throw Error('Выберите один уровень математики.');
  for (const row of s.records) {
    if ((row.type === 'mock' || row.ege) && !row.examMode)
      row.examMode = all.find((v) => v.name === row.subject)?.mode;
  }
  s.mode = mode;
  s.exam = names.map((name) => {
    const prev = all.find((x) => x.name === name && x.mode === mode);
    if (!prev) return course(name, mode);
    return { ...prev, mode };
  });
  s.archived = all.filter((x) => x.mode !== mode || !names.includes(x.name));
}
export function selectExams(c) {
  c.modal('Мои экзамены', examFields(c.data()) + save, (f) =>
    c.update((s) => choose(s, f), 'Выбор экзаменов'),
  );
  bindExam(document.querySelector('dialog form'));
}
export function configure(c, i) {
  const s = c.data(),
    v = s.exam[i];
  c.modal(
    'Параметры экзамена',
    field('title', 'Предмет', 'text', v.name, 'maxlength="70" required') +
      picker(v.name, s) +
      field('color', 'Цвет шапки и карточки', 'color', v.color) +
      '<label class="check"><input type="checkbox" name="defaultColor">Вернуть стандартный цвет предмета</label>' +
      field('date', 'Дата экзамена', 'date', v.date) +
      field('max', 'Максимальный балл', 'number', v.max, 'min="1" max="10000" required') +
      '<div class="grid2">' +
      ['current', 'target']
        .map((k, j) => field(k, j ? 'Цель' : 'Сейчас', 'number', v[k] ?? '', 'min="0"'))
        .join('') +
      '</div>' +
      field('source', 'Источник подготовки', 'text', v.source, 'list="sources" maxlength="100"') +
      '<datalist id="sources">' +
      sources.map((x) => '<option>' + x + '</option>').join('') +
      '</datalist>' +
      select('priority', 'Приоритет', priorities, v.priority) +
      field('minutes', 'План на неделю, мин', 'number', v.minutes, 'required min="0" max="10080"') +
      save,
    (f) =>
      c.update((n) => {
        const item = n.exam[i],
          name = f.get('title').trim();
        const defaultColor = f.has('defaultColor');
        const customColor =
          !defaultColor &&
          (item.customColor ||
            item.color !== course(item.name, item.mode).color ||
            f.get('color').toLowerCase() !== item.color.toLowerCase());
        if (name !== item.name) {
          if (n.timer?.ege && n.timer.subject === item.name) n.timer.subject = name;
          if ([...n.exam, ...n.archived].some((x) => x.name === name)) throw Error('Этот предмет уже есть.');
          for (const a of [n.records, n.practice || [], n.library])
            for (const x of a)
              if (
                x.subject === item.name &&
                (!x.examMode || x.examMode === item.mode) &&
                (x.ege || x.type === 'mock' || x.kind?.startsWith('Подготовка') || a !== n.records)
              )
                x.subject = name;
          item.name = name;
        }
        for (const k of ['max', 'current', 'target', 'minutes']) item[k] = f.get(k) ? Number(f.get(k)) : null;
        if (name === catalogue[2] && item.max !== 5) throw Error('Для базовой математики шкала до 5.');
        if (
          [item.current, item.target].some((x) => x > item.max) ||
          n.records.some(
            (x) =>
              x.type === 'mock' &&
              x.subject === name &&
              (!x.examMode || x.examMode === item.mode) &&
              x.score > item.max,
          )
        )
          throw Error('Результат выше выбранной шкалы.');
        for (const k of ['date', 'source', 'priority']) item[k] = f.get(k);
        item.customColor = !!customColor;
        item.color = customColor ? f.get('color') : course(name, item.mode).color;
        n.subjectIcons = n.subjectIcons.filter((x) => x.subject !== name);
        if (f.get('icon') !== 'auto') n.subjectIcons.push({ subject: name, icon: f.get('icon') });
      }, 'Экзамен · ' + v.name),
  );
}
import { weekMinutes } from '../src/features/analytics/metrics.ts';
export { weekMinutes } from '../src/features/analytics/metrics.ts';
export function details(s, i) {
  const v = s.exam[i],
    name = v.name,
    related = (a) => a.filter((r) => r.subject === name);
  return (
    section(
      'Подготовка за неделю',
      empty(
        fmtMin(weekMinutes(s, name)) +
          ' из ' +
          fmtMin(v.minutes) +
          ' · ' +
          v.priority +
          ' приоритет · результат ' +
          (v.current ?? '—') +
          ' из ' +
          v.max,
      ),
    ) +
    section(
      'Темы · ' +
        v.topics.filter((x) => [topics[2], topics[4]].includes(x.status)).length +
        ' / ' +
        v.topics.length,
      v.topics
        .map((x, j) =>
          btn('topic-edit', esc(x.name) + '<small>' + x.status + '</small>', i + ':' + j, 'entry'),
        )
        .join('') || empty('Добавьте свой список тем.'),
      btn('topics', 'Импорт / ввод', i),
    ) +
    section(
      'Ошибки и повторение',
      related(s.practice || [])
        .map((x) => btn('practice-open', esc(x.title), x.id, 'entry'))
        .join('') || empty('Нет записей'),
      btn('tab', 'Практика', 'practice'),
    ) +
    section(
      'Материалы и карточки',
      related(s.library)
        .map((x) => btn('lib-edit', esc(x.title), x.id, 'entry'))
        .join('') || empty('Нет материалов'),
      btn('lib-for', 'Добавить', name),
    ) +
    section(
      'Заметки',
      rows(
        related(s.records).filter((r) => r.type === 'note'),
        'Нет заметок',
      ),
      btn('create', 'Написать', 'note'),
    )
  );
}
export function editTopic(c, x) {
  const [i, j] = x.split(':'),
    v = c.data().exam[i].topics[j];
  c.modal(
    'Тема',
    field('title', 'Название', 'text', v.name, 'required maxlength="200"') +
      select('status', 'Освоение', topics, v.status) +
      '<label class="check"><input name="remove" type="checkbox">Удалить тему</label>' +
      save,
    (f) =>
      c.update(
        (n) =>
          n.exam[i].topics.splice(
            j,
            1,
            ...(f.has('remove') ? [] : [{ name: f.get('title').trim(), status: f.get('status') }]),
          ),
        'Статус темы',
      ),
  );
}
export function addTopics(c, i) {
  c.modal(
    'Список тем',
    '<label>Текстовый файл UTF-8<input type="file" name="file" accept=".txt"></label><label>Одна тема на строку<textarea name="lines" rows="8"></textarea></label>' +
      save,
    async (f) => {
      const file = f.get('file');
      if (file.size > 300000) throw Error('Файл больше 300 КБ.');
      const lines = (f.get('lines') + '\n' + (await file.text()))
        .split('\n')
        .map((x) => x.trim())
        .filter(Boolean);
      if (!lines.length) throw Error('Добавьте темы.');
      await c.update((n) => {
        const a = n.exam[i].topics;
        for (const name of new Set(lines))
          if (!a.some((x) => x.name === name)) a.push({ name, status: topics[0] });
      }, 'Добавление тем');
    },
  );
}
