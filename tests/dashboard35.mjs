import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exchange, readDay } from '../js/day-edit.js';
import { completeExam, motif } from '../js/exam-board.js';
import { catalogue } from '../js/schema.js';
import { phase } from '../js/energy.js';
import { available } from '../js/journal.js';
import { migrate, validate } from '../js/model.js';

const date = '2026-12-16';
test('Swapping slots carries rooms and moves into empty periods without shifting bells', () => {
  const s = migrate(),
    list = s.week[3],
    before = structuredClone(list);
  exchange(list, 1, 2);
  assert.deepEqual(list[1], before[2]);
  assert.deepEqual(list[2], before[1]);
  list[1] = null;
  exchange(list, 2, 1);
  assert.deepEqual(list[1], before[1]);
  assert.equal(list[2], null);
  assert.throws(() => exchange(list, 2, 1));
  validate(s);
});
test('Day editor accepts free periods, rejects overlaps and orphan rooms', () => {
  const f = new FormData();
  for (const [a, b, n, r] of [
    ['09:00', '09:30', ' История ', '3'],
    ['09:30', '10:00', '', ''],
  ]) {
    for (const [k, v] of Object.entries({ start: a, end: b, subject: n, room: r })) f.append(k, v);
  }
  assert.deepEqual(readDay(f), {
    items: [{ name: 'История', room: '3' }, null],
    intervals: ['09:00-09:30', '09:30-10:00'],
  });
  f.append('start', '09:55');
  f.append('end', '10:35');
  assert.throws(() => readDay(f), /пересечений/);
  const blank = new FormData();
  blank.set('start', '09:00');
  blank.set('end', '10:00');
  blank.set('subject', '');
  blank.set('room', '17');
  assert.throws(() => readDay(blank), /кабинет/);
});
test('Exam shortcut uses only matching work by earliest due date and then adds individual completions', () => {
  const s = migrate();
  completeExam(s, 0, 0, date);
  const t = s.records[0];
  assert(t.done);
  assert.equal(t.percent, 100);
  s.records.push(
    { ...t, completion: undefined, id: 'later', done: false, finished: '', percent: 0, date: '2026-12-17' },
    { ...t, completion: undefined, id: 'first', done: false, finished: '', percent: 0, date: '2026-12-10' },
    {
      ...t,
      completion: undefined,
      id: 'school',
      ege: false,
      done: false,
      finished: '',
      percent: 0,
      date: '2026-11-29',
    },
  );
  completeExam(s, 0, 1, date);
  completeExam(s, 1, 0, date);
  completeExam(s, 0, 0, date);
  assert.equal(s.records.length, 6);
  assert.deepEqual(
    s.records.slice(1, 4).map((r) => r.done),
    [false, true, false],
  );
  assert.equal(s.records[2].finished, date);
  completeExam(s, 0, 0, date);
  completeExam(s, 0, 0, date);
  assert.equal(s.records.length, 7);
  validate(s);
});
test('Distinct subject headers for all subjects', () => {
  assert.equal(new Set(catalogue.map((x) => motif(x)[1])).size, catalogue.length);
  assert.equal(motif('Химия')[0], 'H₂O');
  assert.equal(motif('Астрономия')[0], 'АС');
});
test('Energy milestones come from real elapsed time, excluding breaks', () => {
  const timer = { start: 100000, minutes: 25, mode: 'focus' };
  for (const [after, stage, left] of [
    [599999, 0, 901],
    [600000, 1, 900],
    [1200000, 2, 300],
    [1700000, 2, 0],
  ]) {
    const current = phase(timer, timer.start + after);
    assert.equal(current.stage, stage);
    assert.equal(current.left, left);
  }
  assert.equal(phase({ ...timer, mode: 'break' }, timer.start + 1200000).stage, 0);
});
test('Suggested diary times respect classes, travel, busy events and current time', () => {
  const s = migrate(),
    clock = { date, sec: 9 * 3600 };
  s.records.push({ type: 'event', date, start: '14:30', minutes: 60 });
  assert.equal(available(s, date, 30, clock)[0], '15:30');
  assert.deepEqual(available(s, date, 30, { date, sec: 20 * 3600 + 40 * 60 }), []);
});
test('An imported portrait cannot be a remote URL', () => {
  const s = migrate();
  s.portrait = 'https://example.org/a.jpg';
  assert.throws(() => validate(s));
});
