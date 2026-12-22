import { epoch, local, add, daily, minute } from './calendar.js';
export const hhmm = (m) =>
  String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
export const prefs = (s) => ({ start: '09:00', end: '21:00', travel: 30, ...s.planning });
export function free(s, d, clock = local()) {
  const p = prefs(s),
    school = daily(s, d).entries,
    last = school.at(-1),
    start = Math.max(
      minute(p.start),
      last && !p.windows ? minute(last.end) + p.travel : 0,
      d === clock.date ? Math.ceil(clock.sec / 300) * 5 : 0,
    ),
    end = minute(p.end);
  if (d < clock.date) return [];
  const busy = s.records
    .filter((x) => x.type === 'event' && x.date === d)
    .map((x) => [minute(x.start), minute(x.start) + x.minutes])
    .sort((a, b) => a[0] - b[0]);
  if (p.windows && school.length) {
    for (const l of school) busy.push([minute(l.start), minute(l.end)]);
    busy.push([minute(school[0].start) - p.travel, minute(school[0].start)]);
    busy.push([minute(last.end), minute(last.end) + p.travel]);
  }
  if (p.lunchStart && p.lunchEnd) busy.push([minute(p.lunchStart), minute(p.lunchEnd)]);
  busy.sort((a, b) => a[0] - b[0]);
  const result = [];
  let cursor = start;
  for (const [a, b] of busy) {
    if (a > cursor && cursor < end) result.push([cursor, Math.min(end, a)]);
    cursor = Math.max(cursor, b);
  }
  if (cursor < end) result.push([cursor, end]);
  return result;
}
export function windows(s, first, last, length, clock = local()) {
  const out = [];
  for (let d = first, i = 0; d <= last && i < 91; d = add(d, 1), i++)
    for (const [a, b] of free(s, d, clock))
      if (b - a >= length) out.push({ date: d, start: hhmm(a), minutes: length });
  return out;
}
export const event = (r, slot) => ({
  id: crypto.randomUUID(),
  type: 'event',
  title: r.title,
  subject: r.subject || '',
  body: '',
  priority: r.priority || 'Обычный',
  kind: r.ege ? 'Подготовка к экзамену' : 'Учёба',
  taskId: r.id,
  ...slot,
});
export function suggestions(s, task, first, last, length) {
  const whole = windows(s, first, last, length)
    .slice(0, 3)
    .map((v) => [v]);
  if (length >= 20) {
    const half = Math.ceil(length / 2),
      one = windows(s, first, last, half)[0];
    if (one) {
      const shadow = { ...s, records: [...s.records, event(task, one)] },
        two = windows(shadow, one.date, last, length - half);
      const next = two.find((v) => v.date !== one.date) || two[0];
      if (next) whole.push([one, next]);
    }
  }
  return whole;
}
export function estimate(s, r) {
  const completed = s.records
    .filter(
      (t) => t.type === 'task' && t.done && t.subject === r.subject && t.kind === r.kind && t.id !== r.id,
    )
    .sort((a, b) => b.finished.localeCompare(a.finished));
  const times = completed
    .map((t) =>
      Math.round(
        s.records.filter((l) => l.type === 'log' && l.taskId === t.id).reduce((a, l) => a + l.minutes, 0),
      ),
    )
    .filter(Boolean)
    .slice(0, 3);
  return {
    times,
    minutes: times.length ? Math.round(times.reduce((a, v) => a + v) / times.length) : r.estimate || 45,
  };
}
export const eventEnded = (r) => epoch(r.date, r.start) + r.minutes * 60000 <= Date.now();
export function simulate(s, addition) {
  const start = minute(addition.start),
    end = start + addition.minutes;
  if (end > 1440) throw Error('Интервал выходит за границу дня.');
  const overlap = (a, b) => start < b && a < end;
  const lesson = daily(s, addition.date).entries.find((r) => overlap(minute(r.start), minute(r.end)));
  if (lesson) throw Error('В это время идёт занятие: ' + lesson.name);
  const hits = s.records.filter(
    (r) =>
      r.type === 'event' && r.date === addition.date && overlap(minute(r.start), minute(r.start) + r.minutes),
  );
  if (hits.some((r) => !r.taskId))
    throw Error('Пересечение с закреплённым событием: ' + hits.find((r) => !r.taskId).title);
  const shadow = { ...s, records: [...s.records.filter((r) => !hits.includes(r)), addition] },
    moves = [],
    unplaced = [];
  for (const r of hits) {
    const task = s.records.find((t) => t.id === r.taskId),
      candidate = windows(shadow, addition.date, task?.date || addition.date, r.minutes)[0];
    if (candidate) {
      const moved = { ...r, ...candidate };
      moves.push(moved);
      shadow.records.push(moved);
    } else unplaced.push(r.title);
  }
  const horizon = add(addition.date, 6),
    trial = { ...shadow, records: [...shadow.records] },
    fits = [],
    tight = [];
  const work = s.records
    .filter((r) => r.type === 'task' && !r.done && r.date >= addition.date && r.date <= horizon)
    .sort((a, b) => a.date.localeCompare(b.date));
  for (const task of work) {
    const credited = trial.records
      .filter(
        (r) =>
          r.taskId === task.id &&
          (r.type === 'log' || (r.type === 'event' && r.date >= addition.date && r.date <= task.date)),
      )
      .reduce((a, r) => a + r.minutes, 0);
    const left = Math.ceil((task.estimate || estimate(s, task).minutes) - credited);
    if (left <= 0) {
      fits.push(task.title);
      continue;
    }
    const slot = windows(trial, addition.date, task.date, left)[0];
    if (slot) {
      trial.records.push(event(task, slot));
      fits.push(task.title);
    } else tight.push(task.title);
  }
  return { addition, moves, unplaced, shadow, fits, tight };
}
