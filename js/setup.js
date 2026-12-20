import { field, select, esc, btn, save, empty, icon } from './ui.js';
import { profileName, setName } from './profiles.js';
import { levels, toggleCycle } from './schema.js';
import { cards } from './model.js';
import { examFields, bindExam, choose } from './exams.js';
import { hhmm } from './planning.js';
import { minute, short, template } from './calendar.js';

const names = ['Профиль', 'Расписание', 'Звонки', 'Экзамены', 'Внешний вид', 'Сегодня'];
const themes = {
  dark: 'AMOLED Premium',
  midnight: 'Midnight',
  light: 'Light',
  material: 'Material',
  glass: 'Glass',
  custom: 'Custom',
};
const check = (name, title, active, value = 'yes') =>
  '<label class="check"><input type="checkbox" name="' +
  name +
  '" value="' +
  esc(value) +
  '" ' +
  (active ? 'checked' : '') +
  '>' +
  title +
  '</label>';
function profileFields(s) {
  const zones = [
    ...new Set([
      s.zone,
      'UTC',
      'Europe/Moscow',
      'Asia/Vladivostok',
      ...(Intl.supportedValuesOf?.('timeZone') || []),
    ]),
  ];
  return (
    field(
      'nickname',
      'Имя или псевдоним',
      'text',
      profileName() === 'Мой профиль' ? '' : profileName(),
      'maxlength="48" autocomplete="given-name"',
    ) +
    '<div class="grid2">' +
    select('level', 'Где учусь', levels, s.level) +
    field('group', 'Класс или группа', 'text', s.group, 'maxlength="40"') +
    '</div>' +
    select('zone', 'Часовой пояс', zones, s.zone) +
    select('shift', 'Смена', ['Первая', 'Вторая'], s.shift) +
    check('alternate', 'Чередовать недели по ISO', s.alternate)
  );
}
function changeProfile(s, f) {
  for (const k of ['level', 'group', 'zone', 'shift']) s[k] = f.get(k);
  toggleCycle(s, f.has('alternate'));
}
export function school(c) {
  c.modal(
    'Профиль и учёба',
    profileFields(c.data()) +
      empty(
        'Колледж и вуз включают студенческий режим. Смена определяет начало шаблона звонков. Чётная неделя получает отдельный шаблон.',
      ) +
      save,
    async (f) => {
      await c.update((s) => changeProfile(s, f), 'Профиль и учёба');
      setName(f.get('nickname').trim() || 'Мой профиль');
      c.render();
    },
  );
}
export function bellTemplate(c) {
  const s = c.data();
  c.modal(
    'Шаблон звонков',
    field('first', 'Начало', 'time', s.shift === 'Вторая' ? '14:00' : '08:00', 'required') +
      field('count', 'Занятий', 'number', 7, 'required min="1" max="720"') +
      field(
        'length',
        'Длительность, мин',
        'number',
        ['Колледж', 'Вуз'].includes(s.level) ? 90 : 40,
        'required min="1"',
      ) +
      field('pause', 'Перемена, мин', 'number', 10, 'required min="0"') +
      [1, 2, 3, 4, 5, 6, 0].map((w) => check('day', short[w], !s.off.includes(w), w)).join('') +
      empty('Заменит интервалы выбранных дней текущего шаблона. Даты с личными звонками сохранятся.') +
      save,
    (f) => {
      const bells = [];
      let start = minute(f.get('first'));
      for (let i = 0; i < Number(f.get('count')); i++) {
        const end = start + Number(f.get('length'));
        if (end >= 1440) throw Error('Последний звонок выходит за пределы дня.');
        bells.push(hhmm(start) + '-' + hhmm(end));
        start = end + Number(f.get('pause'));
      }
      if (!f.has('day')) throw Error('Выберите дни.');
      return c.update((n) => {
        for (const d of f.getAll('day')) template(n, c.date()).bells[d] = [...bells];
      }, 'Шаблон звонков');
    },
  );
}
export function onboarding(c) {
  let step = 0;
  let weekPref;
  const draw = () => {
    const s = c.data(),
      forms = [
        profileFields(s),
        select(
          'week',
          'Учебная неделя',
          ['Пять дней', 'Шесть дней', 'Каждый день'],
          weekPref || (s.off.includes(6) ? 'Пять дней' : s.off.length ? 'Шесть дней' : 'Каждый день'),
        ) +
          '<div class="stack">' +
          btn('photo', 'Фото, камера или текст') +
          btn('read-week', 'Файл или шаблон JSON') +
          btn('setup-manual', 'Заполнить вручную') +
          '</div>' +
          empty('Занятий в шаблоне · ' + s.week.flat().filter(Boolean).length + '. Можно настроить позже.'),
        '<div class="stack">' +
          btn('bell-template', 'Создать по длительности') +
          btn('photo', 'Фото или список звонков', '6') +
          btn('setup-bells', 'Вручную по дням') +
          '</div>' +
          empty(
            'Интервалов · ' + s.bells.flat().length + '. Времена для разных дней редактируются отдельно.',
          ),
        examFields(s),
        '<div class="sample"><span>Сегодня</span><strong>Мой учебный день</strong><progress value=".55"></progress></div><label>Тема<select name="theme">' +
          Object.entries(themes)
            .map(
              ([v, t]) =>
                '<option value="' + v + '" ' + (v === s.theme ? 'selected' : '') + '>' + t + '</option>',
            )
            .join('') +
          '</select></label>' +
          field('accent', 'Акцент', 'color', s.accent) +
          check('compact', 'Компактный вид', s.compact),
        select(
          'first',
          'Сверху',
          s.layout.map((k) => cards[k]),
          cards[s.layout[0]],
        ) + s.layout.map((k) => check('widget', cards[k], !s.hidden.includes(k), k)).join(''),
      ];
    c.modal(
      'School Dashboard',
      '<div class="setup"><div class="stepbar">' +
        names.map((_, j) => '<i class="' + (j <= step ? 'on' : '') + '"></i>').join('') +
        '</div><small>Шаг ' +
        (step + 1) +
        ' из 6 · ' +
        names[step] +
        '</small><h1>' +
        [
          'Добро пожаловать',
          'Твоя неделя',
          'Время занятий',
          'К чему готовимся?',
          'Выбери свой стиль',
          'Главное на сегодня',
        ][step] +
        '</h1>' +
        forms[step] +
        '</div><footer>' +
        (step ? btn('prev-setup', 'Назад') : '') +
        '<button type="submit" class="primary">' +
        (step === 5 ? 'Открыть приложение' : 'Далее') +
        '</button></footer>' +
        btn('skip-setup', 'Завершить настройку сейчас', '', 'textbtn'),
      async (f) => {
        await c.update((n) => {
          if (!step) changeProfile(n, f);
          if (step === 1)
            n.off = f.get('week') === 'Пять дней' ? [0, 6] : f.get('week') === 'Шесть дней' ? [0] : [];
          if (step === 3) choose(n, f);
          if (step === 4) {
            n.theme = f.get('theme');
            n.accent = f.get('accent');
            n.compact = f.has('compact');
          }
          if (step === 5) {
            const key = n.layout.find((k) => cards[k] === f.get('first'));
            n.layout = [key, ...n.layout.filter((k) => k !== key)];
            n.hidden = n.layout.filter((k) => !f.getAll('widget').includes(k));
            n.ready = true;
          }
        }, 'Настройка · ' + names[step]);
        if (!step && f.get('nickname').trim()) setName(f.get('nickname'));
        if (++step < 6) {
          draw();
          return false;
        }
      },
    );
    const form = document.querySelector('dialog form');
    if (step === 1)
      form.elements.week.onchange = () => {
        weekPref = form.elements.week.value;
      };
    if (step === 3) bindExam(form);
    if (step === 4) {
      form.oninput = () => {
        const el = form.querySelector('.sample');
        el.style.setProperty('--swatch', form.elements.accent.value);
        el.dataset.theme = form.elements.theme.value;
        el.style.padding = form.elements.compact.checked ? '12px' : '24px';
      };
      form.oninput();
    }
    form.querySelector('[data-act=prev-setup]')?.addEventListener('click', () => {
      step--;
      draw();
    });
    form.querySelector('[data-act=skip-setup]').onclick = async () => {
      try {
        await c.update((n) => (n.ready = true), 'Первый запуск');
        document.querySelector('dialog').close();
      } catch (e) {
        c.error(e);
      }
    };
  };
  const sheet = document.querySelector('dialog');
  sheet.addEventListener('close', () => {
    if (!c.data().ready && !sheet.open && c.page() === 'home') draw();
  });
  c.wizard = draw;
  draw();
}
