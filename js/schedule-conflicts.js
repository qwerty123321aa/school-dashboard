import { daily, local, minute, add } from './calendar.js';
import { windows } from './planning.js';
import { esc, dateText } from './ui.js';

export function scheduleConflicts(old, next, clock = local()) {
  const dates = new Map(),
    conflicts = [];
  for (const record of next.records) {
    if (record.type !== 'event' || record.done || record.date < clock.date) continue;
    const a = minute(record.start),
      b = a + record.minutes;
    if (record.date === clock.date && b * 60 <= clock.sec) continue;
    if (!dates.has(record.date))
      dates.set(
        record.date,
        [old, next].map((s) => daily(s, record.date).entries),
      );
    const [before, after] = dates.get(record.date);
    const lessons = after.filter((lesson) => {
      const start = Math.max(a, minute(lesson.start)),
        end = Math.min(b, minute(lesson.end));
      return start < end && !before.some((prev) => minute(prev.start) <= start && minute(prev.end) >= end);
    });
    if (lessons.length) conflicts.push({ record, lessons });
  }
  return conflicts.sort(
    (a, b) => a.record.date.localeCompare(b.record.date) || a.record.start.localeCompare(b.record.start),
  );
}
export function alternativeSlots(next, r, clock = local()) {
  const shadow = { ...next, records: next.records.filter((x) => x.id !== r.id) };
  const task = r.taskId && next.records.find((t) => t.id === r.taskId);
  const horizon = add(r.date, 6),
    until = task && task.date < horizon ? task.date : horizon;
  return windows(shadow, r.date, until, r.minutes, clock).slice(0, 2);
}
export async function resolveScheduleMoves(old, next) {
  const conflicts = scheduleConflicts(old, next);
  for (const [index, { record: r, lessons }] of conflicts.entries()) {
    const slots = alternativeSlots(next, r);
    const dialog = document.createElement('dialog');
    dialog.className = 'conflict-sheet';
    dialog.innerHTML =
      '<form method="dialog"><h2>Урок совпадает с делом</h2><p><strong>' +
      esc(r.title) +
      '</strong><br>' +
      dateText(r.date) +
      ' · ' +
      esc(r.start) +
      ' · ' +
      r.minutes +
      ' мин</p><p>' +
      lessons.map((l) => esc(l.name) + ' · ' + l.start + '–' + l.end).join('<br>') +
      '</p>' +
      '<p>' +
      (slots.length ? 'Выберите новое время для дела.' : 'Свободного окна в ближайшие дни нет.') +
      '</p><footer>' +
      slots
        .map((s, i) => '<button value="' + i + '">' + dateText(s.date) + ' · ' + s.start + '</button>')
        .join('') +
      '<button value="keep">Оставить на месте</button><button value="cancel">Отменить правку расписания</button></footer>' +
      (conflicts.length > 1 ? '<small>Дело ' + (index + 1) + ' из ' + conflicts.length + '</small>' : '') +
      '</form>';
    document.body.append(dialog);
    const choice = await new Promise((resolve) => {
      dialog.onclose = () => resolve(dialog.returnValue);
      dialog.showModal();
    });
    dialog.remove();
    if (choice === 'keep') continue;
    const slot = slots.find((_, i) => String(i) === choice);
    if (!slot) throw Error('Изменение расписания отменено.');
    Object.assign(r, slot);
  }
}
