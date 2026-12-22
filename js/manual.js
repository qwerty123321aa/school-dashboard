import { blocks } from './blocks.js';
import { hhmm } from './planning.js';
import { field, btn, select } from './ui.js';
import { days, weekday, sameWeek, minute, template, validBells } from './calendar.js';
import { changes } from './parse.js';
import { review } from './importer.js';

// Keep edits across weekdays in the dialog until the comparison is confirmed.
export function manual(c, onlyTime = false, from = c.date(), drafts = new Map()) {
  const s = c.data(),
    w = weekday(from),
    week = template(s, from);
  const line = (i, t = '', item = null) => {
    const draft = drafts.get(w)?.[i];
    if (draft) {
      t = draft.start + '-' + draft.end;
      item = { name: draft.subject, room: draft.room };
    }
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
      '<p class="hint">Недельный шаблон. Можно заполнить несколько дней до сравнения.</p>' +
      '<div id="manual">' +
      ((drafts.get(w)?.map((r) => r.start + '-' + r.end) || week.bells[w])
        .map((t, i) => line(i, t, week.week[w][i]))
        .join('') || line(0)) +
      '</div>' +
      btn('manual-line', 'Ещё одно занятие') +
      '<footer><button class="primary" type="submit">Сравнить</button></footer>',
    (f) => {
      remember();
      const diff = [];
      for (const [day, inputs] of drafts) {
        const date = sameWeek(from, day);
        const base = template(s, date);
        const times = [];
        inputs.forEach(({ start: a, end: b, subject, room }, i) => {
          const name = subject.trim();
          if (!a && !b && !name && !room) return;
          if (!name && room) throw Error(days[day] + ' · укажите предмет для кабинета.');
          const time = a + '-' + b;
          times.push(time);
          if (!validBells(times)) throw Error(days[day] + ' · проверьте время в строке ' + (i + 1));
          const cancel = !onlyTime && !name && !!base.week[day][i];
          diff.push(
            ...changes(s, [{ slot: i + 1, day, name, room: room.trim(), time, cancel, explicitRoom: true }], {
              scope: 2,
              from: date,
              mode: name || cancel ? 0 : 6,
            }),
          );
        });
      }
      review(c, diff, 'Ручной ввод · ' + [...drafts.keys()].map((k) => days[k]).join(', '), () =>
        manual(c, onlyTime, from, drafts),
      );
      return false;
    },
  );
  const form = document.querySelector('dialog form');
  const container = form.querySelector('#manual');
  const remember = () =>
    drafts.set(
      w,
      [...container.querySelectorAll('fieldset')].map((el) => {
        const get = (k) => el.querySelector('[name="' + k + '"]')?.value || '';
        return { start: get('start'), end: get('end'), subject: get('subject'), room: get('room') };
      }),
    );
  form.elements.day.onchange = () => {
    remember();
    manual(c, onlyTime, sameWeek(from, form.elements.day.selectedIndex), drafts);
  };
  const append = () => container.insertAdjacentHTML('beforeend', line(container.children.length));
  form.querySelector('[data-act=manual-line]').onclick = append;
  if (!onlyTime)
    blocks(
      form,
      container,
      s,
      append,
      week.morning[w] ? hhmm(minute(week.morning[w][2]) + 5) : s.shift === 'Вторая' ? '14:00' : '08:00',
    );
}
