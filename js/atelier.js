import { daily, local, add } from './calendar.js';
import { subjectBadge } from './subject-icons.js';
import { esc, field, btn, save } from './ui.js';
export const styles = ['Orbit', 'Paper', 'Aurora', 'Mono'];
const views = ['Лента', 'Шкала', 'Ежедневник'],
  clocks = ['Кольцо', 'Полоса', 'Цифры'],
  icons = ['Цветные', 'Контурные', 'Монохромные'],
  motions = ['Как на телефоне', 'Минимум', 'Выразительные'];
export const defaultLook = {
  style: 'Orbit',
  view: views[0],
  clock: clocks[0],
  icons: icons[0],
  motion: motions[0],
  accent: '#9bdcff',
};
export const look = (s) => ({ ...defaultLook, ...s.look, accent: s.accent });
export function applyLook(s, root = document.documentElement) {
  const x = look(s);
  root.dataset.style = s.look ? x.style : '';
  root.dataset.display = String(views.indexOf(x.view));
  root.dataset.clockStyle = String(clocks.indexOf(x.clock));
  root.dataset.icons = String(icons.indexOf(x.icons));
  root.dataset.motion = String(motions.indexOf(x.motion));
  root.dataset.period = s.look?.staticBg
    ? 'day'
    : local().sec >= 18 * 3600
      ? 'night'
      : local().sec < 12 * 3600
        ? 'morning'
        : 'day';
}
export function atelier(c) {
  let draft = { ...look(c.data()) },
    presets = [...(c.data().looks || [])];
  const combo = (key, title, values) =>
    '<label>' +
    title +
    '<select name="' +
    key +
    '">' +
    values.map((v) => '<option ' + (draft[key] === v ? 'selected' : '') + '>' + v + '</option>').join('') +
    '</select></label>';
  function draw() {
    let d = local().date,
      lesson,
      example = [];
    for (let i = 0; i < 8 && !lesson; i++, d = add(d, 1)) {
      example = daily(c.data(), d).entries.filter((x) => x.slot);
      lesson = example[0];
    }
    c.modal(
      'Студия оформления',
      btn('wallpaper', 'Фон и карточки', '', 'wall-open') +
        '<div id="look-preview"><small>Предпросмотр расписания</small><h2>' +
        esc(lesson?.name || 'Свободный день') +
        '</h2>' +
        (lesson ? subjectBadge(lesson.name, c.data()) + ' ' + lesson.start + '–' + lesson.end : '') +
        '<div class="sample-clock"></div><div class="sample-plan">' +
        example
          .slice(0, 2)
          .map(
            (x) =>
              '<div class="timeline-item"><time>' + x.start + '</time><span>' + esc(x.name) + '</span></div>',
          )
          .join('') +
        '</div></div><div class="grid2">' +
        combo('style', 'Палитра', styles) +
        combo('view', 'Планировщик', views) +
        combo('clock', 'Часы', clocks) +
        combo('icons', 'Значки', icons) +
        '</div>' +
        combo('motion', 'Движение', motions) +
        '<label class="check"><input type="checkbox" name="staticBg" ' +
        (draft.staticBg ? 'checked' : '') +
        '>Постоянный фон Aurora</label>' +
        field('accent', 'Акцент', 'color', draft.accent) +
        field('preset', 'Сохранить комбинацию под именем', 'text', '', 'maxlength="40"') +
        (presets.length
          ? '<div class="quick">' +
            presets.map((p, i) => btn('load-look', esc(p.name), i)).join('') +
            '</div>'
          : '') +
        save,
      (f) =>
        c.update((n) => {
          const x = read();
          n.look = x;
          n.accent = x.accent;
          n.theme = x.style === 'Paper' ? 'light' : x.style === 'Aurora' ? 'glass' : 'dark';
          const name = f.get('preset').trim();
          if (name) n.looks = [...presets.filter((v) => v.name !== name), { name, ...x }].slice(-24);
        }, 'Студия оформления'),
    );
    const form = document.querySelector('dialog form');
    function read() {
      const f = new FormData(form);
      return {
        ...Object.fromEntries(Object.keys(defaultLook).map((k) => [k, f.get(k)])),
        staticBg: f.has('staticBg'),
      };
    }
    function paint() {
      draft = read();
      const el = form.querySelector('#look-preview');
      applyLook({ look: draft, accent: draft.accent }, el);
      el.style.setProperty('--a', draft.accent);
      el.querySelector('.sample-clock').textContent = local().time;
      el.querySelectorAll('img').forEach(
        (im) =>
          (im.src = im.src.replace(
            /(\/subjects\/)(?:line\/)?([^/]+)\.(?:png|svg)$/,
            '$1' + (draft.icons === 'Контурные' ? 'line/$2.svg' : '$2.png'),
          )),
      );
    }
    form.oninput = paint;
    for (const b of form.querySelectorAll('[data-act=load-look]'))
      b.onclick = (e) => {
        e.stopPropagation();
        draft = { ...presets[Number(b.dataset.x)] };
        draw();
      };
    paint();
  }
  draw();
}
