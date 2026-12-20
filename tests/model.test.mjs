import test from 'node:test';
import assert from 'node:assert/strict';
import { initial, state, local, daily } from '../js/calendar.js';
import { migrate, validate, progress } from '../js/model.js';
import { conflicts, dailyMinutes } from '../js/records.js';
import { autoIcon, subjectIcon } from '../js/subject-icons.js';

test('Migration preserves populated dates, gaps, rooms and personal colours', () => {
  const old = initial();
  old.overrides['2026-12-16'] = [null, { name: 'История', room: '12А' }];
  old.specialBells['2026-12-16'] = ['08:30-09:00', '09:10-09:40'];
  old.theme = 'custom';
  old.accent = '#a1e123';
  const snapshot = migrate(old);
  for (const k of Object.keys(old).filter((k) => k !== 'version')) assert.deepEqual(snapshot[k], old[k]);
  snapshot.week[1][0].room = '42';
  assert.notEqual(snapshot.week[1][0].room, old.week[1][0].room);
  assert.equal(migrate(snapshot).records.length, 0);
  assert.throws(() => migrate({ ...old, version: 8 }));
});
test('Bell boundaries use Khabarovsk and half-open intervals', () => {
  const data = migrate();
  for (const [time, kind] of [
    ['07:59:59', 'before'],
    ['08:00:00', 'active'],
    ['08:25:00', 'break'],
    ['08:30:00', 'active'],
    ['09:10:00', 'break'],
    ['13:55:00', 'done'],
  ]) {
    assert.equal(state(data, local(new Date('2026-12-14T' + time + '+10:00'))).kind, kind);
  }
  assert.equal(local(new Date('2026-12-14T14:00:00Z')).date, '2026-12-15');
});
test('Per-date overrides and morning cancellations apply to planning', () => {
  const s = migrate(),
    d = '2026-12-14';
  s.overrides[d] = [null, { name: 'Замена', room: '8' }];
  s.morningDates[d] = null;
  assert.equal(daily(s, d).entries.length, 1);
  assert.equal(conflicts(s, { date: d, start: '09:15', minutes: 10 }), undefined);
  assert.equal(conflicts(s, { date: d, start: '09:24', minutes: 2 }).title, 'Замена');
  s.dayMode[d] = 'off';
  assert.equal(daily(s, d).kind, 'off');
});
test('Only logs count towards actual time; empty plans have no percentage', () => {
  const s = migrate(),
    date = '2026-12-20';
  s.records = [
    { type: 'event', date, minutes: 50, kind: 'Подготовка к ЕГЭ' },
    { type: 'log', date, minutes: 12, ege: true },
  ];
  assert.deepEqual(dailyMinutes(s, date), { actual: 12, ege: 12, planned: 50 });
  assert.deepEqual(progress([]), { done: 0, total: 0, pct: null });
});
test('Import rejects invalid basic mathematics scores and missing fields', () => {
  const s = migrate();
  s.records = [
    {
      id: 'mock1',
      type: 'mock',
      date: '2026-12-20',
      title: 'Пробник',
      body: '',
      subject: 'Базовая математика',
      score: 80,
    },
  ];
  assert.throws(() => validate(s));
  s.records[0].score = 5;
  assert.equal(validate(s), s);
  delete s.records[0].body;
  assert.throws(() => validate(s));
});
test('Every initial subject has a specific icon and can be customised', () => {
  const s = migrate();
  for (const item of s.week.flat().filter(Boolean)) assert.notEqual(autoIcon(item.name), 'book');
  s.subjectIcons.push({ subject: 'Кружок', icon: 'physics' });
  assert.equal(subjectIcon('Кружок', s), 'physics');
  assert.equal(validate(s), s);
});
