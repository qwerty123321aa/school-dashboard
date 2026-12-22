import { androidUpdates, updatePanel, autoCheck } from './android-updates.js';
import { syncAgenda } from './native-agenda.js';
import { attachTaskList } from '../src/components/TaskList.tsx';
import { mountDaySlots } from '../src/components/DaySlots.tsx';
import { native, connect, alertNow, allowNotifications } from '../src/native/bridge.ts';
import { download } from './share.js';
import { attachHeader } from '../src/components/Masthead.tsx';
import { attachNavigation } from '../src/components/Navigation.tsx';
import { schoolArt, schoolPicker, applySchool, schools } from './schools.js';
import { resolveScheduleMoves } from './schedule-conflicts.js';
import { exchange, bindLessons, dayEditor } from './day-edit.js';
import { identity, editPhoto } from './portrait.js';
import { paintEnergy, bindLandscape } from './energy.js';
import { paintTime } from './faces.js';
import { preventNewOverlaps, template, even, setZone, ZONE } from './calendar.js';
import { subjects } from './model.js';
import { blank } from './schema.js';
import { onboarding } from './setup.js';
import { extraAction } from './hub.js';
import { select, heading } from './ui.js';
import { variant, variants, themes, preference, sticker } from './land.js';
import { roster, profile, profileName, switchProfile, setName, createProfile } from './profiles.js';
import { applyWallpaper } from './wallpaper.js';
import { atelier, applyLook, look } from './atelier.js';
import {
  initial,
  days,
  short,
  local,
  add,
  weekday,
  label,
  minute,
  validDate,
  validBells,
  lessons,
  bells,
  daily,
  state,
  tomorrow,
} from './calendar.js';
import { open, persist, restore, backups, refresh, listen, recoverFromFile } from './database.js';
import { migrate, validate } from './model.js';
import { subjectBadge, picker } from './subject-icons.js';
import { studio } from './studio.js';
import { esc, btn, icon, field, save as formSave } from './ui.js';
const $ = (selector) => document.querySelector(selector);
const dateTitle = (d) => label(d, { day: 'numeric', month: 'long' });
let data,
  pending = null,
  blocked = false;
let page = 'home',
  chosen = local().date,
  scope = 'date',
  signature = '',
  timer,
  toastTimer,
  saveForm;
const app = $('#app'),
  nav = $('#nav'),
  renderTabs = attachNavigation(nav),
  renderHeader = attachHeader(),
  taskList = attachTaskList(),
  sheet = $('#sheet');
