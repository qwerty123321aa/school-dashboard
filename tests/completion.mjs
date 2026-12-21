import test from 'node:test';
import assert from 'node:assert/strict';
import { migrate, validate, due } from '../js/model.js';
import { completed, unfinish, finishTask, cancellation } from '../js/completion.js';
import { completeExam, coursePalette } from '../js/exam-board.js';
import { dailyMinutes, row } from '../js/records.js';
import { dateText } from '../js/ui.js';
const date = '2026-12-16';
const fresh = () => {
  const s = migrate();
  completeExam(s, 0, 0, date);
  return s;
};
test('Undoing a standalone increment after a JSON round trip creates no debt', () => {
  const s = migrate(JSON.parse(JSON.stringify(fresh())));
  const id = s.records[0].id;
  completeExam(s, 0, 1, date);
  completeExam(s, 1, 0, date);
  const rest = structuredClone(s.records.slice(1));
  unfinish(s, id);
  assert.deepEqual(s.records, rest);
  assert.throws(() => unfinish(s, id));
  validate(s);
});
test('Finishing a planned assignment retains deadline, notes and prior progress', () => {
  const s = fresh(),
    t = s.records[0];
  delete t.completion;
  Object.assign(t, { finished: '', done: false, date: '2026-12-14', body: 'Черновик', percent: 65 });
  const before = structuredClone(t);
  completeExam(s, 0, 0, date);
  assert.equal(t.finished, date);
  assert.match(row(t), new RegExp('Выполнено · ' + dateText(date)));
  unfinish(s, t.id);
  assert.deepEqual(t, before);
  assert(due(t, date));
  validate(s);
});
test('3.5 increments need an explicit choice and support both outcomes', () => {
  const s = fresh(),
    t = s.records[0];
  delete t.completion;
  assert.equal(cancellation(s, t), 'ask');
  assert.throws(() => unfinish(s, t.id));
  const next = structuredClone(s);
  unfinish(next, t.id, 'reopen');
  assert(!next.records[0].done);
  validate(next);
  unfinish(s, t.id, 'remove');
  assert.equal(s.records.length, 0);
});
test('Never discard an edited quick mark or a task linked to a time log', () => {
  for (const edit of [
    (s, t) => (t.body = 'Заметка'),
    (s, t) =>
      s.records.push({
        type: 'log',
        id: 'time',
        date,
        title: 'Работа',
        minutes: 20,
        subject: t.subject,
        body: '',
        ege: true,
        taskId: t.id,
      }),
  ]) {
    const s = fresh(),
      t = s.records[0];
    edit(s, t);
    assert.equal(cancellation(s, t), 'reopen');
    unfinish(s, t.id, 'remove');
    assert.equal(s.records[0], t);
    assert(!t.done);
    validate(s);
  }
});
test('Latest completion uses action order when the clock is frozen', () => {
  const s = fresh(),
    t = s.records[0];
  const other = { ...t, id: 'other' };
  s.records.push(other);
  finishTask(s, other, date);
  finishTask(s, t, date);
  assert.equal(completed(s.records)[0], t);
});
test('Import rejects broken completion metadata', () => {
  for (const value of [-1, 100, '5']) {
    const s = fresh();
    s.records[0].completion.previous = value;
    assert.throws(() => validate(s));
  }
});
test('Custom exam palette affects both themes without changing default palettes', () => {
  const cfg = fresh().exam[0],
    base = coursePalette(cfg);
  const custom = coursePalette({ ...cfg, color: '#c04050', customColor: true });
  assert.notEqual(base[1], custom[1]);
  assert.notEqual(base[2], custom[2]);
  assert.equal(base[0], custom[0]);
});
test('Personal plans and elapsed learning time stay separate', () => {
  const s = fresh(),
    start = dailyMinutes(s, date);
  s.records.push(
    { type: 'event', kind: 'Личное', date, minutes: 120 },
    { type: 'event', kind: 'Учёба', date, minutes: 30 },
    { type: 'log', date, minutes: 15, ege: true },
  );
  assert.deepEqual(dailyMinutes(s, date), { planned: start.planned + 30, actual: 15, ege: 15 });
});
