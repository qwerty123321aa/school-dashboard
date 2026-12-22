import { native } from '../src/native/bridge.ts';
import { visitGreetings } from './greetings.js';
import { bindTaskGestures } from './task-gestures.js';
import { finishTask, cancelButton, cancelCompletion, completed } from './completion.js';
import { energy, paintEnergy, phase, paused, togglePause, studyDays } from './energy.js';
import { subjectHeader, examArt, quickChecks, completeExam, coursePalette, kinds } from './exam-board.js';
import { journal, quickEvent, journalNote } from './journal.js';
import { designDashboard } from './faces.js';
import { asLand } from './land.js';
import { tomorrow } from './calendar.js';
import { weekMinutes, details, configure as examSettings } from './exams.js';
import { widgets, board, report } from './insights.js';
import { extraPage } from './hub.js';
import { libRow } from './library.js';
import { profile, profileName } from './profiles.js';
import { organizer } from './organizer.js';
import { practice, reviewQueue } from './practice.js';
import { local, weekday, add, daily, label, minute, days } from './calendar.js';
import { subjects, progress, due, cards } from './model.js';
import {
  esc,
  btn,
  icon,
  heading,
  section,
  empty,
  panel,
  stat,
  monthGrid,
  dateText,
  fmtMin,
  tabs,
  field,
  select,
  options,
  save,
} from './ui.js';
import { subjectBadge } from './subject-icons.js';
import { titles, allSubjects, editor, row, rows, dailyMinutes } from './records.js';

const pages = {
  week: 'Календарь',
  tasks: 'Задания',
  exam: 'Экзамены',
  grade: 'Дневник',
  notes: 'Заметки',
  stats: 'Аналитика',
  focus: 'Концентрация',
  goals: 'Цели',
  settings: 'Настройки',
  search: 'Поиск',
  bells: 'Звонки',
  events: 'Ежедневник',
};
const glyph = {
  grade: 'grade',
  notes: 'notes',
  stats: 'stats',
  focus: 'focus',
  goals: 'goals',
  settings: 'settings',
  events: 'week',
  bells: 'bell',
};

const today = () => local().date;
const monday = (d) => add(d, -((weekday(d) + 6) % 7));
const byDate = (a, b) => a.date.localeCompare(b.date);
const sort = (list) => [...list].sort(byDate);
const addBtn = (kind, title = 'Добавить') => btn('create', icon('plus') + esc(title), kind, 'add');
const remain = (d) => Math.round((Date.parse(d) - Date.parse(today())) / 86400000);
const showCount = (d) => (d ? (remain(d) >= 0 ? remain(d) + ' дн.' : 'Дата прошла') : 'Дата не задана');
const sub = (r, s) => r.subject === s;

