import test from 'node:test';
import assert from 'node:assert/strict';
import { initial, state } from '../js/calendar.js';
import { validate, migrate } from '../js/model.js';
import { clocks, faces, clockOf, faceOf, lessonFace, designDashboard } from '../js/faces.js';
import { defaultLook } from '../js/atelier.js';

test('3.1 settings and old presets retain their own timer', () => {
  const s = migrate(initial());
  assert.equal(faceOf(s.look), 0);
  assert.equal(clockOf(s.look), 0);
  s.look = {
    style: 'Mono',
    clock: 'Полоса',
    view: 'Лента',
    icons: 'Контурные',
    motion: 'Минимум',
    accent: '#addeff',
  };
  s.looks = [{ ...s.look, name: 'Мой вариант' }];
  assert.deepEqual(validate(s).look, s.look);
  assert.equal(clockOf(s.look), 1);
  assert.equal(faceOf(s.looks[0]), 0);
  assert.throws(() => validate({ ...s, look: { ...s.look, cards: 'bad' } }));
  assert.throws(() => validate({ ...s, look: { ...s.look, clock: 'bad' } }));
});
test('Each face allows its own clock or an independent override, without affecting wallpaper, icons or order', () => {
  const s = migrate(initial());
  s.wallpaper = { id: '2', tone: 'auto', dim: 20, blur: 5, transparency: 35 };
  const copy = structuredClone(s);
  for (const [i, cards] of faces.entries()) {
    for (const [j, clock] of clocks.entries()) {
      const look = { ...defaultLook, cards, clock };
      const n = migrate(JSON.parse(JSON.stringify({ ...s, look, looks: [{ ...look, name: 'Мой' }] })));
      assert.equal(faceOf(n.look), i);
      assert.equal(clockOf(n.look), j === 7 ? [0, 0, 3, 4, 5, 6, 5][i] : j);
      assert.equal(n.looks[0].clock, clock);
      for (const k of ['wallpaper', 'layout', 'week', 'subjectIcons', 'hidden'])
        assert.deepEqual(n[k], copy[k]);
    }
  }
});
test('New faces handle cancellations, holidays, untrusted text and the last bell', () => {
  const s = migrate(initial());
  s.week[3][1].name = '<Алгебра>';
  s.week[3][1].room = '<14>';
  for (const cards of faces.slice(1)) {
    s.look = { ...defaultLook, cards };
    const c = { date: '2026-12-16', sec: 9 * 3600 + 12 * 60, time: '09:12' };
    const home = {};
    designDashboard(s, c, state(s, c), home, null, s.layout);
    assert.ok(!home.lesson.includes('<Алгебра>') && !home.lesson.includes('<14>'));
    assert.ok(home.lesson.includes('&lt;Алгебра&gt;'));
    assert.ok(home.lesson.includes('id="count"'));
    const ended = state(s, { ...c, sec: 13 * 3600 + 45 * 60 });
    assert.ok(!lessonFace(s, ended).includes('id="count"'));
    const off = state({ ...s, dayMode: { [c.date]: 'off' } }, c);
    assert.ok(lessonFace(s, off).includes('Выходной'));
    const holiday = state({ ...s, holidays: [{ from: c.date, to: c.date, name: 'Каникулы' }] }, c);
    assert.ok(lessonFace(s, holiday).includes('Каникулы'));
  }
});

test('ЕГЭLAND preview is isolated and uses a large timer unless explicitly overridden', () => {
  const s = migrate(initial());
  s.look = { ...defaultLook, cards: 'ЕГЭLAND' };
  const now = state(s, { date: '2026-12-16', sec: 9 * 3600 + 12 * 60, time: '09:12' });
  const preview = lessonFace(s, now, true);
  assert.match(preview, /sd-land/);
  assert.match(preview, /sd-watch t5/);
  assert.ok(!preview.includes('id="count"'));
  s.look.clock = 'Кольцо';
  assert.match(lessonFace(s, now), /sd-watch t0/);
  const gap = state(s, { date: '2026-12-16', sec: 9 * 3600 + 30 * 60, time: '09:30' });
  assert.match(lessonFace(s, gap), /До конца перемены/);
});
