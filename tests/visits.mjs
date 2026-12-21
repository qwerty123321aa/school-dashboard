import test from 'node:test';
import assert from 'node:assert/strict';
import { nextGreeting } from '../js/greetings.js';
import { completeExam } from '../js/exam-board.js';
import { initial } from '../js/calendar.js';
import { migrate } from '../js/model.js';
import { alternativeSlots, scheduleConflicts } from '../js/schedule-conflicts.js';
import { packSnapshot, unpackSnapshot } from '../js/snapshot-media.js';
import { weekMinutes } from '../js/exams.js';

test('Each visit uses a new Cyrillic phrase, including between cycles', () => {
  let state, previous;
  for (let cycle = 0; cycle < 5; cycle++) {
    const words = new Set();
    for (let i = 0; i < 12; i++) {
      state = nextGreeting(state, () => 0.5);
      assert.match(state.last, /^[А-Яа-яёЁ ]+$/);
      assert.notEqual(state.last, previous);
      previous = state.last;
      words.add(previous);
    }
    assert.equal(words.size, 12);
  }
});
test('Choosing an assignment, or a standalone mark, leaves the earlier deadline open', () => {
  const s = migrate();
  s.records = ['a', 'b'].map((id, i) => ({
    type: 'task',
    ege: true,
    kind: 'Домашнее задание',
    subject: s.exam[0].name,
    title: id,
    id,
    date: '2026-12-1' + i,
  }));
  completeExam(s, 0, 0, '2026-12-15', 'b');
  completeExam(s, 0, 0, '2026-12-15', null);
  assert(!s.records[0].done);
  assert(s.records[1].done && s.records[2].completion.quick);
  assert.throws(() => completeExam(s, 0, 0, '2026-12-15', 'b'));
});
test('Changed lessons offer slots respecting other events and travel time', () => {
  const s = migrate(initial()),
    date = '2026-12-16',
    clock = { date, sec: 3600 * 8 };
  s.specialBells[date] = ['08:00-08:40'];
  s.overrides[date] = [{ name: 'Английский', room: '5' }];
  s.records = [
    { type: 'event', id: 'a', date, start: '10:00', minutes: 30 },
    { type: 'event', id: 'b', date, start: '11:00', minutes: 60 },
  ];
  const n = structuredClone(s);
  n.specialBells[date] = ['10:00-10:30'];
  assert.equal(scheduleConflicts(s, n, clock).length, 1);
  assert.equal(scheduleConflicts(s, s, clock).length, 0);
  const slots = alternativeSlots(n, n.records[0], clock);
  assert.equal(slots.length, 2);
  assert.equal(slots[0].start, '12:00');
  assert.equal(n.records[0].start, '10:00');
});
test('Weekly totals count only recorded exam study for the selected subject', () => {
  const log = { type: 'log', subject: 'История', ege: true, minutes: 25, date: '2026-12-14' };
  const records = [
    log,
    { ...log, date: '2026-12-13' },
    { ...log, date: '2026-12-17' },
    { ...log, type: 'event' },
    { ...log, ege: false },
    { ...log, subject: 'Химия' },
  ];
  assert.equal(weekMinutes({ records }, 'История', '2026-12-16'), 25);
});
test('Backup media round-trip preserves duplicate payloads and legacy snapshots', async () => {
  const payload = 'data:image/jpeg;base64,' + 'A'.repeat(1200),
    original = { portrait: payload, items: [{ payload }] };
  const { data, links, assets } = await packSnapshot(structuredClone(original));
  assert.equal(assets.size, 1);
  assert.equal(links.length, 2);
  assert.equal(data.portrait, null);
  assert.deepEqual(unpackSnapshot({ data, links }, assets), original);
  assert.deepEqual(unpackSnapshot({ data: original }, new Map()), original);
});
