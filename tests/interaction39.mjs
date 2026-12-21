import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blank } from '../js/schema.js';
import { migrate, validate } from '../js/model.js';
import { changes, parse, subjectMap } from '../js/parse.js';
import { identify, resolveGrid } from '../js/grid-ocr.js';
import { blockOptions } from '../js/blocks.js';
import { intensity, flame } from '../js/flame.js';
const fresh = () => blank(migrate());
const from = '2026-12-16';
test('Brightness increases at successive milestones without relying on GIF frames', () => {
  let prev = intensity(0, 0.1);
  for (let stage = 1; stage < 100; stage++) {
    const next = intensity(stage, 0.1);
    assert(next.light > prev.light && next.halo > prev.halo && next.size > prev.size);
    prev = next;
  }
  assert(!flame(false).includes('<animate'));
  assert(flame(true).includes('attributeName="d"'));
});
test('Grid recognition preserves middle gaps and identifies uncertain results', () => {
  const line = (y, text, confidence = 95) => ({ bbox: { y0: y, y1: y + 30 }, text, confidence });
  const data = { blocks: [{ paragraphs: [{ lines: [line(8, 'алг14'), line(190, 'биол 5', 27)] }] }] };
  const result = resolveGrid(data, { pitch: 90, filled: [true, false, true], rects: [] }, 1, 3, 3, fresh());
  assert.equal(result.text, 'Среда\n1 Алгебра 14\n3 Биология 5');
  assert.deepEqual(result.flags, ['Ср 3']);
  assert.deepEqual(
    result.review.map((r) => r.slot),
    [1, 3],
  );
});
test('Mixed letters, personal aliases, ambiguous text and question marks', () => {
  const s = fresh();
  s.aliases.push(['геом', 'Геометрия профиля']);
  const map = subjectMap(s);
  assert.equal(identify('гесм', map).check, true);
  assert.equal(identify('геом14', map).value, 'Геометрия профиля 14');
  assert.equal(parse('1 aлг14', s, 1).rows[0].name, 'Алгебра');
  assert.equal(parse('1 ?', s, 1).errors.length, 1);
  assert.equal(parse('1 э.общ4', s, 1).rows[0].room, '4');
});
test('Opt-in bell completion preserves existing intervals and blank lessons', () => {
  const s = fresh();
  s.bells[3] = ['08:30-09:00'];
  const rows = parse('Ср\n1 инф\n3 История 4', s, 0).rows;
  const diff = changes(s, rows, {
    scope: 2,
    from,
    mode: 0,
    generate: { first: '08:00', length: 40, gap: 10 },
  });
  assert.deepEqual(s.week[3], []);
  for (const change of diff) change.apply(s);
  validate(s);
  assert.deepEqual(s.bells[3], ['08:30-09:00', '09:10-09:50', '10:00-10:40']);
  assert.equal(s.week[3][1], null);
  assert.equal(s.week[3][2].name, 'История');
});
test('Manual palette includes custom subjects once, with explicit room removal', () => {
  const s = migrate();
  s.overrides[from] = [{ name: 'Шахматы', room: '23' }];
  const opts = blockOptions(s);
  assert.equal(opts.filter((n) => n === 'Шахматы').length, 1);
  const rows = [{ name: 'Шахматы', day: 3, slot: 1, room: '', explicitRoom: true }];
  changes(s, rows, { scope: 0, from, mode: 0 })[0].apply(s);
  assert.equal(s.overrides[from][0].room, '');
});