let revertLatest;
async function undoable(fn, title, message, label = 'Отменить', action = 'undo-latest') {
  const before = data;
  await update(fn, title);
  const after = data;
  revertLatest = () => {
    if (data !== after) throw Error('Данные уже изменились.');
    return update((n) => {
      for (const key of ['records', 'week', 'second', 'overrides'])
        if (before[key] !== undefined) n[key] = before[key];
    }, 'Отмена · ' + title);
  };
  toast(message(), 6500);
  $('#toast').insertAdjacentHTML('beforeend', btn(action, label));
}
function toast(msg, delay = 3400) {
  const el = $('#toast');
  el.textContent = msg;
  el.style.display = 'block';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.style.display = '';
    revertLatest = null;
  }, delay);
}
function scheduleHistory(old, n) {
  const changes = [];
  if (JSON.stringify(old.second) !== JSON.stringify(n.second)) changes.push('Чётная неделя');
  const note = (loc, a, b) => {
    if (JSON.stringify(a) === JSON.stringify(b)) return;
    if (loc.endsWith('уроки') || loc.endsWith('звонки')) {
      const format = (v) =>
        typeof v === 'string' ? v : v?.name ? v.name + (v.room ? ' · ' + v.room : '') : 'свободно';
      const previous = a ?? [],
        next = b ?? [];
      if (!a || !b) {
        changes.push(loc + (b ? ' · своё расписание' : ' · возврат к шаблону'));
        return;
      }
      for (let i = 0; i < Math.max(previous.length, next.length); i++) {
        if (JSON.stringify(previous[i]) !== JSON.stringify(next[i]))
          changes.push(loc + ' ' + (i + 1) + ': ' + format(previous[i]) + ' → ' + format(next[i]));
      }
    } else changes.push(loc);
  };
  for (let w = 0; w < 7; w++) {
    note(days[w] + ' · уроки', old.week[w], n.week[w]);
    note(days[w] + ' · звонки', old.bells[w], n.bells[w]);
    note(days[w] + ' · утреннее занятие', old.morning[w], n.morning[w]);
  }
  for (const [k, name] of Object.entries({
    overrides: 'уроки',
    specialBells: 'звонки',
    dayMode: 'тип дня',
    morningDates: 'утреннее занятие',
  })) {
    for (const d of new Set([...Object.keys(old[k] ?? {}), ...Object.keys(n[k] ?? {})]))
      note(d + ' · ' + name, old[k]?.[d], n[k]?.[d]);
  }
  note('Чередование недель', old.alternate, n.alternate);
  note('Выходные', old.off, n.off);
  note('Каникулы', old.holidays, n.holidays);
  return changes.join(' / ');
}
async function update(fn, title) {
  const baseline = data;
  const n = structuredClone(data);
  fn(n);
  const taskCounts = (state, name, mode) => {
    const items = state.records.filter(
      (r) => r.type === 'task' && r.ege && r.subject === name && (!r.examMode || r.examMode === mode),
    );
    return [items.filter((r) => r.done).length, items.length];
  };
  for (const course of n.exam) {
    if (n.mode !== data.mode) break;
    const [done, total] = taskCounts(n, course.name, n.mode);
    const [oldDone, oldTotal] = taskCounts(data, course.name, n.mode);
    if (done !== oldDone || total !== oldTotal)
      course.progressNote =
        'Задания · было ' +
        oldDone +
        ' из ' +
        oldTotal +
        ', теперь ' +
        done +
        ' из ' +
        total +
        '. ' +
        (title || 'Список изменён');
  }
  const change = scheduleHistory(data, n);
  if (change) {
    preventNewOverlaps(data, n);
    await resolveScheduleMoves(baseline, n);
    if (baseline !== data) throw Error('Расписание успело измениться. Повторите правку.');
    n.history.push({ at: Date.now(), title: change.slice(0, 500) });
  }
  return replace(n, title || change || 'Настройки');
}
function replace(n, title = 'Восстановление данных') {
  if (blocked)
    throw Error(
      'Запись изменена в другом окне. Скопируйте нужный текст, закройте форму и откройте её заново.',
    );
  if (pending) throw Error('Дождитесь окончания сохранения.');
  if (title !== 'Восстановление данных')
    n.actions = [...(n.actions || []).slice(-199), { at: Date.now(), title: title.slice(0, 500) }];
  validate(n);
  pending = persist(n, title)
    .then(() => {
      data = n;
      render();
      if (n.ready) toast('Сохранено');
      return true;
    })
    .finally(() => {
      pending = null;
    });
  return pending;
}
function theme() {
  if (data.zone !== ZONE) {
    setZone(data.zone);
    chosen = local().date;
  }
  subjects.splice(0, subjects.length, ...data.exam.map((x) => x.name));
  document.documentElement.dataset.density = data.density || (data.compact ? 'Компактная' : 'Обычная');
  applyLook(data);
  const palette = variant(data);
  const light = palette === 'light';
  const { bg, card, ink, accent, on } = variants[palette];
  applyWallpaper(data.wallpaper, palette);
  document.documentElement.dataset.theme = palette;
  const r = document.documentElement;
  r.style.fontSize = data.scale + '%';
  r.style.setProperty(
    '--family',
    data.font === 'Manrope' ? 'Manrope,system-ui' : data.font === 'Georgia' ? 'Georgia,serif' : 'system-ui',
  );
  r.dataset.page = page;
  r.toggleAttribute('data-bright', light);
  r.toggleAttribute('data-large', data.scale > 110);
  r.toggleAttribute('data-faint', data.wallpaper?.transparency > 52);
  for (const [k, v] of Object.entries({
    '--fg-a': accent,
    '--bg': bg,
    '--card': card,
    '--ink': ink,
    '--a': accent,
    '--on-a': on,
    '--r': '22px',
    '--pad': data.compact ? '11px' : '18px',
  }))
    r.style.setProperty(k, v);
  r.style.colorScheme = light ? 'light' : 'dark';
  for (const name of [
    'el-decor',
    'el-wash',
    'el-action',
    'el-action-text',
    'land-lime',
    'land-violet',
    'sd-highlight',
    'sd-surface',
  ])
    r.style.removeProperty('--' + name);
  document.querySelector('meta[name=theme-color]').content = applySchool(r, r.dataset.school, palette) || bg;
}
function modal(title, body, handler) {
  sheet.innerHTML =
    '<header><h2>' +
    esc(title) +
    '</h2>' +
    btn('close', 'Закрыть', '', 'smallbtn') +
    '</header><form>' +
    body +
    '<p class="error" role="alert"></p></form>';
  saveForm = handler;
  sheet.scrollTop = 0;
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}
function error(e) {
  if (sheet.open) sheet.querySelector('.error').textContent = e.message;
  else toast(e.message);
}
sheet.onsubmit = async (e) => {
  e.preventDefault();
  if (pending) return;
  try {
    const result = saveForm(new FormData(e.target));
    const ok = await result;
    if (pending) await pending;
    if (ok !== false && sheet.contains(e.target)) sheet.close();
  } catch (err) {
    error(err);
  }
};
const save = '<footer><button class="primary" type="submit">Сохранить</button></footer>';
function confirmAction(title, desc, fn) {
  modal(
    title,
    '<p class="hint">' + esc(desc) + '</p><footer><button class="primary">Подтвердить</button></footer>',
    fn,
  );
}
function colors(name) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return 'hsl(' + h + ' 65% 68%)';
}
function row(item, i, interval, selected = false, editable = false) {
  const tag = editable ? 'button' : 'div',
    subject = item?.name ?? 'Добавить предмет',
    attr = editable ? ' type="button" data-act="edit" data-x="' + i + '"' : '';
  return (
    '<' +
    tag +
    attr +
    ' class="lesson ' +
    (selected ? 'current' : '') +
    '" style="--subject:' +
    colors(subject) +
    '"><span class="num">' +
    (i < 0 ? '•' : i + 1) +
    '</span>' +
    (item ? subjectBadge(subject, data) : '<span class="slot-plus">+</span>') +
    '<span><b>' +
    esc(subject) +
    '</b>' +
    (item?.room ? '<small>Каб. ' + esc(item.room) + '</small>' : '') +
    '</span><span class="tick">' +
    esc(interval.replace('-', '–')) +
    '</span></' +
    tag +
    '>'
  );
}
const labels = {
  before: 'До занятий',
  active: 'Сейчас',
  break: 'Перемена',
  done: 'Учебный день завершён',
  off: 'Выходной',
  holiday: 'Каникулы',
};
function home(c, s) {
  const future = !s.next ? tomorrow(data, c.date) : null;
  const next = s.next ?? future?.entry;
  const title =
    s.active?.name ??
    {
      before: 'До первого занятия',
      break: 'Перемена',
      done: 'Уроки закончились',
      off: 'Выходной день',
      holiday: s.holiday?.name || 'Каникулы',
    }[s.kind];
  const detail = s.active
    ? (s.active.slot ? 'Урок ' + s.active.slot : 'Утреннее занятие') +
      (s.active.room ? ' · Каб. ' + esc(s.active.room) : '') +
      '<br>' +
      s.active.start +
      '–' +
      s.active.end +
      (s.next ? '<br>Перемена · ' + (minute(s.next.start) - minute(s.active.end)) + ' мин' : '')
    : s.kind === 'break'
      ? 'До начала следующего урока'
      : s.kind === 'before'
        ? 'Начало в ' + s.first.start
        : s.kind === 'holiday'
          ? 'До ' + dateTitle(s.holiday.to) + ' включительно'
          : s.kind === 'done'
            ? 'Последний звонок в ' + s.last.end
            : 'Занятий по расписанию нет';
  const nextLine = next
    ? '<div class="next"><small>Далее' +
      (future ? ' · ' + dateTitle(future.date) : '') +
      ' · ' +
      next.start +
      '</small><h3>' +
      subjectBadge(next.name, data) +
      ' ' +
      esc(next.name) +
      '</h3></div>'
    : '';
  const items = s.entries.map((v) => row(v, v.slot - 1, v.start + '-' + v.end, v === s.active)).join('');
  return (
    '<span class="eyebrow">' +
    days[weekday(c.date)] +
    '</span><h1>' +
    dateTitle(c.date) +
    '</h1><article class="hero"><div class="hero-main"><div><span class="eyebrow"><i class="dot"></i>' +
    labels[s.kind] +
    '</span><h2>' +
    (s.active ? subjectBadge(s.active.name, data) + ' ' : '') +
    esc(title) +
    '</h2><p class="minor">' +
    detail +
    '</p></div><div class="dial"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="53"/><circle id="arc" cx="60" cy="60" r="53" pathLength="100" stroke-dasharray="100"/></svg><strong id="count"></strong><small>' +
    (s.until !== null ? 'до звонка' : 'уроков сегодня') +
    '</small></div></div>' +
    nextLine +
    '</article>' +
    (s.total
      ? '<div class="sectionhead"><h2>Учебный день</h2><small id="remaining"></small></div><div class="card"><div class="spread"><strong>' +
        s.completed +
        ' из ' +
        s.total +
        ' завершено</strong><span id="percent"></span></div><div class="bar"><i id="progress"></i></div><div class="meter-foot"><span>Осталось уроков: ' +
        (s.total - s.completed) +
        '</span><span>До ' +
        s.last.end +
        '</span></div></div>'
      : '') +
    '<div class="sectionhead"><h2>На сегодня</h2>' +
    btn('open-today', 'Изменить', '', 'smallbtn') +
    '</div><section class="list">' +
    (items ||
      (data.week.flat().some(Boolean)
        ? '<p class="blank">На этот день уроков нет.</p>'
        : btn('photo', 'Импорт расписания') + btn('tab', 'Настроить звонки', 'bells'))) +
    '</section>'
  );
}
function dayControls() {
  const today = local().date,
    monday = add(chosen, -((weekday(chosen) + 6) % 7));
  return (
    '<div class="week-step"><button type="button" aria-label="Предыдущая неделя" data-act="shift" data-x="-7">‹</button>' +
    '<input aria-label="Выбрать дату" type="date" id="date" min="2000-01-01" max="2199-12-31" value="' +
    chosen +
    '">' +
    '<button type="button" aria-label="Следующая неделя" data-act="shift" data-x="7">›</button>' +
    '</div><div class="chips">' +
    [0, 1, 2, 3, 4, 5, 6]
      .map((i) => {
        const d = add(monday, i);
        return btn(
          'day',
          short[weekday(d)] + '<br>' + Number(d.slice(-2)),
          d,
          (d === chosen ? 'selected ' : '') + (d === today ? 'today' : ''),
        );
      })
      .join('') +
    '</div><div class="tools" aria-label="Область редактирования">' +
    btn('scope', 'Только эта дата', 'date', scope === 'date' ? 'selected' : '') +
    btn(
      'scope',
      data.alternate ? (even(chosen) ? 'Чётные недели' : 'Нечётные недели') : 'Каждую неделю',
      'week',
      scope === 'week' ? 'selected' : '',
    ) +
    '</div>'
  );
}
function planner(isBells, c, tools = '') {
  const w = weekday(chosen),
    weekly = scope === 'week',
    slots = weekly ? template(data, chosen).bells[w] : bells(data, chosen),
    items = weekly ? template(data, chosen).week[w] : lessons(data, chosen);
  const day = daily(data, chosen),
    notice =
      !weekly && day.kind === 'holiday'
        ? 'Каникулы · ' + esc(day.holiday.name)
        : !weekly && day.kind === 'off'
          ? 'Выходной по календарю'
          : '';
  const title = isBells ? 'Звонки' : 'Расписание',
    secs = c.sec / 60;
  const morning = daily(
    {
      ...data,
      off: [],
      holidays: [],
      dayMode: {},
      ...(weekly ? { overrides: {}, specialBells: {}, morningDates: {} } : {}),
    },
    chosen,
  ).entries.find((x) => x.slot === 0);
  const live =
    chosen === c.date && !notice && (!weekly || (!data.specialBells[chosen] && !data.overrides[chosen]));
  const list = slots
    .map((range, i) => {
      const [a, b] = range.split('-'),
        start = minute(a),
        end = minute(b),
        active = live && secs >= start && secs < end;
      if (!isBells) return row(items[i], i, range, active, true);
      const following = slots[i + 1]?.split('-')[0],
        pause = following ? minute(following) - end : 0;
      return (
        '<div class="bell ' +
        (active ? 'current' : '') +
        '"><div class="spread"><b>Урок ' +
        (i + 1) +
        '</b><strong>' +
        a +
        '–' +
        b +
        '</strong></div><small>' +
        (end - start) +
        ' мин</small></div>' +
        (pause
          ? '<div class="bell ' +
            (live && secs >= end && secs < minute(following) ? 'current' : '') +
            '"><div class="spread"><small>Перемена · ' +
            pause +
            ' мин</small><small>' +
            b +
            '–' +
            following +
            '</small></div></div>'
          : '')
      );
    })
    .join('');
  const override = isBells ? data.specialBells[chosen] : data.overrides[chosen];
  const customized =
    !weekly &&
    !isBells &&
    (data.specialBells[chosen] || data.dayMode?.[chosen] || Object.hasOwn(data.morningDates, chosen));
  return (
    heading(
      title,
      data.shift + ' смена' + (data.alternate ? (even(chosen) ? ' · чётная' : ' · нечётная') : ''),
    ) +
    tools +
    dayControls() +
    '<div class="sectionhead"><h2>' +
    days[w] +
    '</h2><small>' +
    (weekly ? 'Шаблон недели' : dateTitle(chosen)) +
    '</small></div>' +
    (!isBells
      ? '<div class="day-hint">' +
        btn('day-editor', 'Изменить день') +
        '<small>Зажмите урок и перетащите на другую строку</small></div>'
      : '') +
    (notice ? '<p class="hint">' + notice + '</p>' : '') +
    '<div class="list">' +
    (morning
      ? row(
          morning,
          -1,
          morning.start + '-' + morning.end,
          live && secs >= minute(morning.start) && secs < minute(morning.end),
        )
      : '') +
    (list || '<div class="blank">Интервалов пока нет.</div>') +
    '</div><div class="tools">' +
    btn('morning', 'Нулевое занятие') +
    (isBells ? btn('bell-template', 'Шаблон звонков') + btn('photo', 'Импорт звонков', '6') : '') +
    btn('edit-bells', isBells ? 'Изменить звонки' : 'Настроить интервалы') +
    (!weekly ? btn('day-mode', 'Тип дня') : '') +
    (!weekly && override
      ? btn('revert', isBells ? 'Вернуть обычные звонки' : 'Вернуть предметы по шаблону')
      : '') +
    (customized ? btn('revert-day', 'Вернуть весь день по шаблону') : '') +
    '</div>'
  );
}
function updateUI() {
  return { sheet, modal, esc, ready: async () => { if (pending) await pending; if (blocked) throw Error('Откройте приложение заново.'); } };
}
function settings() {
  const block = (name, body) =>
    '<section class="land-block"><h2>' + name + '</h2><div class="land-options">' + body + '</div></section>';
  return (
    heading('Настройки', 'School Dashboard') +
    identity(data, profileName()) +
    '<section class="land-block"><h2>Оформление</h2>' +
    schoolPicker(data.look?.school) +
    themes(variant(data), true) +
    '<div class="land-options">' +
    preference('atelier', 'Фон, таймер и значки', 'clock') +
    preference('design', 'Текст и управление', 'settings') +
    '</div></section>' +
    block(
      'Мой профиль',
      preference('school', 'Профиль и учёба', 'exam') +
        preference('exam-select', 'Экзамены · ' + data.mode, 'lesson') +
        preference('sections', 'Видимые разделы', 'more') +
        preference('layout', 'Виджеты', 'home') +
        preference('tab', 'Инструменты', 'settings', 'tools'),
    ) +
    block(
      'Учебный календарь',
      preference('tab', 'Редактор уроков', 'week', 'week') +
        preference('calendar', 'Каникулы и выходные', 'week') +
        preference('alerts', 'Звонки · ' + (data.alerts ? 'включены' : 'выключены'), 'bell') +
        preference('reminders', 'Напоминания · ' + (data.reminders ? 'включены' : 'выключены'), 'clock'),
    ) +
    (androidUpdates ? block('Версия приложения', preference('android-update', 'Обновления Android', 'bell')) : '') +
    block(
      'Мои данные',
      preference('transfer', 'Перенос данных и полный архив', 'notes') +
        preference('export', 'Скачать резервную копию JSON', 'notes') +
        preference('school-year', 'Начать новый учебный год', 'week') +
        preference('backup', 'История резервных копий', 'clock') +
        preference('reset', 'Очистить данные профиля', 'settings', '', true),
    ) +
    '<input type="file" hidden id="file" accept=".json,application/json"><div class="card"><h2>Приложение</h2><p class="hint">' +
    esc([data.level, data.group, data.zone].filter(Boolean).join(' · ')) +
    '</p><p id="offline" class="minor"></p></div>'
  );
}
function render() {
  if (page === 'exam' && data.mode === 'Отключены') page = 'home';
  theme();
  syncAgenda(data, profile, error);
  const c = local(),
    s = state(data, c);
  signature = key(c, s);
  const screen =
    page === 'home'
      ? features.dashboard(home(c, s), c, s)
      : page === 'settings'
        ? settings()
        : page === 'week'
          ? features.calendar((tools) => planner(false, c, tools))
          : page === 'bells'
            ? planner(true, c)
            : features.view(page, taskList.placeholder);
  app.innerHTML = screen;
  taskList.mount(app);
  renderHeader(app, { time: c.time, name: profileName(), portrait: data.portrait });
  if (page !== 'focus' || !data.timer) document.documentElement.removeAttribute('data-controls');
  if (page === 'focus') paintEnergy(data.timer);
  const header = app.querySelector(':scope > .screenhead');
  if (header && !(page === 'exam' && app.querySelector('[data-act=exam-back]'))) {
    const art = sticker(page);
    if (art) header.insertAdjacentHTML('beforeend', schoolArt(data.look?.school) || art);
  }
  if (!data.ready)
    app
      .querySelector('.mast')
      .insertAdjacentHTML('afterend', btn('resume-setup', 'Продолжить настройку', '', 'plan-link'));
  if (['Вуз', 'Колледж'].includes(data.level)) {
    const walker = document.createTreeWalker(app, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const t = walker.currentNode;
      t.data = t.data
        .replaceAll('Уроки', 'Пары')
        .replaceAll('уроков', 'пар')
        .replaceAll('Урок ', 'Пара ')
        .replaceAll('урока', 'пары');
    }
  }
  renderTabs(page, data.mode !== 'Отключены');
  for (const b of app.querySelectorAll('button.iconbtn'))
    b.setAttribute(
      'aria-label',
      { quick: 'Быстрые действия', layout: 'Виджеты', 'exam-config': 'Параметры экзамена' }[b.dataset.act] ||
        { search: 'Поиск', settings: 'Настройки', alerts: 'Уведомления' }[b.dataset.x] ||
        'Параметры',
    );
  liveValues(c, s);
  if (page === 'settings') offlineStatus();
}
function offlineStatus() {
  const el = $('#offline');
  if (el)
    el.textContent =
      native || navigator.serviceWorker?.controller
        ? 'Доступно без интернета'
        : swFailed
          ? 'Офлайн-копия недоступна. Проверьте соединение и обновите страницу.'
          : 'Подготовка офлайн-копии…';
}
function key(c, s) {
  return [c.date, s.kind, s.active?.slot, s.next?.slot, page === 'bells' ? Math.floor(c.sec / 60) : ''].join(
    '/',
  );
}
function duration(n) {
  n = Math.max(0, Math.floor(n));
  const m = Math.floor(n / 60);
  return (
    (m >= 60 ? Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0') : m) +
    ':' +
    String(n % 60).padStart(2, '0')
  );
}
function liveValues(c, s) {
  $('#clock').textContent = c.time;
  if (page !== 'home') return;
  const full = s.first && s.last ? (minute(s.last.end) - minute(s.first.start)) * 60 : 0;
  const fraction = full ? Math.max(0, Math.min(1, (c.sec - minute(s.first.start) * 60) / full)) : 0;
  app.style.setProperty('--day-progress', fraction * 100 + '%');

  const currentTime = app.querySelector('.sd-current time');
  if (currentTime && currentTime.textContent !== c.time) currentTime.textContent = c.time;
  const begin = s.active ? minute(s.active.start) * 60 : s.previous ? minute(s.previous.end) * 60 : 0;
  const clamp = (x) => Math.min(1, Math.max(0, x));
  app.style.setProperty(
    '--bell-progress',
    (s.until === null ? 0 : 100 * (1 - clamp((c.sec - begin) / (s.until - begin)))) + '%',
  );
  const part = s.until === null ? 0 : clamp((c.sec - begin) / (s.until - begin));
  if ($('#count')) paintTime($('#count'), s.until !== null ? duration(s.until - c.sec) : s.total, part);
  const segment = app.querySelector('.sd-segments .in-class');
  if (segment) segment.style.setProperty('--elapsed', 100 * part + '%');
  if ($('#arc'))
    $('#arc').style.strokeDashoffset =
      s.until !== null ? 100 * clamp((c.sec - begin) / (s.until - begin)) : 0;
  if (s.total && $('#remaining')) {
    const end = minute(s.last.end) * 60,
      first = minute(s.first.start) * 60,
      p = Math.round(100 * clamp((c.sec - first) / (end - first)));
    if ($('#progress')) $('#progress').style.width = p + '%';
    if ($('#percent')) $('#percent').textContent = p + '%';
    const minutes = Math.round((end - c.sec) / 60);
    const left =
      minutes >= 60
        ? Math.floor(minutes / 60) + ' ч' + (minutes % 60 ? ' ' + (minutes % 60) + ' мин' : '')
        : minutes + ' мин';
    const remaining = $('#remaining');
    remaining.textContent =
      c.sec >= end
        ? 'Завершён'
        : remaining.closest('.sd-foot')
          ? 'До конца ' + left
          : 'До конца ' + minutes + ' мин';
  }
}
let observedDay,
  lastPhase = '',
  swFailed = false;
function tick(notify = true) {
  features.tick();
  const c = local(),
    s = state(data, c),
    phase = [c.date, s.kind, s.active?.slot].join('/');
  if (
    notify &&
    lastPhase &&
    lastPhase !== phase &&
    data.alerts &&
    !native &&
    window.Notification?.permission === 'granted' &&
    ['active', 'break', 'done'].includes(s.kind)
  ) {
    navigator.serviceWorker
      ?.getRegistration()
      .then((r) =>
        r?.showNotification(s.active?.name || labels[s.kind], {
          body: s.next ? 'Далее: ' + s.next.name + ' в ' + s.next.start : 'Учебный день',
          icon: './icons/clock-light-192.png',
          tag: 'school-bell',
        }),
      )
      .catch(() => {});
  }
  lastPhase = phase;
  if (!sheet.open && !pending && !document.body.classList.contains('sorting-slots')) {
    if (observedDay && observedDay !== c.date && chosen === observedDay) {
      chosen = c.date;
      signature = '';
    }
    observedDay = c.date;
  }
  if (signature !== key(c, s)) render();
  else liveValues(c, s);
}
function resume() {
  clearInterval(timer);
  if (!document.hidden) {
    if (data) syncAgenda(data, profile, error, true);
    tick(false);
    timer = setInterval(tick, 1000);
  }
}

const weekly = () => scope === 'week',
  wday = () => weekday(chosen);
const currentLessons = () => (weekly() ? template(data, chosen).week[wday()] : lessons(data, chosen));
const currentBells = () => (weekly() ? template(data, chosen).bells[wday()] : bells(data, chosen));
function mutableLessons(n) {
  if (weekly()) return template(n, chosen).week[wday()];
  return (n.overrides[chosen] ??= structuredClone(lessons(n, chosen)));
}
function putLesson(arr, i, item) {
  while (arr.length <= i) arr.push(null);
  arr[i] = item;
}
function edit(i) {
  const item = currentLessons()[i],
    subjects = [
      ...new Set(
        [...data.week.flat(), ...(data.second?.week.flat() || []), ...Object.values(data.overrides).flat()]
          .filter(Boolean)
          .map((v) => v.name),
      ),
    ].sort();
  modal(
    (item ? 'Изменить' : 'Добавить') + ' урок ' + (i + 1),
    '<p class="hint">' +
      (weekly()
        ? days[wday()] + (data.alternate ? ' · недели той же чётности' : ' · каждую неделю')
        : dateTitle(chosen) + ' · только эта дата') +
      '</p><label>Предмет<input name="name" required maxlength="70" list="subjects" value="' +
      esc(item?.name) +
      '"><datalist id="subjects">' +
      subjects.map((x) => '<option value="' + esc(x) + '">').join('') +
      '</datalist></label><label>Кабинет<input name="room" maxlength="40" value="' +
      esc(item?.room) +
      '"></label>' +
      picker(item?.name ?? '', data) +
      (item
        ? '<div class="tools">' +
          btn('move', 'Перенести или обменять', i) +
          (!weekly() ? btn('move-date', 'На другую дату', i) : '') +
          btn('remove', 'Убрать урок', i, 'danger') +
          '</div>'
        : '') +
      save,
    (f) => {
      const name = f.get('name').trim();
      if (!name) throw Error('Введите название предмета.');
      return update((n) => {
        putLesson(mutableLessons(n), i, { name, room: f.get('room').trim() });
        const icon = f.get('icon');
        if (name === item?.name || icon !== 'auto') {
          n.subjectIcons = n.subjectIcons.filter((v) => v.subject !== name);
          if (icon && icon !== 'auto') n.subjectIcons.push({ subject: name, icon });
        }
      });
    },
  );
}
function move(i) {
  modal(
    'Перенос урока',
    '<p class="hint">' +
      esc(currentLessons()[i].name) +
      ' · ' +
      (weekly() ? days[wday()] : dateTitle(chosen)) +
      '</p><label>Куда переместить<select name="slot" required><option value="">Выберите интервал</option>' +
      currentBells()
        .map((b, j) =>
          i === j
            ? ''
            : '<option value="' +
              j +
              '">' +
              (j + 1) +
              '. ' +
              b +
              ' · ' +
              esc(currentLessons()[j]?.name ?? 'Свободно') +
              '</option>',
        )
        .join('') +
      '</select></label><p class="hint">Если интервал занят, два урока поменяются местами.</p>' +
      save,
    (f) =>
      update((n) => {
        exchange(mutableLessons(n), i, Number(f.get('slot')));
      }),
  );
}
function moveDate(i) {
  const dest = add(chosen, 1);
  function options(d) {
    return bells(data, d)
      .map(
        (b, j) =>
          '<option value="' +
          j +
          '">' +
          (j + 1) +
          '. ' +
          b +
          ' · ' +
          esc(lessons(data, d)[j]?.name ?? 'Свободно') +
          '</option>',
      )
      .join('');
  }
  modal(
    'Перенос на другую дату',
    '<p class="hint">' +
      esc(currentLessons()[i].name) +
      ' · ' +
      dateTitle(chosen) +
      '</p><label>Дата назначения<input required type="date" name="dest" value="' +
      dest +
      '"></label><label>Интервал<select required name="target">' +
      options(dest) +
      '</select></label><p class="hint">Занятые уроки поменяются местами. Для выходного сначала задайте учебный день и звонки.</p>' +
      save,
    (f) => {
      const d = f.get('dest'),
        j = Number(f.get('target'));
      if (d === chosen || !validDate(d)) throw Error('Выберите другую дату.');
      if (
        !bells(data, d)[j] ||
        daily(data, d).kind === 'holiday' ||
        (data.dayMode?.[d] !== 'school' && data.off.includes(weekday(d))) ||
        data.dayMode?.[d] === 'off'
      )
        throw Error('Проверьте тип дня и интервалы звонков на выбранную дату.');
      update((n) => {
        const src = mutableLessons(n),
          dst = (n.overrides[d] ??= structuredClone(lessons(n, d))),
          item = src[i];
        putLesson(src, i, dst[j] ?? null);
        putLesson(dst, j, item);
      });
    },
  );
  sheet.querySelector('[name=dest]').onchange = (e) =>
    (sheet.querySelector('[name=target]').innerHTML = validDate(e.target.value)
      ? options(e.target.value)
      : '');
}
function bellFields(rows) {
  return rows
    .map((b, i) => {
      const [start, end] = b.split('-');
      return (
        '<div class="bell-edit"><b>' +
        (i + 1) +
        '</b><input aria-label="Начало урока ' +
        (i + 1) +
        '" required type="time" name="start" value="' +
        esc(start) +
        '"><input aria-label="Конец урока ' +
        (i + 1) +
        '" required type="time" name="end" value="' +
        esc(end) +
        '"></div>'
      );
    })
    .join('');
}
function editBells() {
  modal(
    'Интервалы звонков',
    '<p class="hint">' +
      (weekly()
        ? days[wday()] + (data.alternate ? ' · недели той же чётности' : ' · каждую неделю')
        : dateTitle(chosen) + ' · только эта дата') +
      '</p><div id="intervals">' +
      bellFields(currentBells()) +
      '</div><div class="tools">' +
      btn('more-bell', '+ Интервал') +
      btn('less-bell', 'Убрать последний') +
      '</div><label class="check"><input type="checkbox" name="trim">Убрать уроки, оставшиеся без интервала</label>' +
      save,
    (f) => {
      const starts = f.getAll('start'),
        ends = f.getAll('end'),
        rows = starts.map((a, i) => a + '-' + ends[i]);
      if (!validBells(rows))
        throw Error('Проверьте порядок времени. Интервалы должны идти по очереди без пересечений.');
      update((n) => {
        if (f.has('trim')) mutableLessons(n).splice(rows.length);
        if (weekly()) template(n, chosen).bells[wday()] = rows;
        else n.specialBells[chosen] = rows;
      });
    },
  );
}
function design() {
  modal(
    'Текст и управление',
    select(
      'density',
      'Плотность интерфейса',
      ['Компактная', 'Обычная', 'Крупная'],
      data.density || (data.compact ? 'Компактная' : 'Обычная'),
    ) +
      select('font', 'Шрифт', ['Manrope', 'Системный', 'Georgia'], data.font) +
      field('scale', 'Размер текста, %', 'range', data.scale, 'min="90" max="130" step="5"') +
      '<label class="check"><input name="haptic" type="checkbox" ' +
      (data.haptic ? 'checked' : '') +
      '>Вибрация при нажатии</label>' +
      save,
    (f) =>
      update((n) => {
        n.density = f.get('density');
        n.compact = n.density === 'Компактная';
        n.font = f.get('font');
        n.scale = +f.get('scale');
        n.haptic = f.has('haptic');
      }),
  );
}
function holidayField(h) {
  return (
    '<div class="card vacation"><label>Название<input name="title" maxlength="70" value="' +
    esc(h.name) +
    '" placeholder="Каникулы"></label><div class="grid2"><label>С<input type="date" name="from" required value="' +
    esc(h.from) +
    '"></label><label>По<input type="date" name="to" required value="' +
    esc(h.to) +
    '"></label></div>' +
    btn('drop-holiday', 'Удалить период', '', 'smallbtn') +
    '</div>'
  );
}
function calendar() {
  modal(
    'Учебный календарь',
    '<h3>Еженедельные выходные</h3><div class="daychecks">' +
      [1, 2, 3, 4, 5, 6, 0]
        .map(
          (w) =>
            '<label class="check"><input type="checkbox" name="off" value="' +
            w +
            '" ' +
            (data.off.includes(w) ? 'checked' : '') +
            '>' +
            short[w] +
            '</label>',
        )
        .join('') +
      '</div><h3>Каникулы и отдельные выходные</h3><div id="holidays">' +
      data.holidays.map(holidayField).join('') +
      '</div>' +
      btn('add-holiday', '+ Период') +
      save,
    (f) =>
      update((n) => {
        n.off = f.getAll('off').map(Number);
        n.holidays = f.getAll('from').map((from, i) => ({
          from,
          to: f.getAll('to')[i],
          name: f.getAll('title')[i].trim() || 'Каникулы',
        }));
        if (n.holidays.some((h) => h.from > h.to)) throw Error('Конец периода раньше начала.');
      }),
  );
}
function exportFile() {
  const name =
    'school-dashboard-' + profileName().replace(/[^а-яёa-z0-9_-]+/gi, '-') + '-' + local().date + '.json';
  return download(name, new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
}
async function requestAlerts() {
  return native
    ? allowNotifications()
    : !!window.Notification && (await Notification.requestPermission()) === 'granted';
}
async function alerts() {
  if (data.alerts) return update((n) => (n.alerts = false));
  if (!native && (!('Notification' in window) || !navigator.serviceWorker?.controller))
    throw Error('Для уведомлений откройте установленное приложение после загрузки офлайн-копии.');
  if (!(await requestAlerts())) throw Error('Разрешите уведомления в настройках устройства или браузера.');
  await update((n) => (n.alerts = true));
  toast('Уведомления включены, пока приложение открыто');
}
function tab(k) {
  page = k;
  window.scrollTo(0, 0);
  render();
  if (
    document.documentElement.dataset.motion !== '1' &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches
  )
    app.animate(
      [
        { opacity: 0.55, transform: 'translateY(5px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: document.documentElement.dataset.motion === '2' ? 280 : 150 },
    );
}
document.addEventListener('click', async (e) => {
  const button = e.target.closest('[data-act]');
  if (!button) return;
  const { act, x } = button.dataset;
  try {
    if (data?.haptic) navigator.vibrate?.(9);
    if (act === 'android-update' && androidUpdates) return updatePanel(updateUI());
    if (act === 'transfer') {
      if (pending) await pending;
      const { transferPanel } = await import('./transfer/panel.js');
      transferPanel({
        modal,
        sheet,
        active: profile,
        switchProfile,
        replace: data ? replace : null,
        context,
      });
      return;
    }
    if (act === 'resume-setup') {
      if (context.wizard) context.wizard();
      else onboarding(context);
      return;
    }
    if (await extraAction(context, act, x)) return;
    if (await features.action(act, x, button)) return;
    switch (act) {
      case 'tab':
        if (sheet.open) sheet.close();
        if (x === 'exam') features.resetExam();
        tab(x);
        break;
      case 'morning':
        editMorning();
        break;
      case 'portrait':
        editPhoto(context, profileName());
        break;
      case 'undo-task':
      case 'undo-latest':
        if (revertLatest) {
          await revertLatest();
          revertLatest = null;
        }
        break;
      case 'day-editor':
        dayEditor(context, chosen, weekly(), mountDaySlots);
        break;
      case 'school-year':
        modal(
          'Новый учебный год',
          '<p>Расписание, звонки и предметы будут скопированы в отдельный профиль. К оценкам и результатам предыдущего года можно вернуться через «Профили».</p>' +
            field('year', 'Название нового профиля', 'text', '', 'required maxlength="48"') +
            formSave,
          (f) => createProfile(f.get('year'), true, data, true),
        );
        break;
      case 'profiles':
        modal(
          'Профили на устройстве',
          identity(data, profileName()) +
            roster()
              .map((v) =>
                btn(
                  'switch-profile',
                  '<span>' + esc(v.name) + '</span>' + (v.id === profile ? ' ✓' : ' →'),
                  v.id,
                  'entry',
                ),
              )
              .join('') +
            '<div class="quick">' +
            btn('new-profile', 'Создать профиль') +
            btn('rename-profile', 'Моё имя') +
            '</div>',
          () => true,
        );
        break;
      case 'switch-profile':
        if (!pending) switchProfile(x);
        break;
      case 'new-profile':
        modal(
          'Новый профиль',
          field('name', 'Имя', 'text', '', 'required maxlength="48"') +
            '<label class="check"><input name="copy" type="checkbox" checked>Скопировать мой недельный шаблон и звонки</label><p class="hint">Задания, оценки и заметки в новом профиле будут пустыми.</p>' +
            formSave,
          (f) => createProfile(f.get('name'), f.has('copy'), data),
        );
        break;
      case 'rename-profile':
        modal(
          'Имя профиля',
          field('name', 'Имя', 'text', profileName(), 'required maxlength="48"') + formSave,
          (f) => {
            setName(f.get('name'));
            render();
          },
        );
        break;
      case 'school-style':
        if (Object.hasOwn(schools, x) && look(data).school !== x)
          await update((n) => {
            n.look = { ...look(n), school: x };
          }, 'Дизайн · ' + schools[x]);
        break;
      case 'land-theme':
        if ((x === 'dark' || x === 'light') && data.theme !== x)
          await update((n) => {
            n.theme = x;
          }, 'Цветовая тема');
        break;
      case 'atelier':
        atelier({ data: () => data, modal, update });
        break;
      case 'open-today':
        chosen = local().date;
        scope = 'date';
        tab('week');
        break;
      case 'day':
        chosen = x;
        render();
        break;
      case 'shift':
        chosen = add(chosen, Number(x));
        render();
        break;
      case 'scope':
        scope = x;
        render();
        break;
      case 'edit':
        edit(Number(x));
        break;
      case 'move':
        move(Number(x));
        break;
      case 'move-date':
        moveDate(Number(x));
        break;
      case 'day-mode':
        modal(
          'Тип дня',
          '<p class="hint">' +
            dateTitle(chosen) +
            '</p><label>Режим<select name="mode">' +
            Object.entries({ auto: 'По календарю', school: 'Учебный день', off: 'Разовый выходной' })
              .map(
                ([k, v]) =>
                  '<option value="' +
                  k +
                  '" ' +
                  ((data.dayMode?.[chosen] ?? 'auto') === k ? 'selected' : '') +
                  '>' +
                  v +
                  '</option>',
              )
              .join('') +
            '</select></label>' +
            save,
          (f) =>
            update((n) => {
              n.dayMode ??= {};
              if (f.get('mode') === 'auto') delete n.dayMode[chosen];
              else n.dayMode[chosen] = f.get('mode');
            }),
        );
        break;
      case 'remove':
        confirmAction(
          'Убрать урок?',
          esc(currentLessons()[Number(x)].name) + ' · ' + (weekly() ? days[wday()] : dateTitle(chosen)),
          () => update((n) => putLesson(mutableLessons(n), Number(x), null)),
        );
        break;
      case 'edit-bells':
        editBells();
        break;
      case 'more-bell': {
        const rows = $('#intervals');
        rows.insertAdjacentHTML('beforeend', bellFields(['-']));
        rows.lastElementChild.firstElementChild.textContent = rows.children.length;
        break;
      }
      case 'less-bell':
        $('#intervals').lastElementChild?.remove();
        break;
      case 'revert-day': {
        const d = chosen;
        confirmAction(
          'Вернуть весь день по шаблону?',
          dateTitle(d) +
            ' снова будет использовать обычные уроки, звонки, нулевое занятие и тип дня. Задачи и личные дела сохранятся.',
          () =>
            update((n) => {
              for (const map of [n.specialBells, n.overrides, n.morningDates, n.dayMode])
                if (map) delete map[d];
            }, 'Сброс изменений дня · ' + d),
        );
        break;
      }
      case 'revert':
        confirmAction(
          'Вернуть шаблон недели?',
          dateTitle(chosen) +
            ' снова будет использовать еженедельные ' +
            (page === 'bells' ? 'звонки.' : 'уроки.'),
          () => update((n) => delete (page === 'bells' ? n.specialBells : n.overrides)[chosen]),
        );
        break;
      case 'design':
        design();
        break;
      case 'calendar':
        calendar();
        break;
      case 'add-holiday':
        $('#holidays').insertAdjacentHTML('beforeend', holidayField({ name: '', from: chosen, to: chosen }));
        break;
      case 'drop-holiday':
        button.closest('.vacation').remove();
        break;
      case 'alerts':
        await alerts();
        break;
      case 'reminders':
        if (!data.reminders && !(await requestAlerts())) throw Error('Требуется разрешение на уведомления.');
        await update((n) => (n.reminders = !n.reminders));
        break;
      case 'export':
        await exportFile();
        break;
      case 'import':
        $('#file').click();
        break;
      case 'backup': {
        const list = await backups();
        modal(
          'Резервные копии',
          list
            .map((r) =>
              btn(
                'restore-copy',
                '<span><b>' +
                  esc(r.title) +
                  '</b><small>' +
                  esc(new Date(r.at).toLocaleString('ru-RU', { timeZone: data.zone })) +
                  '</small></span>',
                r.key,
                'entry',
              ),
            )
            .join('') || '<p>Сохранённых версий пока нет.</p>',
          () => true,
        );
        break;
      }
      case 'restore-copy': {
        const old = await restore(Number(x));
        confirmAction('Восстановить эту версию?', 'Текущее состояние также сохранится в истории.', () =>
          replace(old),
        );
        break;
      }
      case 'reset':
        confirmAction(
          'Сбросить данные?',
          'Записи профиля будут очищены. Для долговременной копии сначала скачайте JSON.',
          () => replace(blank(migrate())),
        );
        break;
      case 'close':
        sheet.close();
        break;
    }
  } catch (err) {
    error(err);
  }
});
document.addEventListener('change', async (e) => {
  if (e.target.id === 'date' && validDate(e.target.value)) {
    chosen = e.target.value;
    render();
  }
  if (e.target.id === 'subject-filter') features.input(e.target);
  if (e.target.id === 'file') {
    try {
      const file = e.target.files[0];
      if (!file) return;
      const incoming = migrate(JSON.parse(await file.text()));
      confirmAction(
        'Импортировать данные?',
        'Все записи и настройки текущего профиля заменятся данными из файла. Предыдущее состояние останется в истории резервных копий.',
        () => replace(incoming),
      );
    } catch (err) {
      error(err);
    } finally {
      e.target.value = '';
    }
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'query') features.input(e.target);
  if (e.target.id === 'libquery')
    for (const el of app.querySelectorAll('.entry'))
      el.hidden = !el.textContent.toLowerCase().includes(e.target.value.toLowerCase());
});
document.addEventListener('keydown', (e) => {
  if (['Enter', ' '].includes(e.key) && e.target.dataset.act === 'chart-point') {
    e.preventDefault();
    features.action('chart-point', e.target.dataset.x, e.target);
  }
});
async function notify(title) {
  toast(title);
  if (native && data.reminders) return alertNow(title, 'School Dashboard', 2).catch(() => {});
  if (window.Notification?.permission === 'granted' && data.reminders) {
    const r = await navigator.serviceWorker?.getRegistration();
    await r?.showNotification(title, { icon: './icons/clock-light-192.png' }).catch(() => {});
  }
}
const context = {
  undoable,
  replace,
  data: () => data,
  page: () => page,
  date: () => chosen,
  setDate: (d) => {
    chosen = d;
    render();
  },
  modal,
  confirm: confirmAction,
  tab,
  render,
  update,
  notify,
  error,
  busy: () => Boolean(pending),
};
const features = studio(context);
bindLandscape(app);
bindLessons(
  app,
  (i, j) => {
    const filled = !!currentLessons()[j];
    return undoable(
      (n) => exchange(mutableLessons(n), i, j),
      'Перенос урока',
      () => (filled ? 'Уроки поменялись местами' : 'Урок перенесён'),
    );
  },
  error,
);
function editMorning() {
  const w = wday(),
    m = weekly()
      ? template(data, chosen).morning[w]
      : Object.hasOwn(data.morningDates, chosen)
        ? data.morningDates[chosen]
        : template(data, chosen).morning[w];
  modal(
    'Утреннее занятие',
    '<p class="hint">' +
      (weekly() ? days[w] : dateTitle(chosen)) +
      '</p>' +
      field('name', 'Название (пусто — отменить)', 'text', m?.[0] ?? '', 'maxlength="100"') +
      field('start', 'Начало', 'time', m?.[1] ?? '08:00') +
      field('end', 'Конец', 'time', m?.[2] ?? '08:20') +
      formSave,
    (f) => {
      const name = f.get('name').trim(),
        m = name ? [name, f.get('start'), f.get('end')] : null;
      if (
        m &&
        (!validBells([m[1] + '-' + m[2]]) || (currentBells()[0] && m[2] > currentBells()[0].slice(0, 5)))
      )
        throw Error('Занятие должно закончиться до первого урока.');
      return update((n) => {
        if (weekly()) template(n, chosen).morning[w] = m;
        else n.morningDates[chosen] = m;
      });
    },
  );
}
async function boot() {
  try {
    data = await open();
  } catch (e) {
    app.innerHTML =
      '<h1>Восстановление данных</h1><p>Не удалось открыть локальные данные. Исходные записи сохранены.</p><p class="hint">' +
      esc(e.message) +
      '</p>' +
      btn('transfer', 'Перенести данные из архива') +
      '<button id="raw">Скачать исходные записи 1.0</button><button id="retry">Повторить</button><label>Восстановить из файла JSON<input id="recover-file" type="file" accept=".json"></label><button id="recover-backup">Восстановить из копии 1.0</button><p id="recover-message" role="status"></p>';
    $('#retry').onclick = () => location.reload();
    const recovery = async (raw) => {
      try {
        if (!raw) throw Error('Копия не найдена.');
        const value = migrate(JSON.parse(raw));
        confirmAction(
          'Восстановить данные?',
          'Источником станет выбранная копия. Исходные записи 1.0 останутся на устройстве.',
          async () => {
            await recoverFromFile(value);
            location.reload();
          },
        );
      } catch (err) {
        $('#recover-message').textContent = err.message;
      }
    };
    $('#recover-file').onchange = async (e) => {
      const file = e.target.files[0];
      if (file) await recovery(await file.text());
    };
    $('#recover-backup').onclick = () =>
      recovery(profile === 'main' ? localStorage.getItem('school-dashboard.v1.backup') : null);
    $('#raw').onclick = () => {
      const a = document.createElement('a'),
        blob = new Blob(
          [
            JSON.stringify({
              current: profile === 'main' ? localStorage.getItem('school-dashboard.v1') : null,
              backup: profile === 'main' ? localStorage.getItem('school-dashboard.v1.backup') : null,
            }),
          ],
          { type: 'application/json' },
        );
      a.href = URL.createObjectURL(blob);
      a.download = 'school-recovery.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    };
    return;
  }
  render();
  resume();
  if (!data.ready) onboarding(context);
  const sync = async () => {
    try {
      data = await refresh();
      blocked = false;
      render();
    } catch (e) {
      error(e);
    }
  };
  listen(async () => {
    if (pending) await pending.catch(() => {});
    if (sheet.open) {
      blocked = true;
      error(
        Error(
          'Данные обновились в другом окне. Скопируйте нужный текст и закройте форму, чтобы загрузить изменения.',
        ),
      );
    } else await sync();
  });
  sheet.addEventListener('close', () => {
    if (blocked) sync();
  });
  document.addEventListener('visibilitychange', resume);
  window.addEventListener('pageshow', resume);
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', theme);
  if (native) {
    autoCheck(updateUI(), toast);
    connect(
      (active) => (active ? resume() : clearInterval(timer)),
      () => {
        if (sheet.open) {
          if (typeof sheet.requestClose === 'function') sheet.requestClose();
          else if (sheet.dispatchEvent(new Event('cancel', { cancelable: true }))) sheet.close();
          return true;
        }
        if (page !== 'home') {
          tab('home');
          return true;
        }
        return false;
      },
    ).catch(() => toast('Системная навигация недоступна'));
    return;
  }
  if (import.meta.env.DEV) return;
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker
      .register('./sw.js')
      .then((r) => {
        const hint = () => {
          if (r.waiting && navigator.serviceWorker.controller)
            toast('Обновление готово. Сохраните работу и закройте все окна приложения.');
        };
        hint();
        r.addEventListener('updatefound', () => r.installing?.addEventListener('statechange', hint));
      })
      .catch(() => {
        swFailed = true;
        offlineStatus();
      });
    navigator.serviceWorker.addEventListener('controllerchange', offlineStatus);
  } else {
    swFailed = true;
    offlineStatus();
  }
}
let touch;
app.addEventListener(
  'touchstart',
  (e) => {
    touch = e.touches[0];
  },
  { passive: true },
);
app.addEventListener(
  'touchend',
  (e) => {
    if (!touch || !['week', 'bells'].includes(page) || e.target.closest('input,button,select,.chips')) return;
    const dx = e.changedTouches[0].clientX - touch.clientX,
      dy = e.changedTouches[0].clientY - touch.clientY;
    if (Math.abs(dx) > 80 && Math.abs(dy) < 40) {
      chosen = add(chosen, dx < 0 ? 1 : -1);
      render();
    }
  },
  { passive: true },
);
document.addEventListener('keydown', (e) => {
  if (!sheet.open && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    tab('search');
  }
});
boot();
