import { daily, minute, weekday, add, type Schedule } from '../schedule/time.ts';
import { local } from '../../../js/calendar.js';
type StudyRecord = {
  type: string;
  date: string;
  minutes?: number;
  ege?: boolean;
  subject?: string;
  kind?: string;
};
export function dailyMinutes(s: Schedule & { records: StudyRecord[] }, date: string, through = date) {
  const events = s.records.filter((r) => r.date === date && (r.type !== 'log' || date <= through));
  return {
    actual: events.filter((r) => r.type === 'log').reduce((a, r) => a + (r.minutes ?? 0), 0),
    ege: events.filter((r) => r.type === 'log' && r.ege).reduce((a, r) => a + (r.minutes ?? 0), 0),
    planned:
      daily(s, date).entries.reduce((a, r) => a + minute(r.end) - minute(r.start), 0) +
      events
        .filter((r) => r.type === 'event' && r.kind !== 'Личное')
        .reduce((a, r) => a + (r.minutes ?? 0), 0),
  };
}
export function weekMinutes(s: { records: StudyRecord[] }, name: string, date = local().date) {
  const start = add(date, -((weekday(date) + 6) % 7));
  return s.records.reduce(
    (sum, r) =>
      sum +
      (r.type === 'log' && r.ege && r.subject === name && r.date >= start && r.date <= date
        ? (r.minutes ?? 0)
        : 0),
    0,
  );
}
