import { flame, intensity } from './flame.js';
import { esc, fmtMin } from './ui.js';
import { local, epoch, add } from './calendar.js';

export function paused(timer) {
  return timer?.pauses?.at(-1)?.[1] === null;
}
export function togglePause(timer, now = Date.now()) {
  const pauses = (timer.pauses ??= []);
  if (paused(timer)) pauses.at(-1)[1] = Math.max(now, pauses.at(-1)[0]);
  else pauses.push([Math.max(now, pauses.at(-1)?.[1] ?? timer.start), null]);
}

export function phase(timer, now = Date.now()) {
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
export function studyDays(timer, now = Date.now()) {
  const days = new Map();
  if (timer.mode === 'break') return days;
  let start = timer.start,
    budget = timer.mode === 'watch' ? Infinity : timer.minutes * 60000;
  for (const [a, b] of [...(timer.pauses ?? []), [now, null]]) {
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

export function timeDisplay(seconds) {
  const digits = (n) => String(n).padStart(2, '0');
  return (
    (seconds >= 3600 ? digits(Math.floor(seconds / 3600)) + ':' : '') +
    digits(Math.floor(seconds / 60) % 60) +
    ':' +
    digits(seconds % 60)
  );
}
export function energy(s, t) {
  const today = local().date;
  const minutes = s.records
    .filter((r) => r.type === 'log' && r.date === today)
    .reduce((a, r) => a + r.minutes, 0);
  const animated =
    t &&
    !paused(t) &&
    s.look?.motion !== 'Минимум' &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const label = t?.mode === 'break' ? 'Перерыв' : t?.mode === 'watch' ? 'Секундомер' : 'Таймер';
  return `<div class="energy" data-mode="${t?.mode || 'idle'}" data-paused="${paused(t)}">
    <div class="hearth">
      <div class="ember">${flame(animated)}</div>
      <strong id="focus-clock" role="timer">${t ? '…' : '25:00'}</strong>
      <small>${paused(t) ? 'Пауза · ' : ''}${label}${t?.subject ? ' · ' + esc(t.subject) : ''}</small>
    </div>
    <div id="energy-text" role="status">${t ? '' : 'Чем дольше занимаешься, тем ярче огонь'}</div>
    <div class="energy-tally">За сегодня записано · ${fmtMin(minutes)}</div></div>`;
}
export function paintEnergy(t) {
  const el = document.querySelector('.energy');
  if (!el || !t) return;
  const { stage, left, elapsed, progress } = phase(t);
  const clock = el.querySelector('#focus-clock');
  const text = timeDisplay(t.mode === 'watch' ? elapsed : left);
  if (clock.textContent === text) return;
  clock.textContent = text;
  clock.classList.toggle('long', text.length > 5);
  const heat = t.mode === 'break' ? 0.15 : progress;
  const { size, halo, light } = intensity(stage, heat);
  el.style.setProperty('--size', size);
  el.style.setProperty('--heat', halo);
  el.style.setProperty('--luminance', light);
  if (el.dataset.stage === String(stage)) return;
  el.dataset.stage = String(stage);
  el.querySelector('#energy-text').textContent =
    t.mode === 'break'
      ? 'Дай глазам отдохнуть'
      : stage
        ? stage * 10 +
          ' мин фокуса · ' +
          ['Так держать!', 'Отличный темп!', 'Есть прогресс!', 'Шаг за шагом!'][(stage - 1) % 4]
        : 'Время для одного дела';
}

export function bindLandscape(root) {
  const horizontal = matchMedia('(orientation: landscape)');
  const html = document.documentElement;
  horizontal.addEventListener('change', () => html.removeAttribute('data-controls'));
  root.addEventListener('click', (event) => {
    if (
      horizontal.matches &&
      event.target.closest('.panel:has(.energy:not([data-mode="idle"]))') &&
      !event.target.closest('button')
    )
      html.toggleAttribute('data-controls');
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && horizontal.matches && html.dataset.page === 'focus')
      html.setAttribute('data-controls', '');
  });
}
