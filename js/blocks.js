import { esc } from './ui.js';
import { catalogue, subjectBadge } from './subject-icons.js';
import { minute } from './calendar.js';
import { hhmm } from './planning.js';

export function blockOptions(s) {
  return [
    ...new Set([
      ...[...s.week.flat(), ...(s.second?.week.flat() || []), ...Object.values(s.overrides).flat()]
        .filter(Boolean)
        .map((r) => r.name),
      'Математика',
      'Английский язык',
      ...catalogue.filter(([k]) => !['book', 'morning', 'horizon'].includes(k)).map((r) => r[1]),
    ]),
  ];
}

// Both editors keep their native fields as the source of truth until confirmation.
export function blocks(form, list, s, append, earliest = '08:00') {
  const box = document.createElement('div');
  box.className = 'blocks';
  list.before(box);
  box.innerHTML = `<div class="block-top"><strong>Конструктор</strong><button type="button" class="rewind" disabled>Отменить</button></div>
    <p>Нажмите на предмет или перетащите его на нужный урок.</p>
    <div class="pick-row"><input type="search" aria-label="Найти или добавить предмет" placeholder="Найти или добавить предмет" maxlength="70"><button type="button" class="custom" aria-label="Добавить свой предмет">＋</button></div>
    <div class="blocks-shelf"></div><div class="targets"></div>
    <p class="auto-hint" hidden>Время предложено автоматически. Проверьте его перед сохранением.</p><div class="block-end"><button type="button" class="edit-fields">Время и кабинеты ↓</button><button type="button" class="primary apply-blocks">${form.querySelector('button[type=submit]').textContent}</button></div>`;
  const shelf = box.querySelector('.blocks-shelf'),
    slots = box.querySelector('.targets'),
    search = box.querySelector('input'),
    undo = box.querySelector('.rewind');
  const options = blockOptions(s);
  for (const name of list.querySelectorAll('[name=subject]'))
    if (name.value && !options.includes(name.value)) options.unshift(name.value);
  function paintShelf() {
    const filter = search.value.trim().toLowerCase();
    shelf.innerHTML =
      options
        .filter((n) => n.toLowerCase().includes(filter))
        .map((n) => `<button type="button" data-name="${esc(n)}">${subjectBadge(n, s)}${esc(n)}</button>`)
        .join('') || '<p>Нажмите «＋», чтобы добавить предмет.</p>';
    shelf.scrollLeft = 0;
    box.querySelector('.custom').disabled = !filter;
  }
  box.querySelector('.apply-blocks').onclick = () => form.requestSubmit();
  const error = form.querySelector('.error');
  new MutationObserver(() => {
    if (error.textContent) error.scrollIntoView({ block: 'center' });
  }).observe(error, { childList: true });
  search.oninput = paintShelf;
  const fields = () =>
    [...list.querySelectorAll('fieldset')].map((row) =>
      Object.fromEntries([...row.querySelectorAll('input')].map((input) => [input.name, input])),
    );
  const read = () =>
    fields().map((row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v.value])));
  const assign = (i, vals) => {
    const row = fields()[i];
    for (const k in vals) row[k].value = vals[k];
  };
  const next = () => {
    const rows = read(),
      i = rows.findIndex((r) => !r.subject.trim());
    return i === -1 ? rows.length : i;
  };
  let active = next();
  const stack = [];
  function render() {
    const rows = read();
    active = Math.min(active, rows.length);
    slots.innerHTML = [...rows, null]
      .map(
        (
          r,
          i,
        ) => `<div data-pos="${i}" class="${active === i ? 'current' : ''}"><button type="button" aria-pressed="${active === i}" class="choose">
      <small>${i + 1}</small>${r?.subject ? subjectBadge(r.subject, s) : '<span class="vacant">＋</span>'}
      <span>${esc(r?.subject || (r ? 'Свободно' : 'Добавить урок'))}${r?.room ? ' · ' + esc(r.room) : ''}</span>
      <time>${esc(r?.start || '')}</time></button>
      ${r?.subject ? `<button type="button" class="remove" aria-label="Убрать урок ${i + 1}">×</button>` : ''}</div>`,
      )
      .join('');
    undo.disabled = !stack.length;
  }
  function put(name, i, source) {
    const rows = read();
    if (source === i) return;
    stack.push({ rows, active });
    if (stack.length > 30) stack.shift();
    if (i === rows.length) append();
    const previous = rows[i - 1];
    const start = previous?.end ? minute(previous.end) + 10 : minute(earliest);
    const target = fields()[i];
    const duration = ['Вуз', 'Колледж'].includes(s.level) ? 90 : 40;
    if (name && !target.start.value && !target.end.value && start + duration < 1440) {
      assign(i, { start: hhmm(start), end: hhmm(start + duration) });
      box.querySelector('.auto-hint').hidden = false;
    }
    const item = rows[i];
    if (source != null) {
      assign(source, { subject: item?.subject || '', room: item?.room || '' });
      assign(i, { subject: rows[source].subject, room: rows[source].room });
    } else assign(i, { subject: name, room: name && name === item?.subject ? item.room : '' });
    active = name ? next() : i;
    render();
  }
  undo.onclick = () => {
    const old = stack.pop();
    if (!old) return;
    while (fields().length > old.rows.length) {
      const el = fields().at(-1).subject.closest('fieldset'),
        cut = el.querySelector('.cut-slot');
      if (cut) cut.click();
      else el.remove();
    }
    old.rows.forEach((v, i) => assign(i, v));
    active = old.active;
    render();
  };
  function addCustom() {
    const name = search.value.trim();
    if (!name) return;
    if (!options.includes(name)) options.unshift(name);
    put(name, active);
    search.value = '';
    search.blur();
    paintShelf();
  }
  search.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addCustom();
    }
  };
  box.querySelector('.custom').onclick = addCustom;
  box.querySelector('.edit-fields').onclick = () => list.scrollIntoView({ block: 'start' });
  list.addEventListener('input', () => {
    stack.length = 0;
    active = next();
    render();
  });
  new MutationObserver(() => {
    if (fields().length !== slots.children.length - 1 || !stack.length) {
      stack.length = 0;
      active = next();
      render();
    }
  }).observe(list, { childList: true });
  let g,
    skip = 0;
  box.addEventListener('click', (e) => {
    if (e.detail && performance.now() < skip) {
      e.preventDefault();
      return;
    }
    const tile = e.target.closest('[data-name]'),
      slot = e.target.closest('[data-pos]');
    if (tile) put(tile.dataset.name, active);
    if (slot) {
      const i = +slot.dataset.pos;
      if (e.target.closest('.remove')) put('', i);
      else {
        active = i;
        render();
        if (!e.detail) slots.children[i].querySelector('button').focus();
      }
    }
  });
  const locate = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest('.targets [data-pos]');
  box.onpointerdown = (e) => {
    const el = e.target.closest('[data-name],.choose');
    if (!el || e.button !== 0 || !e.isPrimary) return;
    const source = el.dataset.name ? null : +el.parentElement.dataset.pos;
    const name = el.dataset.name || read()[source]?.subject;
    if (!name) return;
    skip = 0;
    g = { x: e.clientX, y: e.clientY, id: e.pointerId, name, source };
    el.setPointerCapture(e.pointerId);
  };
  box.onpointermove = (e) => {
    if (g?.id !== e.pointerId) return;
    if (!g.ghost) {
      if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 8) return;
      g.ghost = document.createElement('span');
      g.ghost.className = 'block-ghost';
      g.ghost.textContent = g.name;
      form.append(g.ghost);
    }
    const rect = form.closest('dialog').getBoundingClientRect();
    g.ghost.style.left = Math.max(4, Math.min(innerWidth - g.ghost.offsetWidth - 4, e.clientX - 60)) + 'px';
    g.ghost.style.top = e.clientY - 54 + 'px';
    if (e.clientY > rect.bottom - 46 || e.clientY < rect.top + 48)
      form.closest('dialog').scrollTop += e.clientY > rect.bottom - 46 ? 14 : -14;
    g.over?.classList.remove('landing');
    g.over = locate(e);
    g.over?.classList.add('landing');
  };
  function finish(e) {
    if (g?.id !== e.pointerId) return;
    const { name, source, ghost, over } = g;
    g = null;
    if (!ghost) return;
    skip = performance.now() + 350;
    ghost.remove();
    over?.classList.remove('landing');
    const target = locate(e);
    if (e.type === 'pointerup' && target) put(name, +target.dataset.pos, source);
  }
  box.onpointerup = box.onpointercancel = box.onlostpointercapture = finish;
  box.oncontextmenu = (e) => {
    if (e.target.closest('button')) e.preventDefault();
  };
  paintShelf();
  render();
}
