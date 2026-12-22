import test from 'node:test';
import assert from 'node:assert/strict';
import { migrate, validate } from '../js/model.js';
import { choose } from '../js/exams.js';
import { free } from '../js/planning.js';
import { distribute } from '../js/insights.js';
import { local, add } from '../js/calendar.js';

test('Returning to ЕГЭ restores its original scale and mock, separate from ОГЭ', () => {
  const s = migrate();
  const change = (mode) => {
    const f = new FormData();
    f.set('mode', mode);
    f.set('course', 'История');
    f.set('other', '');
    choose(s, f);
    validate(s);
  };
  s.records.push({
    type: 'mock',
    id: 'trial',
    title: 'Пробник',
    date: '2026-12-01',
    body: '',
    subject: 'История',
    score: 80,
  });
  change('ОГЭ');
  assert.equal(s.exam[0].max, 5);
  assert.equal(s.records[0].examMode, 'ЕГЭ');
  change('ЕГЭ');
  assert.equal(s.exam[0].max, 100);
  assert.equal(s.records[0].score, 80);
});
test('Free windows exclude lessons, travel and lunch on a school day', () => {
  const s = migrate();
  s.planning = {
    windows: true,
    start: '07:00',
    end: '16:00',
    travel: 15,
    lunchStart: '14:00',
    lunchEnd: '14:40',
  };
  const slots = free(s, '2026-12-16', { date: '2026-12-15', sec: 0 });
  assert.deepEqual(slots[0], [420, 465]);
  assert.deepEqual(slots.at(-1), [880, 960]);
  assert.ok(slots.every(([a, b]) => b <= 840 || a >= 880));
});
test('Planning observes daily cap and prioritizes selected task', () => {
  const s = migrate(),
    d = add(local().date, 1);
  s.planning = { start: '16:00', end: '21:00', travel: 0, limit: 20 };
  s.records = ['first', 'priority'].map((id) => ({
    type: 'task',
    id,
    title: id,
    subject: '',
    priority: 'Обычный',
    date: d,
    estimate: 20,
    done: false,
  }));
  const p = distribute(s, d, 1, 'priority');
  assert.equal(p.events.length, 1);
  assert.equal(p.events[0].taskId, 'priority');
  assert.equal(p.events[0].minutes, 20);
  assert.equal(p.rest.length, 1);
});

import { reviewQueue } from '../js/practice.js';
test('Review combines four sources and a scheduled retry preserves the date of the error', () => {
  const s = migrate();
  s.practice = [
    { kind: 'error', title: 'Дата', date: '2026-12-05' },
    { kind: 'review', title: 'Формула', date: '2026-12-06' },
  ];
  s.library = [{ type: 'card', title: 'Правило', date: '2026-12-07' }];
  s.exam[0].topics = [{ name: 'Причастия', status: 'Повторить' }];
  assert.deepEqual(
    reviewQueue(s, '2026-12-07').map((v) => v.title),
    ['Дата', 'Формула', 'Правило', 'Причастия'],
  );
  s.practice[0].repeatAt = '2026-12-09';
  assert.equal(reviewQueue(s, '2026-12-08').length, 3);
  assert.equal(s.practice[0].date, '2026-12-05');
});
