import { blocks } from './blocks.js';
import { add, bells, lessons, validBells, minute, weekday, template, days, validDate } from './calendar.js';
import { hhmm } from './planning.js';
import { esc, field, btn, save, dateText } from './ui.js';

export function exchange(list, i, j) {
  if (!list[i] || j < 0 || i === j || !Number.isInteger(j)) throw Error('Выберите другой урок.');
  while (list.length <= j) list.push(null);
  [list[i], list[j]] = [list[j], list[i]];
}
export function readDay(f) {
  const rooms = f.getAll('room'),
    ends = f.getAll('end'),
    names = f.getAll('subject');
  const intervals = f.getAll('start').map((a, i) => a + '-' + ends[i]);
  if (!validBells(intervals)) throw Error('Укажите время по порядку, без пересечений.');
  const items = names.map((raw, i) => {
    const name = raw.trim(),
      room = rooms[i].trim();
    if (!name && room) throw Error('Укажите предмет в строке ' + (i + 1) + ' или уберите кабинет.');
    return name ? { name, room } : null;
  });
  return { items, intervals };
}
export function dayEditor(c, d, weekly) {
  const s = c.data(),
    w = weekday(d),
    v = template(s, d);
  const fromTemplate = weekly ? v.week[w] : lessons(s, d);
  const rings = weekly ? v.bells[w] : bells(s, d);
  const names = [
    ...new Set(
      [...s.week.flat(), ...(s.second?.week.flat() || []), ...Object.values(s.overrides).flat()]
        .filter(Boolean)
        .map((r) => r.name),
    ),
  ].sort();
  const row = (item, slot) => {
    const [start, end] = slot.split('-');
    return (
      '<fieldset class="slot-form"><legend></legend><div class="slot-pair">' +
      field(
        'subject',
        'Предмет',
        'text',
        item?.name || '',
        'list="subject-choices" placeholder="Свободно" maxlength="70"',
      ) +
      field('room', 'Кабинет', 'text', item?.room || '', 'maxlength="40"') +
      '</div><div class="slot-times">' +
      field('start', 'Начало', 'time', start, 'required') +
      field('end', 'Конец', 'time', end, 'required') +
      '<button type="button" class="cut-slot" aria-label="Удалить интервал">×</button></div></fieldset>'
    );
  };
  const fill = (a, b) => b.map((t, i) => row(a[i], t)).join('');
  const mode = weekly
    ? days[w] + (s.alternate ? ' · недели той же чётности' : ' · каждую неделю')
    : dateText(d) + ' · только эта дата';
  c.modal(
    'Редактор дня',
    '<p class="hint">' +
      esc(mode) +
      '. Пустой предмет оставляет свободный интервал.</p>' +
      '<details class="day-copy"><summary>Взять за основу другой день</summary>' +
      field('copy', 'Дата образца', 'date', add(d, -1)) +
      '<button type="button" class="load-day">Заменить строки в форме</button></details>' +
      '<datalist id="subject-choices">' +
      names.map((n) => '<option value="' + esc(n) + '">').join('') +
      '</datalist>' +
      '<div id="slot-list">' +
      fill(fromTemplate, rings) +
      '</div><button class="append-slot" type="button">＋ Добавить интервал</button>' +
      (!weekly
        ? '<label class="check"><input type="checkbox" name="school" ' +
          (s.dayMode?.[d] === 'school' ? 'checked' : '') +
          '>Считать учебным даже в выходной или каникулы</label>'
        : '') +
      save,
    (f) => {
      const { items, intervals } = readDay(f);
      if (!items.length && rings.length && !f.has('clear'))
        throw Error('Подтвердите удаление всех интервалов.');
      const morning = !weekly && Object.hasOwn(s.morningDates, d) ? s.morningDates[d] : v.morning[w];
      if (morning && intervals.length && minute(intervals[0].slice(0, 5)) < minute(morning[2]))
        throw Error('Сначала измените нулевое занятие. Оно заканчивается в ' + morning[2] + '.');
      return c.update((n) => {
        if (weekly) {
          const target = template(n, d);
          target.week[w] = items;
          target.bells[w] = intervals;
        } else {
          n.overrides[d] = items;
          if (n.specialBells[d] || JSON.stringify(intervals) !== JSON.stringify(rings))
            n.specialBells[d] = intervals;
          n.dayMode ??= {};
          if (f.has('school')) n.dayMode[d] = 'school';
          else if (n.dayMode[d] === 'school') delete n.dayMode[d];
        }
      }, 'Редактор дня · ' + mode);
    },
  );
  const form = document.querySelector('#sheet form'),
    list = form.querySelector('#slot-list');
  const renumber = () => {
    list.querySelector('.check')?.remove();
    list.querySelectorAll('legend').forEach((el, i) => (el.textContent = 'Урок ' + (i + 1)));
    if (!list.children.length && rings.length)
      list.innerHTML =
        '<label class="check"><input type="checkbox" name="clear">Удалить все интервалы этого дня</label>';
  };
  renumber();
  list.onclick = (e) => {
    if (e.target.closest('.cut-slot')) {
      e.target.closest('fieldset').remove();
      renumber();
    }
  };
  const append = (focus = false) => {
    const end = [...list.querySelectorAll('[name=end]')].at(-1)?.value;
    const duration = ['Вуз', 'Колледж'].includes(s.level) ? 90 : 40;
    const start = end ? minute(end) + 10 : minute(first);
    list.insertAdjacentHTML(
      'beforeend',
      row(null, start + duration < 1440 ? hhmm(start) + '-' + hhmm(start + duration) : '-'),
    );
    renumber();
    if (focus) list.lastElementChild.querySelector('input').focus();
  };
  const morning = !weekly && Object.hasOwn(s.morningDates, d) ? s.morningDates[d] : v.morning[w];
  const first = morning ? hhmm(minute(morning[2]) + 5) : s.shift === 'Вторая' ? '14:00' : '08:00';
  form.querySelector('.append-slot').onclick = () => append(true);
  blocks(form, list, s, append, first);
  form.querySelector('.load-day').onclick = () => {
    const date = form.elements.copy.value;
    if (!validDate(date)) return c.error(Error('Укажите дату образца.'));
    list.innerHTML = fill(lessons(s, date), bells(s, date));
    renumber();
    form.querySelector('details').open = false;
  };
}

