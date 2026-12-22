import { flame, intensity } from './flame.js';
import { esc, fmtMin } from './ui.js';
import { local } from './calendar.js';

import { paused, phase, timeDisplay } from '../src/features/focus/clock.ts';
export { paused, phase, timeDisplay, studyDays, togglePause } from '../src/features/focus/clock.ts';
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
