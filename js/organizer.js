import { replan, remaining } from './insights.js';
import { finishTask, reopenTask } from './completion.js';
import { local, add, daily, minute, weekday } from './calendar.js';
import { btn, esc, field, save, section, heading, panel, empty, dateText, fmtMin } from './ui.js';
import { free, prefs, hhmm, suggestions, event, estimate, eventEnded, simulate } from './planning.js';
import { conflicts } from './records.js';
const today = () => local().date,
  uid = () => crypto.randomUUID();
const close = () => document.querySelector('dialog').close();
export function organizer(c) {
  let options = [],
    simulations = [];
  const data = () => c.data(),
    lookup = (id) => data().records.find((r) => r.id === id);
  function tomorrowCard() {
    const d = add(today(), 1),
      s = data(),
      lesson = daily(s, d).entries[0],
      items = s.records.filter((x) => x.type === 'task' && !x.done && x.date === d);
    return section(
      'Собраться на завтра',
      panel(
        '<b>' +
          dateText(d) +
          '</b><p>' +
          (lesson
            ? esc(lesson.name) +
              ' · ' +
              lesson.start +
              '<br>Выйти в ' +
              hhmm(Math.max(0, minute(lesson.start) - prefs(s).travel))
            : 'Без уроков') +
          '</p>' +
          '<details><summary>Расписание на завтра</summary>' +
          daily(s, d)
            .entries.map(
              (l) => '<p>' + esc(l.start + ' · ' + l.name + (l.room ? ' · каб. ' + l.room : '')) + '</p>',
            )
            .join('') +
          '</details>' +
          items.map((x) => btn('task-plan', esc(x.title), x.id, 'entry')).join('') +
          (s.bag?.date === d ? '<p>' + esc(s.bag.text) + '</p>' : '') +
          btn('bag', 'Что взять с собой'),
      ),
    );
  }
  function plan(id) {
    const r = lookup(id);
    if (!r) return;
    const s = data(),
      logs = s.records.filter((x) => x.taskId === id && x.type === 'log'),
      events = s.records.filter((x) => x.taskId === id && x.type === 'event'),
      forecast = estimate(s, r);
    c.modal(
      r.title,
      '<p class="hint">Сдать до ' +
        dateText(r.date) +
        ' · ' +
        esc(r.subject) +
        '</p><div class="numbers"><div class="metric"><strong>' +
        fmtMin(r.estimate || forecast.minutes) +
        '</strong><small>Оценка времени</small></div><div class="metric"><strong>' +
        fmtMin(logs.reduce((a, x) => a + x.minutes, 0)) +
        '</strong><small>Факт</small></div></div>' +
        (forecast.times.length
          ? '<p>Похожие задания: ' +
            forecast.times.join(', ') +
            ' мин. Ориентир — ' +
            forecast.minutes +
            ' мин.</p>'
          : '') +
        (r.resume ? panel('<small>Где остановился</small><p>' + esc(r.resume) + '</p>') : '') +
        '<div class="quick">' +
        btn('find-slot', 'Найти время', id, 'primary') +
        btn('task-focus', 'Начать фокус', id) +
        btn('task-done', r.done ? 'Открыть снова' : 'Завершить', id) +
        '</div>' +
        section(
          'Шаги',
          (r.steps || [])
            .map((t, i) => btn('step-toggle', (t.done ? '✓ ' : '○ ') + esc(t.title), id + '|' + i, 'entry'))
            .join('') + btn('step-edit', 'Изменить шаги', id),
        ) +
        section(
          'Рабочие интервалы',
          events.length
            ? events
                .map((x) =>
                  btn(
                    'record',
                    dateText(x.date) + ' · ' + x.start + ' · ' + fmtMin(x.minutes),
                    x.id,
                    'entry',
                  ),
                )
                .join('')
            : empty('Пока нет интервалов.'),
        ) +
        btn('record', 'Изменить задание', id),
      () => true,
    );
  }
  function findSlot(id) {
    const r = lookup(id),
      s = data(),
      forecast = estimate(s, r),
      first = today(),
      last = r.date < first ? add(first, 6) : r.date;
    function list() {
      const f = new FormData(document.querySelector('dialog form')),
        a = f.get('from'),
        b = f.get('to'),
        m = Number(f.get('minutes'));
      options = [];
      if (a && b && b >= a && a >= today() && m >= 1 && m <= 600) options = suggestions(s, r, a, b, m);
      document.querySelector('#slots').innerHTML = options.length
        ? options
            .map((v, i) =>
              btn(
                'use-slot',
                v
                  .map((x) => dateText(x.date) + ' · ' + x.start + '–' + hhmm(minute(x.start) + x.minutes))
                  .join('<br>'),
                id + '|' + i,
                'entry',
              ),
            )
            .join('')
        : empty('В этом диапазоне нет подходящих окон. Измените длительность или даты.');
    }
    c.modal(
      'Найти время',
      field('minutes', 'Нужно минут', 'number', r.estimate || forecast.minutes, 'min="1" max="600"') +
        '<div class="grid2">' +
        field('from', 'Искать с', 'date', first) +
        field('to', 'До', 'date', last) +
        '</div><p class="hint">Учитываются уроки, дорога и события. Поиск до 91 дня.</p><div id="slots"></div>',
      () => false,
    );
    document.querySelector('dialog form').oninput = list;
    list();
  }
  function workload() {
    const s = data(),
      d = c.date(),
      first = add(d, -((weekday(d) + 6) % 7)),
      tasks = s.records.filter((r) => r.type === 'task' && !r.done);
    return Array.from({ length: 7 }, (_, i) => {
      const day = add(first, i),
        capacity = free(s, day).reduce((a, [x, y]) => a + y - x, 0),
        scheduled = s.records
          .filter((x) => x.type === 'event' && x.date === day)
          .reduce((a, x) => a + x.minutes, 0);
      const need = tasks
        .filter((t) => t.date === day)
        .reduce((a, t) => {
          const planned = s.records
            .filter((x) => x.taskId === t.id && x.type === 'event' && !eventEnded(x) && x.date <= day)
            .reduce((total, x) => total + x.minutes, 0);
          return a + Math.max(0, remaining(s, t) - planned);
        }, 0);
      const used = s.records
        .filter((x) => x.type === 'event' && x.date === day && x.kind !== 'Личное')
        .reduce((a, x) => a + x.minutes, 0);
      const available = Math.min(capacity, Math.max(0, (s.planning?.limit || 1440) - used));
      return (
        '<div class="load-row"><b>' +
        dateText(day) +
        '</b><span>' +
        fmtMin(available) +
        ' свободно</span><small>События: ' +
        fmtMin(scheduled) +
        ' · к сроку без плана: ' +
        fmtMin(need) +
        (need > available ? ' · не хватает ' + fmtMin(need - available) : '') +
        '</small><meter value="' +
        Math.min(1, need / (available || 1)) +
        '" min="0" max="1"></meter></div>'
      );
    }).join('');
  }
  function board() {
    const s = data(),
      unfinished = s.records.filter((r) => r.type === 'task' && !r.done),
      missed = unfinished.filter(
        (t) =>
          t.date < today() ||
          (s.records.some((e) => e.type === 'event' && e.taskId === t.id && eventEnded(e)) &&
            !s.records.some((e) => e.type === 'event' && e.taskId === t.id && !eventEnded(e))),
      );
    return (
      heading('План недели', 'Рабочие окна и сроки') +
      '<div class="quick">' +
      btn('replan', 'День пошёл не по плану') +
      btn('simulate', 'Репетиция недели', '', 'primary') +
      btn('availability', 'Часы и дорога') +
      btn('tab', 'Перенос на шкале', 'drag') +
      '</div>' +
      field('plan-anchor', 'Неделя даты', 'date', c.date(), 'id="date"') +
      plannerLook() +
      section('Нагрузка', panel(workload())) +
      section(
        'Перепланировать',
        missed.length
          ? missed.map((t) => btn('find-slot', esc(t.title), t.id, 'entry')).join('')
          : empty('Пропущенных дел нет.'),
      ) +
      section(
        'Открытые задания',
        unfinished.length
          ? unfinished.map((t) => btn('task-plan', esc(t.title), t.id, 'entry')).join('')
          : empty('Все задания выполнены.'),
      ) +
      tomorrowCard()
    );
  }
  function plannerLook() {
    const v = data().look?.view || 'Лента',
      d = c.date(),
      items = data()
        .records.filter((r) => r.type === 'event' && r.date === d)
        .sort((a, b) => a.start.localeCompare(b.start));
    if (v === 'Шкала') {
      const lines = [
        ...daily(data(), d).entries.map((x) => ({ start: x.start, title: x.name })),
        ...items,
      ].sort((a, b) => a.start.localeCompare(b.start));
      return section(
        'Шкала дня',
        panel(
          lines
            .map(
              (x) =>
                '<div class="timeline-item"><time>' +
                x.start +
                '</time><span>' +
                esc(x.title) +
                '</span></div>',
            )
            .join('') || 'День свободен',
        ),
        btn('tab', 'Перенос', 'drag'),
      );
    }
    if (v === 'Ежедневник')
      return section(
        'Ежедневник',
        panel(
          [...daily(data(), d).entries.map((x) => [x.start, x.name]), ...items.map((r) => [r.start, r.title])]
            .sort((a, b) => a[0].localeCompare(b[0]))
            .map(([t, n]) => '<p class="ruled">' + t + ' · ' + esc(n) + '</p>')
            .join('') || 'День свободен',
        ),
      );
    const next = items.find((r) => !eventEnded(r));
    return next
      ? section(
          'Следующее дело',
          btn(
            'record',
            '<span><small>' +
              next.start +
              ' · ' +
              fmtMin(next.minutes) +
              '</small><strong>' +
              esc(next.title) +
              '</strong></span>',
            next.id,
            'entry',
          ),
        )
      : '';
  }
  function rehearsal() {
    simulations = [];
    c.modal(
      'Репетиция недели',
      field('title', 'Новое событие', 'text', 'Вебинар', 'required maxlength="180"') +
        field('date', 'Дата варианта А', 'date', c.date(), 'required') +
        field('dateB', 'Дата варианта Б', 'date', add(c.date(), 1), 'required') +
        '<div class="grid2">' +
        field('a', 'Вариант А', 'time', '16:00', 'required') +
        field('b', 'Вариант Б', 'time', '18:00', 'required') +
        '</div>' +
        field('minutes', 'Длительность, мин', 'number', 90, 'required min="1" max="600"') +
        '<button class="primary">Сравнить варианты</button><div id="variants"></div>',
      (f) => {
        const result = ['a', 'b'].map((k, i) => {
          try {
            const e = {
              id: uid(),
              type: 'event',
              title: f.get('title').trim(),
              date: f.get(k === 'a' ? 'date' : 'dateB'),
              start: f.get(k),
              minutes: Number(f.get('minutes')),
              kind: 'Подготовка к экзамену',
              subject: '',
              body: '',
              priority: 'Обычный',
            };
            const scenario = simulate(data(), e);
            simulations[i] = scenario;
            return panel(
              '<b>' +
                dateText(e.date) +
                ' · ' +
                e.start +
                ' · ' +
                esc(e.title) +
                '</b><small>Свободно после: ' +
                fmtMin(free(scenario.shadow, e.date).reduce((a, [x, y]) => a + y - x, 0)) +
                '</small><p>' +
                (!scenario.moves.length && !scenario.unplaced.length
                  ? 'Переносы не нужны.'
                  : scenario.moves
                      .map((m) => esc(m.title) + ' → ' + dateText(m.date) + ' ' + m.start)
                      .join('<br>')) +
                '</p><p class="hint">' +
                (scenario.fits.length ? 'Успеваю к сроку: ' + scenario.fits.map(esc).join(', ') + '. ' : '') +
                (scenario.tight.length
                  ? 'Требуют другого плана: ' + scenario.tight.map(esc).join(', ')
                  : '') +
                '</p>' +
                (scenario.unplaced.length
                  ? 'Без окна до срока: ' + scenario.unplaced.map(esc).join(', ')
                  : btn('apply-sim', 'Применить вариант', i)),
            );
          } catch (e) {
            return empty(esc(f.get(k)) + ' · ' + e.message);
          }
        });
        document.querySelector('#variants').innerHTML = result.join('');
        return false;
      },
    );
    document.querySelector('dialog form').oninput = () => {
      simulations = [];
      document.querySelector('#variants').innerHTML = '';
    };
  }
  function dragView() {
    const d = c.date(),
      s = data(),
      lessons = daily(s, d).entries,
      events = s.records.filter((x) => x.type === 'event' && x.date === d),
      base = Math.min(7 * 60, ...lessons.map((x) => minute(x.start)), ...events.map((x) => minute(x.start))),
      end = Math.max(
        22 * 60,
        ...events.map((x) => minute(x.start) + x.minutes),
        ...lessons.map((x) => minute(x.end)),
      );
    return (
      heading('Шкала дня', 'Удерживайте ручку ↕ для переноса') +
      field('day', 'Дата', 'date', d, 'id="date"') +
      '<div id="rail" data-base="' +
      base +
      '" style="height:' +
      (end - base) +
      'px">' +
      Array.from(
        { length: Math.ceil((end - base) / 60) },
        (_, i) => '<small style="top:' + i * 60 + 'px">' + hhmm(base + i * 60) + '</small>',
      ).join('') +
      lessons
        .map(
          (x) =>
            '<div class="rail-block fixed" style="top:' +
            (minute(x.start) - base) +
            'px;height:' +
            Math.max(12, minute(x.end) - minute(x.start)) +
            'px">' +
            esc(x.name) +
            '</div>',
        )
        .join('') +
      events
        .map(
          (x) =>
            '<div class="rail-block movable" style="top:' +
            (minute(x.start) - base) +
            'px;height:' +
            Math.max(18, x.minutes) +
            'px"><button type="button" class="handle" aria-label="Перетащить ' +
            esc(x.title) +
            '" data-drag="' +
            esc(x.id) +
            '">↕</button>' +
            btn('record', x.start + ' ' + esc(x.title), x.id) +
            '</div>',
        )
        .join('') +
      '</div>'
    );
  }
  function drag(e) {
    const h = e.target.closest('[data-drag]');
    if (!h) return;
    const el = h.parentElement,
      rail = el.parentElement,
      r = lookup(h.dataset.drag),
      base = Number(rail.dataset.base),
      top = minute(r.start) - base,
      y = e.clientY;
    let position = minute(r.start);
    h.setPointerCapture(e.pointerId);
    el.classList.add('lift');
    rail.classList.add('dragging');
    const move = (ev) => {
      position = Math.max(
        base,
        Math.min(base + rail.clientHeight - r.minutes, Math.round((top + base + ev.clientY - y) / 5) * 5),
      );
      el.style.top = position - base + 'px';
      h.textContent = hhmm(position);
      el.classList.toggle('clash', !!conflicts(data(), { ...r, start: hhmm(position) }));
    };
    const finish = async (ev) => {
      h.onpointermove = h.onpointerup = h.onpointercancel = null;
      try {
        if (ev.type !== 'pointercancel' && position !== minute(r.start)) {
          const x = { ...r, start: hhmm(position) },
            clash = conflicts(data(), x);
          if (clash) throw Error('Это время занято: ' + clash.title);
          await c.update(
            (n) =>
              Object.assign(
                n.records.find((t) => t.id === r.id),
                x,
              ),
            'Перенос на шкале',
          );
        }
      } catch (err) {
        c.error(err);
      } finally {
        c.render();
      }
    };
    h.onpointermove = move;
    h.onpointerup = finish;
    h.onpointercancel = finish;
  }
  async function action(act, x) {
    const r = lookup(x);
    switch (act) {
      case 'task-plan':
        plan(x);
        break;
      case 'find-slot':
        findSlot(x);
        break;
      case 'use-slot': {
        const [id, i] = x.split('|'),
          slots = options[+i];
        if (!slots) return true;
        await c.update((n) => {
          for (const t of slots) {
            const e = event(lookup(id), t);
            if (conflicts(n, e)) throw Error('Это окно уже занято.');
            n.records.push(e);
          }
        }, 'Запланировать работу');
        plan(id);
        break;
      }
      case 'step-edit':
        c.modal(
          'Шаги и длительность',
          field(
            'estimate',
            'Оценка, мин',
            'number',
            r.estimate || estimate(data(), r).minutes,
            'required min="1" max="600"',
          ) +
            '<label>Каждый шаг с новой строки<textarea name="steps" maxlength="4000">' +
            esc((r.steps || []).map((t) => t.title).join('\n')) +
            '</textarea></label>' +
            save,
          (f) =>
            c.update((n) => {
              const t = n.records.find((v) => v.id === x);
              t.estimate = Number(f.get('estimate'));
              t.steps = f
                .get('steps')
                .split('\n')
                .map((l) => l.trim())
                .filter(Boolean)
                .map((title) => ({ title, done: t.steps?.find((v) => v.title === title)?.done || false }));
            }, 'Шаги задания'),
        );
        break;
      case 'step-toggle': {
        const [id, i] = x.split('|');
        await c.update((n) => {
          const t = n.records.find((v) => v.id === id).steps[+i];
          t.done = !t.done;
        }, 'Шаг задания');
        plan(id);
        break;
      }
      case 'task-focus':
        if (data().timer) throw Error('Сначала завершите текущую сессию.');
        c.modal(
          'Фокус · ' + r.title,
          (r.resume ? panel('В прошлый раз: ' + esc(r.resume)) : '') +
            field('minutes', 'Минуты', 'number', 25, 'required min="1" max="180"') +
            save,
          async (f) => {
            await c.update(
              (n) =>
                (n.timer = {
                  mode: 'focus',
                  start: Date.now(),
                  minutes: Number(f.get('minutes')),
                  taskId: x,
                  subject: r.subject,
                  ege: r.ege,
                }),
              'Фокус по заданию',
            );
            c.tab('focus');
          },
        );
        break;
      case 'task-pause': {
        const id = data().timer?.taskId;
        if (!id) break;
        c.modal(
          'Где остановился?',
          field('resume', 'С чего продолжить', 'text', lookup(id)?.resume || '', 'maxlength="300"') + save,
          async (f) => {
            await c.stop(f.get('resume'));
            c.tab('tasks');
          },
        );
        break;
      }
      case 'task-done': {
        const done = !r.done;
        if (
          done &&
          document.documentElement.dataset.motion !== '1' &&
          !matchMedia('(prefers-reduced-motion: reduce)').matches
        ) {
          const b = document.querySelector('[data-act="task-done"]');
          if (b) {
            b.textContent = '✓ Выполнено';
            await b.animate(
              [{ transform: 'scale(1)' }, { transform: 'scale(1.05)' }, { transform: 'scale(1)' }],
              { duration: 190 },
            ).finished;
          }
        }
        await c.undoable(
          (n) => {
            const task = n.records.find((t) => t.id === x);
            if (done) finishTask(n, task);
            else reopenTask(task);
          },
          'Статус задания',
          () => (done ? 'Задание выполнено' : 'Задание снова открыто'),
          'Отменить',
          'undo-task',
        );
        close();
        break;
      }
      case 'replan': {
        replan(c);
        break;
      }
      case 'availability': {
        const p = prefs(data());
        c.modal(
          'Часы планирования',
          field('start', 'Начинать не раньше', 'time', p.start, 'required') +
            field('end', 'Заканчивать до', 'time', p.end, 'required') +
            '<label class="check"><input type="checkbox" name="windows" ' +
            (p.windows ? 'checked' : '') +
            '>Использовать утро и окна между уроками</label>' +
            field('lunchStart', 'Начало отдыха', 'time', p.lunchStart || '') +
            field('lunchEnd', 'Конец отдыха', 'time', p.lunchEnd || '') +
            field(
              'limit',
              'Лимит запланированных занятий в день, мин',
              'number',
              p.limit || '',
              'min="1" max="1440"',
            ) +
            field('travel', 'Дорога в одну сторону, мин', 'number', p.travel, 'required min="0" max="240"') +
            save,
          (f) => {
            if (
              (f.get('lunchStart') || f.get('lunchEnd')) &&
              !(f.get('lunchStart') && f.get('lunchStart') < f.get('lunchEnd'))
            )
              throw Error('Укажите начало и конец отдыха.');
            if (f.get('start') >= f.get('end')) throw Error('Проверьте границы времени.');
            return c.update(
              (n) =>
                (n.planning = {
                  limit: Number(f.get('limit')) || undefined,
                  windows: f.has('windows'),
                  lunchStart: f.get('lunchStart'),
                  lunchEnd: f.get('lunchEnd'),
                  start: f.get('start'),
                  end: f.get('end'),
                  travel: Number(f.get('travel')),
                }),
              'Часы планирования',
            );
          },
        );
        break;
      }
      case 'bag':
        c.modal(
          'Что взять завтра',
          field(
            'text',
            'Вещи',
            'text',
            data().bag?.date === add(today(), 1) ? data().bag.text : '',
            'maxlength="400"',
          ) + save,
          (f) => c.update((n) => (n.bag = { date: add(today(), 1), text: f.get('text') }), 'План на завтра'),
        );
        break;
      case 'simulate':
        rehearsal();
        break;
      case 'apply-sim': {
        const q = simulations[+x];
        if (!q) break;
        await c.update((n) => {
          const again = simulate(n, q.addition);
          if (again.unplaced.length) throw Error('План изменился. Повторите сравнение.');
          n.records = again.shadow.records;
        }, 'Репетиция недели');
        close();
        break;
      }
      default:
        return false;
    }
    return true;
  }
  return { action, board, tomorrowCard, dragView, drag };
}