// Wait before taking ownership of a touch so ordinary scrolling and taps still work.
export function bindLessons(app, swap, report) {
  let g,
    blockUntil = 0;
  const find = (target) => target.closest('button.lesson[data-act=edit]');
  const point = (x, y) => {
    const r = document.elementFromPoint(x, y)?.closest('button.lesson[data-act=edit]');
    const over = r && r !== g.item && r.parentElement === g.item.parentElement ? r : null;
    if (g.over !== over) {
      g.over?.classList.remove('slot-over');
      g.over = over;
      over?.classList.add('slot-over');
    }
    // Keep the destination visible above or below the lifted lesson.
    const top = y - g.offset;
    const lifted = top >= g.height + 12 ? top - g.height - 8 : top + g.height + 8;
    g.ghost.style.transform = 'translate3d(' + g.left + 'px,' + lifted + 'px,0) rotate(-2deg)';
  };
  function scroll() {
    if (!g?.ghost) return;
    if (!g.item.isConnected) return end(false);
    const limit = innerHeight - 115;
    const dy = g.y < 72 ? -9 : g.y > limit ? 9 : 0;
    if (dy) {
      window.scrollBy(0, dy);
      point(g.x, g.y);
    }
    g.frame = requestAnimationFrame(scroll);
  }
  function end(commit) {
    if (!g) return;
    const { ghost, item, over, timer, frame } = g;
    g = null;
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    if (!ghost) return;
    blockUntil = performance.now() + 450;
    document.body.classList.remove('sorting-slots');
    ghost.remove();
    item.classList.remove('slot-from');
    over?.classList.remove('slot-over');
    if (commit && over?.isConnected && item.isConnected)
      Promise.resolve()
        .then(() => swap(+item.dataset.x, +over.dataset.x))
        .catch(report);
  }
  function begin(e, p) {
    end(false);
    const item = find(e.target);
    if (!item || +item.dataset.x < 0 || item.querySelector('.slot-plus')) return;
    g = { item, x: p.clientX, y: p.clientY, touch: !!e.touches };
    g.timer = setTimeout(() => {
      if (!item.isConnected) return end(false);
      const rect = item.getBoundingClientRect();
      g.ghost = item.cloneNode(true);
      g.ghost.removeAttribute('data-act');
      g.ghost.setAttribute('aria-hidden', 'true');
      g.ghost.inert = true;
      g.ghost.classList.add('slot-ghost');
      g.ghost.style.width = rect.width + 'px';
      g.left = rect.left;
      g.height = rect.height;
      g.offset = g.y - rect.top;
      document.body.append(g.ghost);
      item.classList.add('slot-from');
      document.body.classList.add('sorting-slots');
      point(g.x, g.y);
      scroll();
    }, 380);
  }
  function move(e, p) {
    if (!g) return;
    if (!g.ghost) {
      if (Math.hypot(p.clientX - g.x, p.clientY - g.y) > 9) end(false);
      return;
    }
    if (e.cancelable) e.preventDefault();
    g.x = p.clientX;
    g.y = p.clientY;
    point(g.x, g.y);
  }
  app.addEventListener('touchstart', (e) => (e.touches.length === 1 ? begin(e, e.touches[0]) : end(false)), {
    passive: true,
  });
  app.addEventListener(
    'touchmove',
    (e) => {
      if (g?.touch) move(e, e.touches[0]);
    },
    { passive: false },
  );
  app.addEventListener(
    'touchend',
    (e) => {
      if (g?.touch) {
        if (g.ghost && e.cancelable) e.preventDefault();
        end(true);
      }
    },
    { passive: false },
  );
  app.addEventListener('touchcancel', () => end(false));
  app.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' && e.button === 0) begin(e, e);
  });
  window.addEventListener('pointermove', (e) => {
    if (g && !g.touch) move(e, e);
  });
  window.addEventListener('pointerup', () => {
    if (g && !g.touch) end(true);
  });
  window.addEventListener('pointercancel', () => {
    if (g && !g.touch) end(false);
  });
  app.addEventListener('contextmenu', (e) => {
    if (find(e.target)) e.preventDefault();
  });
  app.addEventListener(
    'click',
    (e) => {
      if (performance.now() < blockUntil && find(e.target) && e.detail) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true,
  );
  window.addEventListener('blur', () => end(false));
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') end(false);
  });
}
