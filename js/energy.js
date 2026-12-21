import { esc, fmtMin } from './ui.js';
import { local } from './calendar.js';
export function phase(timer, now = Date.now()) {
  const total = timer.minutes * 60,
    elapsed = Math.min(total, Math.max(0, Math.floor((now - timer.start) / 1000)));
  const stage = timer.mode === 'focus' ? Math.floor(elapsed / 600) : 0;
  return { stage, left: total - elapsed, progress: elapsed / total, elapsed };
}
const flame =
  '<svg class="energy-fire" viewBox="0 0 52 62" aria-hidden="true"><path fill="currentColor" d="M25 1C39 11 43 23 40 31Q45 29 47 21C62 54 35 65 19 60C1 55 -4 35 11 19Q10 30 18 31C15 16 28 13 25 1Z"/><path fill="#fff5c3" d="M27 29C33 38 41 45 34 54C28 61 14 57 16 46Q16 42 21 38Q21 43 24 43Z"/></svg>';
export function energy(s, t) {
  const today = local().date;
  const minutes = Math.floor(
    s.records.filter((r) => r.type === 'log' && r.date === today).reduce((a, r) => a + r.minutes, 0),
  );
  return (
    '<div class="energy" data-mode="' +
    (t?.mode || 'idle') +
    '"><div class="energy-ring">' +
    '<svg viewBox="0 0 300 300" class="energy-arc" aria-hidden="true"><circle cx="150" cy="150" r="132" stroke-width="9" stroke="currentColor" opacity=".14"/><circle cx="150" cy="150" r="146" stroke-width="4" stroke="currentColor" pathLength="120" stroke-dasharray=".32 1.68"/><circle class="progress-arc" cx="150" cy="150" r="132" stroke-width="10" stroke-linecap="round" stroke="currentColor" pathLength="100" stroke-dasharray="100" transform="rotate(-90 150 150)"/></svg>' +
    '<div class="energy-dot"></div>' +
    flame +
    '<strong id="focus-clock">' +
    (t ? '…' : '25:00') +
    '</strong><small>' +
    esc(t?.mode === 'break' ? 'Перерыв' : t?.subject || 'Концентрация') +
    '</small></div>' +
    '<div id="energy-text" role="status">' +
    (t ? '' : 'Каждые 10 минут фокуса пламя становится ярче') +
    '</div>' +
    '<div class="energy-tally">За сегодня записано · ' +
    fmtMin(minutes) +
    '</div></div>'
  );
}
export function paintEnergy(t) {
  const el = document.querySelector('.energy');
  if (!el || !t) return;
  const { stage, left, progress } = phase(t);
  const clock = el.querySelector('#focus-clock');
  clock.textContent =
    String(Math.floor(left / 60)).padStart(2, '0') + ':' + String(left % 60).padStart(2, '0');
  el.querySelector('.progress-arc').style.strokeDashoffset = 100 * (1 - progress);
  el.style.setProperty('--sweep', progress * 360 + 'deg');
  if (el.dataset.stage === String(stage)) return;
  el.dataset.stage = String(stage);
  const pause = t.mode === 'break';
  const tone = stage ? Math.max(5, 51 - 5 * stage) : 0;
  el.style.setProperty('--heat', pause ? '#7ce4fb' : stage ? 'hsl(' + tone + ' 99% 63%)' : '#dbff55');
  el.classList.toggle('lit', stage > 0);
  const text = pause
    ? 'Расслабьте плечи и дайте глазам отдохнуть.'
    : stage
      ? stage * 10 +
        ' мин фокуса · ' +
        ['Так держать!', 'Отличный темп!', 'Есть прогресс!', 'Шаг за шагом!'][(stage - 1) % 4]
      : t.minutes > 10
        ? 'Первое пламя через 10 минут'
        : 'Одна задача. Один подход.';
  el.querySelector('#energy-text').textContent = text;
  if (
    stage &&
    document.documentElement.dataset.motion !== '1' &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches
  )
    el.querySelector('.energy-fire').animate(
      [{ transform: 'scale(1)' }, { transform: 'scale(1.45)' }, { transform: 'scale(1)' }],
      { duration: 850 },
    );
}
