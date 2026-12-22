import { epoch, daily, add, local } from './calendar.js';
import { native, syncReminders, updateWidget } from '../src/native/bridge.ts';

let processed,
  running = Promise.resolve();
export function syncAgenda(data, profile, report, force = false) {
  if (!native) return;
  const day = local().date;
  if (!force && processed?.data === data && processed.day === day) return;
  processed = { data, day };
  const revision = processed;
  running = running
    .then(async () => {
      if (revision !== processed) return;
      const now = Date.now();
      const events = data.records.filter((r) => r.type === 'event' && r.date >= day && !r.done);
      const tasks = data.records
        .filter((r) => r.type === 'task' && !r.done)
        .sort((a, b) => a.date.localeCompare(b.date));
      const reminders = [];
      if (data.reminders) {
        for (const r of events) reminders.push({ at: epoch(r.date, r.start), title: r.title });
        const counts = new Map();
        for (const t of tasks) counts.set(t.date, (counts.get(t.date) || 0) + 1);
        for (const [date, count] of counts)
          reminders.push({ at: epoch(date, '08:00'), title: 'Задания на сегодня · ' + count });
      }
      const lessons = [];
      for (let i = 0; i < 14; i++) {
        const date = add(day, i);
        for (const l of daily(data, date).entries)
          lessons.push({
            date,
            name: l.name,
            room: l.room || '',
            start: epoch(date, l.start),
            end: epoch(date, l.end),
            time: l.start,
          });
      }
      if (data.alerts) {
        for (const [i, lesson] of lessons.entries()) {
          const next = lessons[i + 1];
          reminders.push({
            at: lesson.start,
            title: lesson.name + (lesson.room ? ' · каб. ' + lesson.room : ''),
          });
          if (next?.start !== lesson.end)
            reminders.push({
              at: lesson.end,
              title:
                next?.date === lesson.date
                  ? 'Перемена · ' + next.name + ' в ' + next.time
                  : 'Занятия закончились',
            });
        }
      }
      await Promise.all([
        updateWidget({ lessons, task: tasks[0]?.title || '' }),
        syncReminders(
          reminders
            .filter((r) => r.at > now)
            .sort((a, b) => a.at - b.at)
            .slice(0, 48),
          profile,
        ),
      ]);
    })
    .catch((err) => {
      if (revision === processed) {
        processed = null;
        report(err);
      }
    });
}
