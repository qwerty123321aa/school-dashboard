import test from 'node:test';
import assert from 'node:assert/strict';
import { initial, local, setZone, epoch, lessons, validBells } from '../js/calendar.js';
import { migrate, validate } from '../js/model.js';
import { blank, toggleCycle } from '../js/schema.js';
import { changes, parse } from '../js/parse.js';
import { natural, distribute } from '../js/insights.js';
import { clean } from '../js/share.js';

test('3.0 preserves legacy data but starts a new user without any preset records', () => {
  const s = migrate(initial());
  assert.deepEqual(s.week, initial().week);
  assert(s.ready);
  const empty = validate(blank(migrate()));
  assert.equal(empty.week.flat().length, 0);
  assert.equal(empty.exam.length, 0);
  assert(!empty.ready);
});
test('timezone handling includes daylight saving changes', () => {
  setZone('America/New_York');
  assert.equal(epoch('2026-03-09') - epoch('2026-03-08'), 23 * 3600000);
  setZone('Asia/Kathmandu');
  assert.equal(local(new Date('2026-01-11T18:15:00Z')).date, '2026-01-12');
  setZone('Asia/Vladivostok');
});
test('weekly, date, and even ISO week changes remain separate', () => {
  const s = migrate();
  toggleCycle(s, true);
  const from = '2027-01-11',
    snapshot = structuredClone(s.week);
  const { rows } = parse('Пн\n1 История 5', s, 0);
  for (const x of changes(s, rows, { scope: 2, from, mode: 0 })) x.apply(s);
  assert.equal(lessons(s, from)[0].room, '5');
  assert.deepEqual(s.week, snapshot);
  for (const x of changes(s, parse('1 каб. А-31', s, 5).rows, { scope: 0, from, mode: 5 })) x.apply(s);
  assert.equal(lessons(s, from)[0].room, 'А-31');
  assert.equal(s.second.week[1][0].room, '5');
  validate(s);
});
test('range cancellation cannot erase the regular template', () => {
  const s = migrate(),
    from = '2027-01-11',
    to = '2027-01-12';
  const diff = changes(s, parse('1', s, 4).rows, { scope: 1, from, to, mode: 4 });
  assert.equal(diff.length, 2);
  diff[0].apply(s);
  assert.equal(lessons(s, from)[0], null);
  assert(lessons(s, to)[0]);
  assert(s.week[1][0]);
  validate(s);
});
test('custom aliases, natural input and OCR mistakes', () => {
  const s = migrate();
  s.aliases = [['англ', 'Английский язык']];
  assert.equal(parse('1 Англ. 4', s, 1).rows[0].name, 'Английский язык');
  assert.equal(parse('1 110:00-11:00', s, 6).errors.length, 1);
  assert.deepEqual(natural('История, параграф 15, к четвергу', '2027-01-11'), {
    subject: 'История',
    title: 'параграф 15',
    date: '2027-01-14',
  });
});
test('anonymous template is an allowlist, including nested lesson properties', () => {
  const s = migrate();
  s.week[1][0].body = 'private';
  s.records.push({ subject: 'private' });
  s.overrides.private = [];
  const out = clean(s);
  assert.deepEqual(Object.keys(out), ['format', 'week', 'bells', 'morning']);
  assert(!JSON.stringify(out).includes('private'));
});
test('16 or more consecutive intervals are supported', () => {
  const t = (i) => String(i).padStart(2, '0') + ':00';
  assert(validBells(Array.from({ length: 18 }, (_, i) => t(i) + '-' + t(i + 1))));
});
test('proposal leaves breaks and reports overflow without altering records', () => {
  const s = migrate(),
    date = '2080-12-16';
  s.dayMode[date] = 'off';
  s.planning = { start: '15:00', end: '16:10', travel: 0 };
  s.records.push({ type: 'task', date, title: 'A', id: 'a', priority: 'Высокий', estimate: 100 });
  const result = distribute(s, date, 1);
  assert.deepEqual(
    result.events.map((x) => x.start),
    ['15:00', '15:55'],
  );
  assert.equal(result.rest.length, 1);
  assert.equal(s.records.length, 1);
});

test('3.1 keeps wallpapers in private backups and out of shared schedules', () => {
  const s = migrate(initial());
  const w = {
    id: 'custom',
    photo: 'data:image/webp;base64,UklGRg==',
    brightness: 115,
    blur: 6,
    dim: 35,
    transparency: 42,
    tone: 'auto',
  };
  s.wallpaper = w;
  assert.deepEqual(migrate(JSON.parse(JSON.stringify(s))).wallpaper, w);
  assert(!('wallpaper' in clean(s)));
  for (const bad of [
    { photo: undefined },
    { photo: 'https://example.org/bg.jpg' },
    { photo: 'data:image/svg+xml;base64,QQ==' },
    { id: '../test' },
    { transparency: 101 },
    { dim: -1 },
    { blur: 1.2 },
    { tone: 'url' },
    { brightness: 256 },
  ]) {
    assert.throws(() => validate({ ...s, wallpaper: { ...w, ...bad } }));
  }
});
