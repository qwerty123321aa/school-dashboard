import test from 'node:test';
import assert from 'node:assert/strict';
import { sameWeek, preventNewOverlaps } from '../js/calendar.js';
import { migrate } from '../js/model.js';
import { toggleCycle } from '../js/schema.js';
import { changes } from '../js/parse.js';
test('weekly import from Wednesday keeps Monday, Friday and Sunday in one ISO week', () => {
  let s = migrate();
  toggleCycle(s, true);
  const rows = [1, 5].map((day) => ({ day, slot: 1, name: 'Новая пара', room: '23' }));
  for (const change of changes(s, rows, { scope: 2, from: '2026-12-23', mode: 0 })) change.apply(s);
  assert.equal(s.second.week[1][0].name, 'Новая пара');
  assert.equal(s.second.week[5][0].name, 'Новая пара');
  assert.equal(s.week[1][0].name, 'Алгебра');
  assert.equal(sameWeek('2027-01-03', 1), '2026-12-28');
  assert.equal(sameWeek('2026-12-28', 0), '2027-01-03');
});
test('new conflicts on a date or weekly template fail before persistence, old ones remain editable', () => {
  const s = migrate(),
    n = structuredClone(s);
  n.specialBells['2026-12-21'] = ['08:00-08:25', ...s.bells[1].slice(1)];
  assert.throws(() => preventNewOverlaps(s, n), /Нулевое/);
  assert.doesNotThrow(() => preventNewOverlaps(n, n));
  n.morningDates['2026-12-21'] = null;
  assert.doesNotThrow(() => preventNewOverlaps(s, n));
  n.bells[1][0] = '08:00-08:25';
  assert.throws(() => preventNewOverlaps(s, n), /Нулевое/);
});
