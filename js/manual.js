import { field, btn, select, esc, empty } from './ui.js';
import { days, weekday, add, template, validBells } from './calendar.js';
import { changes } from './parse.js';
import { review } from './importer.js';

// An explicit time and a row number are required, so no bell is guessed.
export function manual(c, onlyTime = false, from = c.date()) {
  const s = c.data(),
    w = weekday(from),
    week = template(s, from);
  const line = (i, t = '', item = null) => {
    const [a, b] = t.split('-');
    return (
      '<fieldset class="manual"><legend>Занятие ' +
      (i + 1) +
      '</legend><div class="grid2">' +
      field('start', 'Начало', 'time', a) +
      field('end', 'Конец', 'time', b) +
      '</div>' +
      (onlyTime
        ? ''
        : '<div class="grid2">' +
          field('subject', 'Предмет', 'text', item?.name, 'maxlength="70"') +
          field('room', 'Кабинет', 'text', item?.room, 'maxlength="40"') +
          '</div>') +
      '</fieldset>'
    );
  };
  c.modal(
    onlyTime ? 'Звонки по дням' : 'Занятия по дням',
    select('day', 'День недели', days, days[w]) +
      empty(
        'Изменится недельный шаблон. Пустые строки пропускаются. Для отмены урока используйте редактор расписания.',
      ) +
      '<div id="manual">' +
      (week.bells[w].map((t, i) => line(i, t, week.week[w][i])).join('') || line(0)) +
      '</div>' +
      btn('manual-line', 'Ещё одно занятие') +
      '<footer><button class="primary" type="submit">Сравнить</button></footer>',
    (f) => {
      const rows = [];
      f.getAll('start').forEach((a, i) => {
        const b = f.getAll('end')[i],
          name = f.getAll('subject')[i]?.trim() || '',
          room = f.getAll('room')[i]?.trim() || '';
        if (!a && !b && !name && !room) return;
        if (!validBells([a + '-' + b])) throw Error('Проверьте время в строке ' + (i + 1));
        rows.push({ slot: i + 1, day: w, name, room, time: a + '-' + b });
      });
      const diff = rows.flatMap((r) => changes(s, [r], { scope: 2, from, mode: r.name ? 0 : 6 }));
      review(c, diff, 'Ручной ввод · ' + days[w], () => manual(c, onlyTime, from));
      return false;
    },
  );
  const form = document.querySelector('dialog form');
  form.elements.day.onchange = () => manual(c, onlyTime, add(from, form.elements.day.selectedIndex - w));
  const container = form.querySelector('#manual');
  form.querySelector('[data-act=manual-line]').onclick = () =>
    container.insertAdjacentHTML('beforeend', line(container.children.length));
}
