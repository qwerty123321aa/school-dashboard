import { applySchool, schools } from './schools.js';
import { clocks, clockOf, lessonFace, paintTime } from './faces.js';
import { wallpaperPanel, veil } from './wallpaper.js';
import { daily, local, add, minute } from './calendar.js';
import { asLand, themes, variant } from './land.js';
import { esc, field, btn, save } from './ui.js';
const views = ['Лента', 'Шкала', 'Ежедневник'],
  icons = ['Цветные', 'Контурные', 'Монохромные'],
  motions = ['Как на телефоне', 'Минимум', 'Выразительные'];
export const defaultLook = {
  school: 'land',
  style: 'Стандарт',
  cards: 'ЕГЭLAND',
  view: views[0],
  clock: 'По дизайну',
  icons: icons[0],
  motion: motions[0],
  accent: '#9bdcff',
};
export const look = (s) => asLand({ ...defaultLook, ...s.look, accent: s.accent, theme: variant(s) });
export function applyLook(s, root = document.documentElement) {
  const x = look(s);
  root.dataset.school = x.school;
  root.dataset.style = '';
  root.dataset.face = '6';
  root.dataset.display = String(views.indexOf(x.view));
  root.dataset.clockStyle = String(clockOf(x));
  root.dataset.icons = String(icons.indexOf(x.icons));
  root.dataset.motion = String(motions.indexOf(x.motion));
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
      'Оформление',
      '<label>Дизайн интерфейса<select name="school">' +
        Object.entries(schools)
          .map(
            ([k, label]) =>
              '<option value="' +
              k +
              '" ' +
              (draft.school === k ? 'selected' : '') +
              '>' +
              label +
              '</option>',
          )
          .join('') +
        '</select></label>' +
        themes(draft.theme) +
        '<div id="face-sample"></div>' +
        combo('clock', 'Тип таймера', ['По дизайну', ...clocks.slice(0, -1)]) +
        btn('wallpaper', 'Фон и прозрачность', '', 'wall-open') +
        '<div class="grid2 sd-selects">' +
        combo('view', 'Ежедневник', views) +
        combo('icons', 'Значки', icons) +
        '</div>' +
        combo('motion', 'Движение', motions) +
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
      n.theme = x.theme;
      n.look = x;
      if (name) n.looks = [...presets.filter((v) => v.name !== name), { name, ...x }].slice(-24);
    }
    function read() {
      const f = new FormData(form);
      return {
        ...asLand(draft),
        school: f.get('school'),
        theme: f.get('theme'),
        clock: f.get('clock'),
        view: f.get('view'),
        icons: f.get('icons'),
        motion: f.get('motion'),
      };
    }
    function paint() {
      draft = read();
      form.querySelector('.land-modes').dataset.preview = draft.school;
      const sample = form.querySelector('#face-sample');
      const subject = lesson || { name: 'Предмет', slot: 1, start: '08:00', end: '08:40', room: '' };
      applyLook({ look: draft, theme: draft.theme }, sample);
      sample.removeAttribute('style');
      sample.dataset.theme = draft.theme;
      applySchool(sample, draft.school, draft.theme);
      sample.style.setProperty('--photo-veil', veil(c.data().wallpaper, draft.theme));
      sample.innerHTML = lessonFace(
        { ...c.data(), look: draft },
        { active: subject, kind: 'active', until: 1, next: example[1] },
        true,
      );
      const remaining = Math.round((minute(subject.end) - minute(subject.start)) * 60 * 0.45);
      paintTime(
        sample.querySelector('[role=timer]'),
        Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2, '0'),
        0.55,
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
        draft.theme !== saved.theme ||
        form.elements.preset.value.trim();
      wallpaperPanel({
        ...c,
        theme: draft.theme,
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
        const preset = presets[Number(b.dataset.x)];
        draft = asLand({
          ...defaultLook,
          ...preset,
          theme: ['light', 'dark'].includes(preset.theme) ? preset.theme : draft.theme,
        });
        draw();
      };
    paint();
  }
  draw();
}
