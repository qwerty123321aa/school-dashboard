import test from 'node:test';
import assert from 'node:assert/strict';
import { migrate } from '../js/model.js';
import { free, windows, estimate, simulate, event } from '../js/planning.js';
const date = '2080-12-16',
  clock = { date: '2080-12-15', sec: 0 };
function fixture() {
  const s = migrate();
  s.dayMode[date] = 'off';
  s.planning = { start: '15:00', end: '19:00', travel: 30 };
  return s;
}
const task = {
  id: 'a',
  title: 'Тема',
  type: 'task',
  date,
  subject: 'История',
  kind: 'Практика',
  priority: 'Обычный',
  ege: true,
  estimate: 45,
  done: false,
};
test('Open intervals exclude existing events and respect exact boundaries', () => {
  const s = fixture();
  s.records.push(event(task, { date, start: '16:00', minutes: 60 }));
  assert.deepEqual(free(s, date, clock), [
    [900, 960],
    [1020, 1140],
  ]);
  assert.equal(windows(s, date, date, 100, clock)[0].start, '17:00');
});
test('Rehearsal has no side effects and preserves the deadline', () => {
  const s = fixture();
  s.records = [task, event(task, { date, start: '15:00', minutes: 45 })];
  const before = structuredClone(s);
  const v = simulate(s, { id: 'w', type: 'event', title: 'Вебинар', date, start: '15:00', minutes: 60 });
  assert.equal(v.moves[0].start, '16:00');
  assert.deepEqual(s, before);
  assert.deepEqual(v.fits, ['Тема']);
});
test('Duration forecast uses measured sessions for finished similar tasks', () => {
  const s = fixture();
  s.records = [
    { ...task, id: 'old', done: true, finished: date },
    { type: 'log', taskId: 'old', minutes: 19 },
    { type: 'log', taskId: 'old', minutes: 22 },
    { type: 'event', taskId: 'old', minutes: 90 },
  ];
  assert.deepEqual(estimate(s, task), { minutes: 41, times: [41] });
});
