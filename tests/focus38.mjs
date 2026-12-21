import { test } from 'node:test';
import assert from 'node:assert/strict';
import { phase, togglePause, studyDays, timeDisplay } from '../js/energy.js';
import { fmtMin } from '../js/ui.js';
import { validate, migrate } from '../js/model.js';
import { dailyMinutes } from '../js/records.js';

const start = Date.parse('2026-12-16T23:50:00+10:00');
const watch = () => ({ start, mode: 'watch', subject: 'История', ege: true });
test('Stopwatch spans local midnight and excludes pauses after reload', () => {
  const state = migrate();
  state.timer = watch();
  togglePause(state.timer, start + 300000);
  const timer = migrate(JSON.parse(JSON.stringify(state))).timer;
  assert.equal(phase(timer, start + 600000).elapsed, 300);
  togglePause(timer, start + 900000);
  assert.equal(phase(timer, start + 1200000).elapsed, 600);
  assert.deepEqual(
    [...studyDays(timer, start + 1200000)],
    [
      ['2026-12-16', 300000],
      ['2026-12-17', 300000],
    ],
  );
  assert.equal(timeDisplay(3661), '01:01:01');
});
test('Pomodoro stops at target, even on late wake-up, and breaks are excluded', () => {
  const timer = { ...watch(), mode: 'focus', minutes: 25 };
  togglePause(timer, start + 300000);
  togglePause(timer, start + 900000);
  assert.equal(phase(timer, start + 1200000).left, 900);
  assert.equal(
    [...studyDays(timer, start + 5000000).values()].reduce((a, b) => a + b),
    1500000,
  );
  assert.equal(studyDays({ ...timer, mode: 'break' }, start + 5000000).size, 0);
});
test('Time is rounded after addition and before splitting hours', () => {
  assert.equal(fmtMin(54.9), '55 мин');
  assert.equal(fmtMin(119.9), '2 ч 0 мин');
  const date = '2026-12-16',
    s = migrate();
  s.records = [
    { type: 'log', date, minutes: 0.45, ege: true },
    { type: 'log', date, minutes: 0.45, ege: false },
    { type: 'event', kind: 'Личное', date, minutes: 300 },
  ];
  const stats = dailyMinutes(s, date);
  assert.equal(fmtMin(stats.actual), '1 мин');
  assert.equal(stats.ege, 0.45);
  assert.equal(dailyMinutes(s, date, '2026-12-15').actual, 0);
});
test('Invalid pause sequences and unknown designs cannot be imported', () => {
  const s = migrate();
  s.timer = { ...watch(), pauses: [[start + 5000, start + 1000]] };
  assert.throws(() => validate(s));
  s.timer = null;
  s.look = {
    style: 'Стандарт',
    cards: 'ЕГЭLAND',
    view: 'Лента',
    clock: 'По дизайну',
    icons: 'Цветные',
    motion: 'Минимум',
    accent: '#ffffff',
    school: 'cats',
  };
  validate(s);
  s.look.school = 'invalid';
  assert.throws(() => validate(s));
});
