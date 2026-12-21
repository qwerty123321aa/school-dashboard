import { clocks, faces, clockOf, faceOf, lessonFace, paintTime } from './faces.js';
import { wallpaperPanel } from './wallpaper.js';
import { daily, local, add, minute } from './calendar.js';
import { subjectBadge } from './subject-icons.js';
import { esc, field, btn, save } from './ui.js';
export const styles = ['Стандарт', 'Orbit', 'Paper', 'Aurora', 'Mono'];
const views = ['Лента', 'Шкала', 'Ежедневник'],
  icons = ['Цветные', 'Контурные', 'Монохромные'],
  motions = ['Как на телефоне', 'Минимум', 'Выразительные'];
export const defaultLook = {
  style: 'Стандарт',
  cards: faces[0],
  view: views[0],
  clock: 'По дизайну',
  icons: icons[0],
  motion: motions[0],
  accent: '#9bdcff',
};
export const look = (s) => ({ ...defaultLook, ...s.look, accent: s.accent });
export function applyLook(s, root = document.documentElement) {
  const x = look(s);
  root.dataset.style = x.style === 'Стандарт' ? '' : x.style;
  root.dataset.face = String(faceOf(x));
  root.dataset.display = String(views.indexOf(x.view));
  root.dataset.clockStyle = String(clockOf(x));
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
      btn('wallpaper', 'Фон и прозрачность', '', 'wall-open') +
        '<div class="grid2 sd-selects">' +
        combo('cards', 'Дизайн карточек', faces) +
        combo('clock', 'Тип таймера', ['По дизайну', ...clocks.slice(0, -1)]) +
        '</div>' +
        '<div id="face-sample" hidden></div>' +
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
        combo('icons', 'Значки', icons) +
        combo('motion', 'Движение', motions) +
        '</div>' +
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
      () => c.update(commit, 'Студия оформления'),
    );
    const form = document.querySelector('dialog form');
    function commit(n) {
      const x = read(),
        name = form.elements.preset.value.trim();
      if (x.style !== look(n).style)
        n.theme = x.style === 'Paper' ? 'light' : x.style === 'Aurora' ? 'glass' : 'dark';
      n.look = x;
      n.accent = x.accent;
      if (name) n.looks = [...presets.filter((v) => v.name !== name), { name, ...x }].slice(-24);
    }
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
      const sample = form.querySelector('#face-sample');
      const enhanced = faceOf(draft) > 0 || clockOf(draft) >= 3;
      el.hidden = enhanced;
      sample.hidden = !enhanced;
      if (!enhanced) sample.replaceChildren();
      if (enhanced) {
        const subject = lesson || { name: 'Предмет', slot: 1, start: '08:00', end: '08:40', room: '' };
        const exampleState = {
          active: subject,
          kind: 'active',
          total: example.length || 1,
          until: 1,
          next: example[1],
        };
        applyLook({ look: draft, accent: draft.accent }, sample);
        sample.style.setProperty('--a', draft.accent);
        sample.innerHTML =
          '<small>Пример карточки</small>' + lessonFace({ ...c.data(), look: draft }, exampleState, true);
        const seconds = (minute(subject.end) - minute(subject.start)) * 60;
        const remaining = Math.round(seconds * 0.45);
        paintTime(
          sample.querySelector('[role=timer]'),
          Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2, '0'),
          0.55,
        );
        return;
      }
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
    form.oninput = (e) => {
      if (e.target.name !== 'preset') paint();
    };
    form.querySelector('[data-act=wallpaper]').onclick = (e) => {
      e.stopPropagation();
      const saved = look(c.data());
      const dirty =
        Object.keys(defaultLook).some((k) => draft[k] !== saved[k]) ||
        draft.staticBg !== !!saved.staticBg ||
        form.elements.preset.value.trim();
      wallpaperPanel({
        ...c,
        update: (fn, title) =>
          c.update((n) => {
            if (dirty) commit(n);
            fn(n);
          }, title),
      });
    };
    for (const b of form.querySelectorAll('[data-act=load-look]'))
      b.onclick = (e) => {
        e.stopPropagation();
        draft = { ...defaultLook, ...presets[Number(b.dataset.x)] };
        draw();
      };
    paint();
  }
  draw();
}
