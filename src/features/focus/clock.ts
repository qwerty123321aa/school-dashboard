import { local, epoch, add } from '../../../js/calendar.js';
type Pause = [number, number | null];
export type Timer = { start: number; pauses?: Pause[] } & (
  | { mode: 'watch' }
  | { mode: 'focus' | 'break'; minutes: number }
);
export function paused(timer?: Timer | null) {
  return timer?.pauses?.at(-1)?.[1] === null;
}
export function togglePause(timer: Timer, now = Date.now()) {
  const pauses: Pause[] = (timer.pauses ??= []);
  if (paused(timer)) pauses.at(-1)![1] = Math.max(now, pauses.at(-1)![0]);
  else pauses.push([Math.max(now, pauses.at(-1)?.[1] ?? timer.start), null]);
}

export function phase(timer: Timer, now = Date.now()) {
  const watch = timer.mode === 'watch';
  const total = watch ? Infinity : timer.minutes * 60;
  const idle = (timer.pauses ?? []).reduce((ms, [a, b]) => ms + Math.max(0, Math.min(b ?? now, now) - a), 0);
  const elapsed = Math.min(total, Math.max(0, Math.floor((now - timer.start - idle) / 1000)));
  const stage = timer.mode === 'break' ? 0 : Math.floor(elapsed / 600);
  return {
    stage,
    left: total - elapsed,
    progress: watch ? elapsed / (elapsed + 1200) : elapsed / total,
    elapsed,
  };
}

// Accumulate only active intervals and attribute each to the local day on which it happened.
export function studyDays(timer: Timer, now = Date.now()) {
  const days = new Map<string, number>();
  if (timer.mode === 'break') return days;
  let start = timer.start,
    budget = timer.mode === 'watch' ? Infinity : timer.minutes * 60000;
  for (const [a, b] of [...(timer.pauses ?? []), [now, null] as Pause]) {
    const end = Math.min(a, now, start + budget);
    while (start < end) {
      const date = local(new Date(start)).date;
      const stop = Math.min(end, epoch(add(date, 1)));
      if (stop <= start) throw Error('Проверьте часовой пояс.');
      days.set(date, (days.get(date) || 0) + (stop - start));
      budget -= stop - start;
      start = stop;
    }
    if (!budget || b === null || b >= now) break;
    start = b;
  }
  return days;
}

export function timeDisplay(seconds: number) {
  const digits = (n: number) => String(n).padStart(2, '0');
  return (
    (seconds >= 3600 ? digits(Math.floor(seconds / 3600)) + ':' : '') +
    digits(Math.floor(seconds / 60) % 60) +
    ':' +
    digits(seconds % 60)
  );
}