const meter = (pct) => '<div class="bar"><i style="width:' + (pct ?? 0) + '%"></i></div>';
function chart(series, max, caption) {
  if (!series.length) return empty('Здесь появится график после первой записи.');
  const w = 320,
    h = 100,
    dx = series.length === 1 ? 0 : (w - 30) / (series.length - 1);
  const points = series.map((x, i) => [
    series.length === 1 ? w / 2 : 15 + i * dx,
    88 - 72 * Math.min(1, x.value / (max || 1)),
  ]);
  const line = points.map((p) => p.join(',')).join(' ');
  return (
    '<figure class="chart"><svg viewBox="0 0 320 100" aria-label="' +
    esc(caption) +
    '"><path d="M0 16H320M0 52H320M0 88H320" class="gridline"/><polyline points="' +
    line +
    '" class="plot"/>' +
    points
      .map(
        ([x, y], i) =>
          '<circle tabindex="0" role="button" aria-label="' +
          esc(series[i].info) +
          '" data-act="chart-point" data-x="' +
          esc(series[i].info) +
          '" cx="' +
          x +
          '" cy="' +
          y +
          '" r="7"/>',
      )
      .join('') +
    '</svg><figcaption>' +
    esc(caption) +
    ' · ' +
    esc(series[0].label) +
    (series.length > 1 ? ' — ' + esc(series.at(-1).label) : '') +
    '</figcaption><output aria-live="polite">' +
    esc((series.findLast((x) => x.current) ?? series.at(-1)).info) +
    '</output></figure>'
  );
}
export function studio(ctx) {
  const org = organizer({ ...ctx, stop: (resume) => stopFocus(null, resume) }),
    lab = practice(ctx);
  document.addEventListener('pointerdown', org.drag);

  const greetings = visitGreetings(profile);
  let away = document.hidden;
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && away) {
      greetings.advance();
      const line = document.querySelector('#home-greeting');
      if (line) line.textContent = greetings.text(profileName());
    }
    away = document.hidden;
  });
  bindTaskGestures(document.getElementById('app'), (act, id) => action(act, id).catch(ctx.error));
  let archiveLimit = 30,
    archiveWhen = 'Все',
    logLimit = 30,
    logQuery = '';
  const nextPage = (act, count, limit) =>
    count > limit ? btn(act, 'Показать ещё · ' + Math.min(30, count - limit), '', 'textbtn') : '';
  const schoolTasks = (list, subject) =>
    list.filter(
      (r) =>
        r.type === 'task' &&
        r.ege &&
        (!subject || sub(r, subject)) &&
        (!r.examMode || r.examMode === data().mode),
    );
  function fillHistory(log) {
    const list = completed(schoolTasks(records(), data().exam[examIndex]?.name)).filter((r) =>
      [r.title, r.body, r.kind, r.date, r.finished].some((x) =>
        x?.toLocaleLowerCase('ru').includes(logQuery.trim().toLocaleLowerCase('ru')),
      ),
    );
    log.querySelector('.history-results').innerHTML =
      rows(list.slice(0, logLimit), 'Совпадений нет.') + nextPage('log-more', list.length, logLimit);
  }
  document.addEventListener(
    'toggle',
    (e) => {
      if (e.target.matches?.('.exam-log') && e.target.open && e.target.isConnected) fillHistory(e.target);
    },
    true,
  );
  document.addEventListener('input', (e) => {
    if (e.target.id === 'history-query') {
      logQuery = e.target.value;
      logLimit = 30;
      fillHistory(e.target.closest('.exam-log'));
    }
  });
  function weeklyLine(cfg) {
    const minutes = weekMinutes(data(), cfg.name);
    return (
      '<div class="week-meter">' +
      (cfg.minutes
        ? 'Неделя · ' +
          Math.round((minutes * 100) / cfg.minutes) +
          '% · ' +
          Math.round(minutes) +
          ' / ' +
          cfg.minutes +
          ' мин'
        : 'За неделю · ' + Math.round(minutes) + ' мин') +
      '</div>'
    );
  }
  let calendarView = 'week',
    taskView = 'Список',
    taskFilter = 'Открытые',
    notesFilter = 'Все',
    examIndex = null,
    subjectFilter = '',
    planView = 'День',
    statsScope = 'Неделя',
    query = '',
    lastPage = '';
  const data = () => ctx.data(),
    records = () => data().records;
  const of = (type) => records().filter((r) => r.type === type);
  const searchBox = () =>
    '<input class="searchbox" id="query" type="search" placeholder="Поиск" aria-label="Поиск" value="' +
    esc(query) +
    '">';
  const searchMatches = (r) =>
    [r.title, r.subject, r.body, r.category, r.kind, r.tags].some((x) =>
      x?.toLocaleLowerCase('ru').includes(query.trim().toLocaleLowerCase('ru')),
    );
  const toolbar = (name, values, current) =>
    '<select class="filter" aria-label="' +
    esc(name) +
    '" id="subject-filter">' +
    options(values, current) +
    '</select>';
  const navTo = (k) =>
    btn('tab', icon(glyph[k] ?? 'week') + '<span>' + pages[k] + '</span>' + icon('arrow'), k, 'destination');
  const dateInput = () =>
    '<input aria-label="Дата просмотра" type="date" id="date" value="' + ctx.date() + '">';
  // Keep the user's ordering. In the unmodified legacy template the lesson was fifth.
  function displayOrder(s) {
    if (s.customOrder || s.layout.join() !== Object.keys(cards).join()) return s.layout;
    return ['lesson', 'progress', ...s.layout.filter((k) => k !== 'lesson' && k !== 'progress')];
  }
  function layout() {
    return displayOrder(data())
      .map(
        (k, i) =>
          '<div class="layout-row"><label class="check"><input type="checkbox" name="visible" value="' +
          k +
          '" ' +
          (!data().hidden.includes(k) ? 'checked' : '') +
          '>' +
          cards[k] +
          '</label><div>' +
          btn('card-up', '↑', k) +
          btn('card-down', '↓', k) +
          '</div></div>',
      )
      .join('');
  }
  function configure() {
    ctx.modal('Карточки главной', '<div id="layout">' + layout() + '</div>' + save, (f) =>
      ctx.update((n) => {
        const order = [...document.querySelectorAll('#layout input')].map((x) => x.value);
        if (order.join() !== displayOrder(n).join()) {
          n.layout = order;
          n.customOrder = true;
        }
        n.hidden = n.layout.filter((k) => !f.getAll('visible').includes(k));
      }, 'Карточки главной'),
    );
  }
  function dashboard(legacy, c, state) {
    const s = data(),
      all = of('task').filter((r) => !r.done),
      pending = sort(all.filter((r) => r.date > c.date)).slice(0, 3),
      ep = progress(schoolTasks(records()).filter((v) => subjects.includes(v.subject)));
    const nowTasks = all.filter((r) => r.date === c.date);
    const d = document.createElement('div');
    d.innerHTML = legacy;
    const hero = d.querySelector('.hero'),
      list = d.querySelector('.list'),
      day = d.querySelector('.card');
    const homeCards = {
      ...widgets(s, c),
      lesson: hero.outerHTML,
      progress: day ? section('Учебный день', day.outerHTML, '<small id="remaining"></small>') : '',
      schedule: section(
        'Расписание на сегодня',
        list.outerHTML,
        btn('open-today', 'Изменить', '', 'textbtn'),
      ),
      tasks: section(
        'Задания на сегодня',
        rows(nowTasks, 'На сегодня заданий нет.'),
        addBtn('task', 'Задание'),
      ),
      deadlines: section(
        'Ближайшие сроки',
        rows(pending, 'Предстоящих дедлайнов нет.') +
          (all.some((r) => due(r))
            ? btn('late-tasks', 'Просрочено · ' + all.filter((r) => due(r)).length, '', 'warn')
            : ''),
      ),
      exam: section(
        'Подготовка · ' + s.mode,
        panel(
          '<div class="exam-summary"><div class="spread"><strong>' +
            ep.done +
            ' из ' +
            ep.total +
            ' выполнено</strong><b>' +
            (ep.pct === null ? '—' : ep.pct + '%') +
            '</b></div>' +
            meter(ep.pct) +
            '</div>',
        ),
        btn('tab', 'Предметы', 'exam', 'textbtn'),
      ),
      notes: section(
        'Быстрые заметки',
        rows(
          [...of('note')]
            .reverse()
            .sort((a, b) => Number(b.star) - Number(a.star))
            .slice(0, 2),
          'Пока нет заметок.',
        ),
        addBtn('note', 'Записать'),
      ),
    };
    const order = displayOrder(s);
    designDashboard(
      { ...s, look: asLand(s.look) },
      c,
      state,
      homeCards,
      state.next ? null : tomorrow(s, c.date),
      order,
    );
    const nextTask = sort(all).find((task) => task.date <= c.date) || pending[0];
    const reviews = reviewQueue(s, c.date);
    const hour = Number(c.time.slice(0, 2));
    return (
      '<div class="sd-top"><div class="sd-date">' +
      esc(label(c.date, { weekday: 'long', day: 'numeric', month: 'long' })) +
      '</div>' +
      btn('layout', icon('settings'), '', 'iconbtn layout-btn') +
      '<span id="home-greeting">' +
      esc(greetings.text(profileName())) +
      '</span>' +
      btn('tab', 'План недели ' + icon('arrow'), 'board', 'sd-all') +
      '</div>' +
      '<div class="widgets">' +
      order
        .filter(
          (k) =>
            !s.hidden.includes(k) &&
            homeCards[k] &&
            (!['countdown', 'exam'].includes(k) || s.mode !== 'Отключены'),
        )
        .map(
          (k) =>
            '<div class="widget w-' +
            k +
            '">' +
            homeCards[k] +
            (k === 'lesson' && (nextTask || reviews.length)
              ? section(
                  'Следующий шаг',
                  nextTask && (!reviews.length || nextTask.date <= c.date)
                    ? btn(
                        'task-plan',
                        esc(nextTask.title) + ' · ' + dateText(nextTask.date),
                        nextTask.id,
                        'entry',
                      )
                    : btn('review-due', 'Повторить сегодня · ' + reviews.length, '', 'entry'),
                )
              : '') +
            (k === 'schedule' && hour >= 16 ? org.tomorrowCard() : '') +
            '</div>',
        )
        .join('') +
      '</div>' +
      '<div class="quick">' +
      btn('tab', icon('focus') + ' Фокус', 'focus') +
      btn('tab', icon('stats') + ' Аналитика', 'stats') +
      '</div>'
    );
  }
  function tasks(taskRows) {
    const all = of('task'),
      d = ctx.date(),
      ts = [
        ['Список', 'Список'],
        ['Календарь', 'Календарь'],
        ['Доска', 'Канбан'],
      ];
    const filtered =
      taskFilter === 'Архив'
        ? completed(all.filter(searchMatches)).filter(
            (r) =>
              archiveWhen === 'Все' ||
              (archiveWhen === 'С опозданием' ? r.finished > r.date : r.finished <= r.date),
          )
        : sort(
            all
              .filter(searchMatches)
              .filter(
                (r) =>
                  !r.done &&
                  (taskFilter === 'Просрочено'
                    ? due(r)
                    : taskFilter === 'Сегодня'
                      ? r.date === today()
                      : taskFilter === 'Завтра'
                        ? r.date === add(today(), 1)
                        : true),
              ),
          );
    const recent =
      taskView === 'Список' &&
      taskFilter !== 'Архив' &&
      !query &&
      completed(all).find((r) => r.finished === today());

    const top =
      heading('Задачи', 'Открыто · ' + all.filter((r) => !r.done).length, addBtn('task')) +
      '<div class="quick task-quick">' +
      btn('natural', 'Быстрый ввод') +
      (all.some((t) => !t.done) ? btn('bulk', 'Выбрать') : '') +
      btn('tab', 'План недели', 'board') +
      '</div><details class="task-plans"><summary>Распланировать задачи</summary><div class="quick">' +
      btn('propose', 'На завтра', '1') +
      btn('propose', 'На неделю', '7') +
      '</div></details>' +
      tabs('task-view', ts, taskView) +
      searchBox();
    if (taskView === 'Доска') return top + board(all.filter(searchMatches));
    return (
      top +
      '<div class="filters">' +
      ['Открытые', 'Сегодня', 'Завтра', 'Просрочено', 'Архив']
        .map((x) => btn('task-filter', x, x, taskFilter === x ? 'selected' : ''))
        .join('') +
      '</div>' +
      (taskFilter === 'Архив'
        ? '<div class="filters" aria-label="Срок выполнения">' +
          ['Все', 'В срок', 'С опозданием']
            .map((k) => btn('archive-when', k, k, k === archiveWhen ? 'selected' : ''))
            .join('') +
          '</div>'
        : '') +
      (filtered.length && taskView === 'Список'
        ? '<p class="hint">' +
          (taskFilter === 'Архив'
            ? 'Смахните вправо, чтобы отменить выполнение.'
            : 'Смахните вправо, чтобы выполнить, влево — чтобы перенести срок.') +
          '</p>'
        : '') +
      (recent
        ? '<div class="recent-check"><span><small>Выполнено сегодня</small><strong>' +
          esc(recent.title) +
          '</strong></span>' +
          cancelButton(recent) +
          '</div>'
        : '') +
      (taskView === 'Календарь'
        ? '<p class="hint">Календарь по сроку сдачи задания</p>' +
          monthGrid(d, (k) => filtered.filter((r) => r.date === k).length, 'pick-date') +
          section(
            dateText(d),
            taskRows(
              filtered.filter((r) => r.date === d),
              'На выбранную дату заданий нет.',
            ),
          )
        : taskRows(
            taskFilter === 'Архив' ? filtered.slice(0, archiveLimit) : filtered,
            query
              ? 'Попробуйте другой запрос.'
              : {
                  Открытые: 'Открытых задач пока нет.',
                  Архив: 'Здесь появятся выполненные задания.',
                  Просрочено: 'Просроченных заданий нет.',
                  Сегодня: 'На сегодня заданий нет.',
                  Завтра: 'На завтра заданий нет.',
                }[taskFilter],
          ) + (taskFilter === 'Архив' ? nextPage('archive-more', filtered.length, archiveLimit) : ''))
    );
  }
  function exam() {
    if (examIndex === null || !data().exam[examIndex])
      return (
        heading('Экзамены', data().mode, btn('exam-select', 'Настроить')) +
        btn('tab', 'Ошибки и тренажёры', 'practice', 'plan-link') +
        '<div class="exam-grid">' +
        data()
          .exam.map((v, i) => {
            const list = schoolTasks(records(), v.name),
              p = progress(list),
              hw = list.filter((r) => r.kind === kinds[0]),
              next = sort(hw.filter((r) => !r.done))[0];
            const [, shade, tint] = coursePalette(v);
            return (
              '<article class="exam-mini" style="--shade:' +
              shade +
              ';--tint-art:' +
              tint +
              '">' +
              btn(
                'exam-sub',
                '<span class="mini-banner">' +
                  examArt(v.name) +
                  '<strong>' +
                  esc(v.name) +
                  '</strong></span>' +
                  '<span class="mini-details"><small>' +
                  showCount(v.date) +
                  '</small><small>' +
                  (p.total ? 'Готово ' + p.done + ' из ' + p.total : 'Пока нет заданий') +
                  '</small>' +
                  meter(p.pct) +
                  '</span>',
                i,
                'exam-open',
              ) +
              btn(
                'exam-plus',
                '<span>' +
                  (next ? '✓ ' + esc(next.title) : '＋ ДЗ по вебинару') +
                  '</span><b>' +
                  hw.filter((r) => r.done).length +
                  '</b>',
                i + '|0',
                'mini-check',
              ) +
              (next ? btn('exam-choose', 'Выбрать ДЗ', i + '|0', 'textbtn') : '') +
              weeklyLine(v) +
              cancelButton(completed(hw)[0]) +
              '</article>'
            );
          })
          .join('') +
        '</div>' +
        (subjects.length ? '' : btn('exam-select', 'Выбрать предметы', '', 'primary')) +
        section(
          'До выпускного',
          panel(
            '<div class="spread"><b>' +
              showCount(data().graduation) +
              '</b>' +
              btn('graduation', data().graduation ? dateText(data().graduation) : 'Указать дату') +
              '</div>',
          ),
        )
      );
    const i = examIndex,
      s = subjects[i],
      cfg = data().exam[i],
      list = schoolTasks(records(), s),
      p = progress(list),
      mocks = sort(of('mock').filter((r) => sub(r, s) && (!r.examMode || r.examMode === cfg.mode))),
      series = mocks.map((r) => ({
        label: dateText(r.date),
        value: r.score,
        info: dateText(r.date) + ' · ' + r.score + ' из ' + cfg.max,
      }));
    return (
      btn('exam-back', '‹ Все предметы', '', 'textbtn') +
      subjectHeader(cfg) +
      (cfg.progressNote ? '<p class="hint">' + esc(cfg.progressNote) + '</p>' : '') +
      quickChecks(list, i) +
      weeklyLine(cfg) +
      '<div class="numbers">' +
      stat('Заданий выполнено', p.done + '/' + p.total) +
      stat(
        'Тем освоено',
        cfg.topics.filter((t) => ['Изучено', 'Уверенно освоено'].includes(t.status)).length +
          '/' +
          cfg.topics.length,
      ) +
      stat('Долги', list.filter((r) => due(r)).length) +
      '</div>' +
      section(
        'Экзамен',
        panel(
          '<div class="spread"><b>' +
            (mocks.length ? 'Последний пробник · ' + mocks.at(-1).score + '/' + cfg.max + '<br>' : '') +
            showCount(cfg.date) +
            '</b><span>Цель · ' +
            (cfg.target ?? '—') +
            '</span></div>',
        ),
      ) +
      section(
        'Задания',
        rows(sort(list.filter((r) => !r.done)), 'Открытых заданий нет.') +
          (p.done
            ? '<details class="exam-log"><summary>Выполнено · ' +
              p.done +
              '</summary>' +
              '<input id="history-query" class="searchbox" type="search" aria-label="Поиск по истории" placeholder="Поиск по истории" value="' +
              esc(logQuery) +
              '"><div class="history-results"></div>' +
              '</details>'
            : ''),
        addBtn('task'),
      ) +
      section(
        'План подготовки',
        rows(
          sort(of('event').filter((r) => r.kind.startsWith('Подготовка') && sub(r, s))),
          'Занятия пока не запланированы.',
        ),
        addBtn('event'),
      ) +
      section(
        'Пробники',
        chart(series, cfg.max, 'Результаты по датам') +
          rows(mocks.slice().reverse(), 'Результатов пока нет.'),
        addBtn('mock'),
      ) +
      details(data(), i)
    );
  }
  function diary() {
    const subject = subjectFilter || 'Все предметы',
      list = sort(of('grade').filter((r) => subject === 'Все предметы' || sub(r, subject))),
      avg = list.length ? (list.reduce((a, r) => a + r.score, 0) / list.length).toFixed(2) : '—';
    return (
      heading('Дневник', 'Личный учёт оценок', addBtn('grade')) +
      toolbar('Фильтр по предмету', ['Все предметы', ...allSubjects(data())], subject) +
      '<div class="numbers">' +
      stat('Расчётное среднее', avg) +
      stat('Оценок', list.length) +
      '</div>' +
      chart(
        list.map((r) => ({
          label: dateText(r.date),
          value: r.score,
          info: dateText(r.date) + ' · ' + r.subject + ' · ' + r.score,
        })),
        5,
        'История оценок',
      ) +
      section('Записи', rows(list.reverse(), 'Оценок пока нет.'))
    );
  }
  function timeline(date) {
    const lessons = daily(data(), date).entries.map((r) => ({
      a: r.start,
      html:
        '<div class="timeline-item"><time>' +
        r.start +
        '</time>' +
        subjectBadge(r.name, data()) +
        '<span><b>' +
        esc(r.name) +
        '</b><small>' +
        r.end +
        (r.room ? ' · Каб. ' + esc(r.room) : '') +
        '</small></span></div>',
    }));
    const entries = of('event')
      .filter((r) => r.date === date)
      .map((r) => ({
        a: r.start,
        html: btn(
          'record',
          '<time>' +
            r.start +
            '</time><span><b>' +
            esc(r.title) +
            '</b><small>' +
            esc(r.kind) +
            ' · ' +
            fmtMin(r.minutes) +
            ' · ' +
            esc(r.priority) +
            '</small></span>',
          r.id,
          'timeline-item',
        ),
      }));
    const list = [...lessons, ...entries].sort((a, b) => a.a.localeCompare(b.a));
    return list.length
      ? '<div class="timeline">' + list.map((x) => x.html).join('') + '</div>'
      : empty('В расписании и плане свободно.');
  }
  function events() {
    return journal(ctx, planView);
  }
  function calendar(legacy) {
    const d = ctx.date(),
      switcher = tabs(
        'calendar-view',
        [
          ['week', 'Неделя'],
          ['month', 'Месяц'],
          ['line', 'Шкала'],
        ],
        calendarView,
      );
    const importTools =
      '<div class="quick">' +
      btn('photo', icon('plus') + 'Импорт') +
      btn('setup-manual', 'Вручную') +
      btn('share', 'Поделиться') +
      '</div>';
    const shortcuts =
      '<div class="quick">' +
      btn('tab', icon('bell') + ' Звонки', 'bells') +
      btn('tab', icon('week') + ' Ежедневник', 'events') +
      btn('history', 'История') +
      btn('imports', 'Импорты') +
      '</div>';
    if (calendarView === 'week') return legacy(switcher + importTools) + shortcuts;
    if (calendarView === 'line')
      return (
        heading('Расписание') +
        switcher +
        importTools +
        dateInput() +
        section(dateText(d), timeline(d), addBtn('event')) +
        shortcuts
      );
    return (
      heading('Расписание') +
      switcher +
      importTools +
      monthGrid(
        d,
        (k) => records().filter((r) => r.date === k && ['task', 'event'].includes(r.type) && !r.done).length,
        'pick-date',
      ) +
      section(
        dateText(d),
        timeline(d) +
          '<div class="calendar-deadlines">' +
          rows(
            of('task').filter((r) => r.date === d),
            'Дедлайнов нет.',
          ) +
          '</div>',
        btn('calendar-view', 'Уроки', 'week', 'textbtn'),
      ) +
      shortcuts
    );
  }
  function scoreTrend(mock) {
    if (mock.length < 2) return '';
    const latest = mock.at(-1).score,
      prev = mock.at(-2).score,
      delta = latest - prev;
    const label =
      delta === 0 ? 'Без изменений' : delta > 0 ? 'Рост на ' + delta : 'Снижение на ' + Math.abs(delta);
    return (
      '<div class="score-trend"><span>Последние два пробника</span><strong>' +
      prev +
      ' → ' +
      latest +
      ' · ' +
      label +
      '</strong></div>'
    );
  }
  function analytics() {
    const currentDay = today();
    const d = ctx.date(),
      dates =
        statsScope === 'Месяц'
          ? Array.from({ length: 31 }, (_, i) => add(d.slice(0, 8) + '01', i)).filter(
              (x) => x.slice(0, 7) === d.slice(0, 7),
            )
          : Array.from({ length: statsScope === 'День' ? 1 : 7 }, (_, i) =>
              statsScope === 'День' ? d : add(monday(d), i),
            ),
      tot = dates.map((k) => dailyMinutes(data(), k, currentDay)),
      sum = (k) => tot.reduce((a, r) => a + r[k], 0),
      list = of('task');
    const series = tot
      .map((r, i) => ({
        value: Math.round(r.actual),
        current: dates[i] === d,
        label: dateText(dates[i]),
        info: dateText(dates[i]) + ' · факт ' + fmtMin(r.actual) + ' · план ' + fmtMin(r.planned),
      }))
      .filter((_, i) => dates[i] <= currentDay);
    const subject = subjectFilter && subjects.includes(subjectFilter) ? subjectFilter : subjects[0],
      mock = sort(
        of('mock').filter(
          (r) => r.subject === subject && (!r.examMode || r.examMode === data().mode) && r.date <= currentDay,
        ),
      );
    return (
      heading('Аналитика', 'Учебная нагрузка и результаты') +
      tabs(
        'stats-view',
        [
          ['День', 'День'],
          ['Неделя', 'Неделя'],
          ['Месяц', 'Месяц'],
        ],
        statsScope,
      ) +
      dateInput() +
      '<div class="numbers">' +
      btn(
        'metric-details',
        stat('Факт учёбы', fmtMin(sum('actual'))),
        'actual|' + dates[0] + '|' + dates.at(-1),
        'metric-detail',
      ) +
      btn(
        'metric-details',
        stat('Экзамены', fmtMin(sum('ege'))),
        'ege|' + dates[0] + '|' + dates.at(-1),
        'metric-detail',
      ) +
      btn(
        'metric-details',
        stat('План учёбы', fmtMin(sum('planned'))),
        'planned|' + dates[0] + '|' + dates.at(-1),
        'metric-detail',
      ) +
      '</div>' +
      chart(series, Math.max(1, ...series.map((x) => x.value)), 'Записанное время') +
      section(
        'Задания',
        panel(
          '<div class="spread"><span>Завершено за период</span><b>' +
            list.filter((r) => r.done && r.finished <= currentDay && dates.includes(r.finished)).length +
            '</b></div><div class="spread"><span>Просрочено сейчас</span><b>' +
            list.filter((r) => due(r)).length +
            '</b></div>',
        ),
      ) +
      (subjects.length
        ? section(
            'Выполненные задания по предметам',
            subjects
              .map((s, i) => {
                const p = progress(schoolTasks(records(), s));
                return btn(
                  'exam-sub',
                  '<span>' + esc(s) + '</span><b>' + (p.pct === null ? '—' : p.pct + '%') + '</b>',
                  i,
                  'entry',
                );
              })
              .join(''),
          ) +
          section(
            'Динамика пробников',
            toolbar('Предмет', subjects, subject) +
              scoreTrend(mock) +
              chart(
                mock.map((r) => ({
                  value: r.score,
                  label: dateText(r.date),
                  info: dateText(r.date) + ' · ' + r.score,
                })),
                data().exam.find((x) => x.name === subject)?.max || 100,
                'Баллы за всё время',
              ),
          )
        : '') +
      section(
        'Журнал времени',
        rows(sort(of('log').filter((r) => dates.includes(r.date))).reverse(), 'За этот период записей нет.'),
        addBtn('log', 'Записать'),
      ) +
      (statsScope === 'День' ? '' : report(data(), d, statsScope === 'Месяц', chart))
    );
  }
  function sessionResult(entry) {
    const task = of('task').find((r) => r.id === entry.taskId && !r.done);
    ctx.modal(
      'Итог сессии',
      field('result', 'Что удалось сделать?', 'text', '', 'maxlength="400"') +
        (task ? select('outcome', 'Задание', ['Продолжить позже', 'Закончил'], 'Продолжить позже') : '') +
        save,
      (f) =>
        ctx.update((n) => {
          const log = n.records.findLast((r) => r.type === 'log' && r.sessionStart === entry.sessionStart);
          if (log) {
            log.body = f.get('result').trim();
            log.reviewed = true;
          }
          const target = n.records.find((r) => r.id === task?.id);
          if (target && f.get('outcome') === 'Закончил') finishTask(n, target);
        }, 'Итог концентрации'),
    );
  }
  function focus() {
    const lastEntry = of('log').findLast((r) => r.sessionStart);
    const t = data().timer,
      lastTask = [...records()]
        .reverse()
        .find((r) => r.type === 'log' && r.taskId && records().some((v) => v.id === r.taskId && !v.done));
    return (
      '<h1 class="focus-heading">Концентрация</h1>' +
      panel(
        energy(data(), t) +
          '<div class="quick energy-actions">' +
          (t?.taskId
            ? btn('task-pause', 'Пауза с заметкой') +
              '<strong>' +
              esc(records().find((r) => r.id === t.taskId)?.title || 'Задание') +
              '</strong>'
            : '') +
          (t
            ? btn('focus-toggle', paused(t) ? 'Продолжить' : 'Пауза') +
              btn('focus-stop', t.mode === 'break' ? 'Завершить перерыв' : 'Завершить сессию', '', 'primary')
            : btn('focus-start', 'Таймер', 'focus', 'primary') +
              btn('focus-start', 'Секундомер', 'watch') +
              btn('focus-start', 'Перерыв', 'break')) +
          '</div>',
      ) +
      (!t && lastEntry && !lastEntry.reviewed
        ? btn('session-result', 'Подвести итог сессии', lastEntry.id, 'plan-link')
        : '') +
      (!t && lastTask
        ? btn(
            'task-plan',
            'Вернуться к заданию · ' + esc(records().find((r) => r.id === lastTask.taskId).title),
            lastTask.taskId,
            'plan-link',
          )
        : '') +
      section(
        'Записанное время',
        rows(sort(of('log')).reverse().slice(0, 15), 'Завершённые сессии появятся здесь.'),
        addBtn('log', 'Вручную'),
      )
    );
  }
  function search() {
    const q = query.trim().toLocaleLowerCase('ru');
    const hits = q ? records().filter(searchMatches) : [],
      features = q ? Object.entries(pages).filter(([, v]) => v.toLocaleLowerCase('ru').includes(q)) : [];
    const lessons = q
      ? data().week.flatMap((a, w) =>
          a.flatMap((v, i) =>
            v && [v.name, v.room].some((t) => t.toLocaleLowerCase('ru').includes(q))
              ? [btn('find-lesson', days[w] + ' · ' + (i + 1) + '. ' + esc(v.name), w, 'entry')]
              : [],
          ),
        )
      : [];
    const changes = q
      ? Object.entries(data().overrides).flatMap(([d, a]) =>
          a
            .filter((v) => v && [v.name, v.room].some((t) => t.toLocaleLowerCase('ru').includes(q)))
            .map((v) => btn('find-date', dateText(d) + ' · ' + esc(v.name), d, 'entry')),
        )
      : [];
    const exams = q
      ? subjects
          .map((s, i) =>
            s.toLocaleLowerCase('ru').includes(q) ? btn('exam-sub', 'Экзамен · ' + esc(s), i, 'entry') : '',
          )
          .join('')
      : '';
    return (
      heading('Поиск') +
      searchBox() +
      (q
        ? exams +
          data().library.filter(searchMatches).map(libRow).join('') +
          features
            .filter(([k]) => k !== 'exam' || subjects.length)
            .map(([k, v]) => btn('tab', v, k, 'entry'))
            .join('') +
          lessons.join('') +
          changes.join('') +
          rows(hits, 'Совпадений в личных записях нет.')
        : '')
    );
  }
  function view(page, taskRows = rows) {
    if (lastPage !== page) {
      query = '';
      subjectFilter = '';
      lastPage = page;
    }
    const extra = extraPage(data(), page);
    if (extra) return extra;
    switch (page) {
      case 'board':
        return org.board();
      case 'drag':
        return org.dragView();
      case 'practice':
        return lab.view();
      case 'tasks':
        return tasks(taskRows);
      case 'exam':
        return exam();

      case 'stats':
        return analytics();
      case 'notes':
        return (
          heading('Заметки', 'Личный блокнот', addBtn('note')) +
          searchBox() +
          tabs(
            'notes-filter',
            [
              ['Все', 'Все'],
              ['Избранное', 'Избранное'],
            ],
            notesFilter,
          ) +
          rows(
            of('note')
              .filter((r) => searchMatches(r) && (notesFilter === 'Все' || r.star))
              .reverse(),
            'Заметок по этим условиям нет.',
          )
        );
      case 'grade':
        return diary();
      case 'events':
        return events();
      case 'focus':
        return focus();
      case 'search':
        return search();
      case 'goals':
        return (
          heading('Цели', 'Личные ориентиры', addBtn('goal')) +
          rows(sort(of('goal')), 'Добавьте первую цель и срок.')
        );
    }
  }

  async function stopFocus(expected, resume) {
    const t = data().timer;
    if (!t || (expected && expected !== t.start)) return;
    const sessions = studyDays(t);
    await ctx.update((n) => {
      n.timer = null;
      const task = n.records.find((v) => v.id === t.taskId);
      if (task && resume !== undefined) task.resume = resume;
      for (const [date, ms] of sessions) {
        if (ms < 1000) continue;
        n.records.push({
          type: 'log',
          id: crypto.randomUUID(),
          title: task?.title || (t.mode === 'watch' ? 'Секундомер' : 'Сессия концентрации'),
          ...(task ? { taskId: task.id } : {}),
          date,
          body: '',
          subject: t.subject,
          ege: t.ege,
          sessionStart: t.start,
          minutes: ms / 60000,
        });
      }
    }, 'Завершение сессии');
  }
  let finishing = false,
    lastReminder = '';
  function tick() {
    const t = data().timer;
    if (t) {
      const { left } = phase(t);
      paintEnergy(t);
      if (!left && !finishing && !ctx.busy()) {
        finishing = true;
        stopFocus(t.start)
          .then(() =>
            ctx.notify(
              t.mode === 'focus'
                ? (t.minutes >= 10 ? '🔥 ' : '') + t.minutes + ' мин концентрации! Пора отдохнуть.'
                : 'Перерыв окончен. Можно продолжать!',
            ),
          )
          .catch(ctx.error)
          .finally(() => (finishing = false));
      }
    }
    const c = local(),
      key = c.date + c.time;
    if (!native && data().reminders && key !== lastReminder) {
      lastReminder = key;
      const event = of('event').filter((r) => r.date === c.date && r.start === c.time && !r.done);
      if (event.length) ctx.notify(event.map((r) => r.title).join(' · '));
      if (c.time === '08:00') {
        const count = of('task').filter((r) => !r.done && r.date === c.date).length;
        if (count) ctx.notify('Задания на сегодня: ' + count);
      }
    }
  }
  async function action(act, x, button) {
    if ((await org.action(act, x)) || (await lab.action(act, x))) return true;
    switch (act) {
      case 'create': {
        let p = {};
        if (ctx.page() === 'exam' && examIndex !== null)
          p = {
            subject: subjects[examIndex],
            ege: true,
            kind: x === 'event' ? 'Подготовка к экзамену' : 'Домашнее задание',
          };
        if (ctx.page() === 'events' && x === 'event') p.kind = 'Личное';
        if (ctx.page() === 'home' || ctx.page() === 'exam') p.date = today();
        editor(ctx, x, '', p);
        break;
      }
      case 'record': {
        const r = records().find((v) => v.id === x);
        if (r) editor(ctx, r.type, x);
        break;
      }
      case 'erase':
        ctx.confirm('Удалить запись?', records().find((r) => r.id === x)?.title, () =>
          ctx.update((n) => {
            n.records = n.records.filter((r) => r.id !== x);
            for (const r of n.records) if (r.taskId === x) delete r.taskId;
            if (n.timer?.taskId === x) delete n.timer.taskId;
          }, 'Удаление записи'),
        );
        break;
      case 'layout':
        configure();
        break;
      case 'card-up':
      case 'card-down': {
        const row = button.closest('.layout-row'),
          other = act === 'card-up' ? row.previousElementSibling : row.nextElementSibling;
        if (other) {
          if (act === 'card-up') other.before(row);
          else other.after(row);
        }
        break;
      }
      case 'task-view':
        taskView = x;
        ctx.render();
        break;
      case 'archive-when':
        archiveWhen = x;
        archiveLimit = 30;
        ctx.render();
        break;
      case 'archive-more':
        archiveLimit += 30;
        ctx.render();
        break;
      case 'log-more':
        logLimit += 30;
        fillHistory(button.closest('.exam-log'));
        break;
      case 'task-reschedule': {
        const task = records().find((r) => r.id === x && !r.done);
        if (!task) break;
        ctx.modal(
          'Перенести срок',
          '<p>' +
            esc(task.title) +
            '</p>' +
            field('date', 'Новый срок', 'date', task.date, 'required') +
            save,
          (f) =>
            ctx.undoable(
              (n) => {
                const r = n.records.find((v) => v.id === x && !v.done);
                if (!r) throw Error('Задание изменилось.');
                r.date = f.get('date');
              },
              'Перенос срока',
              () => 'Срок перенесён',
            ),
        );
        break;
      }
      case 'task-finish':
        await ctx.undoable(
          (n) => {
            const r = n.records.find((v) => v.id === x && !v.done);
            if (!r) throw Error('Задание изменилось.');
            finishTask(n, r);
          },
          'Выполнение задания',
          () => 'Задание выполнено',
        );
        break;
      case 'task-filter':
        archiveLimit = 30;
        taskFilter = x;
        ctx.render();
        break;
      case 'late-tasks':
        taskFilter = 'Просрочено';
        taskView = 'Список';
        ctx.tab('tasks');
        break;
      case 'notes-filter':
        notesFilter = x;
        ctx.render();
        break;
      case 'cancel-completion':
        await cancelCompletion(ctx, x);
        break;
      case 'exam-choose':
      case 'exam-plus': {
        if (ctx.busy()) return true;
        const [index, kind] = x.split('|').map(Number);
        let title;
        const apply = (choice) =>
          ctx.undoable(
            (n) => {
              title = completeExam(n, index, kind, today(), choice);
            },
            'Отметка · ' + subjects[index],
            () => '✓ ' + title.slice(0, 42) + ' · +1',
          );
        if (act === 'exam-choose') {
          const pending = sort(
            schoolTasks(records(), subjects[index]).filter((r) => r.kind === kinds[kind] && !r.done),
          );
          ctx.modal(
            'Что отметить?',
            '<label>' +
              esc(subjects[index]) +
              '<select name="item">' +
              pending
                .map(
                  (r) =>
                    '<option value="' +
                    esc(r.id) +
                    '">' +
                    esc(r.title) +
                    ' · ' +
                    dateText(r.date) +
                    '</option>',
                )
                .join('') +
              '<option value="">Отдельная отметка +1</option></select></label>' +
              save,
            (f) => apply(f.get('item') || null),
          );
        } else await apply();
        break;
      }
      case 'journal-add':
        quickEvent(ctx, x);
        break;
      case 'journal-check':
        await ctx.update((n) => {
          const e = n.records.find((v) => v.type === 'event' && v.id === x);
          e.done = !e.done;
        }, 'Отметка в ежедневнике');
        break;
      case 'journal-note':
        journalNote(ctx);
        break;
      case 'journal-step':
        ctx.setDate(add(ctx.date(), +x));
        break;
      case 'journal-day':
        planView = 'День';
        ctx.setDate(x);
        break;
      case 'exam-sub':
        logLimit = 30;
        logQuery = '';
        examIndex = Number(x);
        ctx.tab('exam');
        break;
      case 'exam-back':
        examIndex = null;
        ctx.render();
        break;
      case 'exam-config':
        examSettings(ctx, examIndex);
        break;
      case 'activity-day':
        statsScope = 'День';
        ctx.setDate(x);
        break;
      case 'graduation':
        ctx.modal('Выпускной', field('date', 'Дата выпускного', 'date', data().graduation) + save, (f) =>
          ctx.update((n) => (n.graduation = f.get('date')), 'Дата выпускного'),
        );
        break;
      case 'calendar-view':
        calendarView = x;
        ctx.render();
        break;
      case 'plan-view':
        planView = x;
        ctx.render();
        break;
      case 'stats-view':
        statsScope = x;
        ctx.render();
        break;
      case 'pick-date':
        ctx.setDate(x);
        break;
      case 'find-lesson':
        calendarView = 'week';
        ctx.setDate(add(monday(today()), (Number(x) + 6) % 7));
        ctx.tab('week');
        break;
      case 'find-date':
        calendarView = 'week';
        ctx.setDate(x);
        ctx.tab('week');
        break;
      case 'month-shift': {
        const base = new Date(ctx.date().slice(0, 7) + '-01T12:00:00Z');
        base.setUTCMonth(base.getUTCMonth() + Number(x));
        ctx.setDate(base.toISOString().slice(0, 10));
        break;
      }
      case 'metric-details': {
        const [kind, start, end] = x.split('|');
        const entries = [];
        for (let day = start; day <= end; day = add(day, 1)) {
          if (kind === 'planned') {
            for (const l of daily(data(), day).entries)
              entries.push(esc(dateText(day) + ' · ' + l.name + ' · ' + l.start + '–' + l.end));
          }
          for (const r of records().filter(
            (r) =>
              r.date === day &&
              (kind === 'planned'
                ? r.type === 'event' && r.kind !== 'Личное'
                : r.type === 'log' && r.date <= today() && (kind === 'actual' || r.ege)),
          ))
            entries.push(esc(dateText(day) + ' · ' + r.title + ' · ' + fmtMin(r.minutes)));
        }
        ctx.modal(
          'Из чего сложилось время',
          entries.map((v) => '<p>' + v + '</p>').join('') || empty('За период записей нет.'),
          () => true,
        );
        break;
      }
      case 'chart-point':
        button.closest('figure').querySelector('output').textContent = x;
        break;
      case 'history':
        ctx.modal(
          'История расписания',
          data()
            .history.slice()
            .reverse()
            .map(
              (h) =>
                '<div class="entry"><span>' +
                esc(h.title) +
                '<small>' +
                esc(new Date(h.at).toLocaleString('ru-RU', { timeZone: data().zone })) +
                '</small></span></div>',
            )
            .join('') || empty('Изменения будут записываться с этой версии.'),
          () => true,
        );
        break;
      case 'focus-toggle':
        if (data().timer && phase(data().timer).left > 0)
          await ctx.update(
            (n) => togglePause(n.timer),
            paused(data().timer) ? 'Продолжение сессии' : 'Пауза',
          );
        break;
      case 'focus-start':
        if (data().timer) throw Error('Сначала завершите текущую сессию.');
        ctx.modal(
          x === 'break' ? 'Перерыв' : x === 'watch' ? 'Секундомер' : 'Таймер',
          (x === 'watch'
            ? ''
            : field(
                'minutes',
                'Длительность, мин',
                'number',
                x === 'break' ? 5 : 25,
                'required min="1" max="180"',
              )) +
            (x !== 'break'
              ? '<label>Задание<select name="task"><option value="">Свободная сессия</option>' +
                of('task')
                  .filter((v) => !v.done)
                  .map((v) => '<option value="' + esc(v.id) + '">' + esc(v.title) + '</option>')
                  .join('') +
                '</select></label>' +
                select('subject', 'Предмет', ['', ...allSubjects(data())], '') +
                '<label class="check"><input type="checkbox" name="ege">Подготовка к экзамену</label>'
              : '') +
            '<footer><button type="submit" class="primary">Начать</button></footer>',
          (f) =>
            ctx.update(
              (n) =>
                (n.timer = {
                  mode: x,
                  start: Date.now(),
                  ...(x === 'watch' ? {} : { minutes: Number(f.get('minutes')) }),
                  taskId: f.get('task') || undefined,
                  subject: n.records.find((r) => r.id === f.get('task'))?.subject || f.get('subject') || '',
                  ege: n.records.find((r) => r.id === f.get('task'))?.ege || f.has('ege'),
                }),
              x === 'watch' ? 'Запуск секундомера' : 'Запуск таймера',
            ),
        );
        break;
      case 'session-result': {
        const entry = of('log').find((r) => r.id === x);
        if (entry) sessionResult(entry);
        break;
      }
      case 'focus-stop': {
        const timer = data().timer;
        await stopFocus();
        const entry = of('log').findLast((r) => r.sessionStart === timer?.start);
        if (entry) sessionResult(entry);
        break;
      }
      default:
        return false;
    }
    return true;
  }
  function input(el) {
    if (el.id === 'subject-filter') {
      subjectFilter = el.value;
      ctx.render();
    }
    if (el.id === 'query') {
      const pos = el.selectionStart;
      archiveLimit = 30;
      query = el.value;
      ctx.render();
      const next = document.getElementById('query');
      next.focus();
      next.setSelectionRange(pos, pos);
    }
  }
  return {
    action,
    view,
    dashboard,
    calendar,
    tick,
    input,
    resetExam: () => {
      examIndex = null;
    },
  };
}
