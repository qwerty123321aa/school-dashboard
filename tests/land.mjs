import test from 'node:test';
import assert from 'node:assert/strict';
import { variant, variants, themes } from '../js/land.js';
import { look, defaultLook } from '../js/atelier.js';
import { clockOf, clocks, faces } from '../js/faces.js';
import { veil } from '../js/wallpaper.js';
import { initial } from '../js/calendar.js';
import { migrate } from '../js/model.js';

test('Exactly two app-wide choices, including the first launch wizard', () => {
  assert.deepEqual(Object.keys(variants), ['dark', 'light']);
  for (const theme of Object.keys(variants)) {
    const modes = themes(theme);
    assert.equal(modes.match(/name="theme"/g).length, 2);
    assert.ok(modes.includes('value="' + theme + '" checked'));
    assert.equal(themes(theme, true).match(/aria-pressed="true"/g).length, 1);
  }
});
test('Legacy profiles adopt ЕГЭLAND while original data and manual timers are preserved', () => {
  const s = migrate(initial());
  for (const [theme, expected] of [
    ['midnight', 'dark'],
    ['material', 'light'],
    ['glass', 'dark'],
    ['custom', 'light'],
    ['dark', 'dark'],
    ['light', 'light'],
  ]) {
    s.theme = theme;
    s.background = '#ededed';
    for (const cards of faces) {
      for (const [j, clock] of clocks.entries()) {
        s.look = { ...defaultLook, cards, clock, style: 'Aurora' };
        const original = structuredClone(s);
        const effective = look(s);
        assert.equal(variant(s), expected);
        assert.equal(effective.cards, 'ЕГЭLAND');
        assert.equal(clockOf(effective), j === 7 ? 5 : j);
        assert.deepEqual(s, original);
      }
    }
  }
});
test('Wallpapers keep the selected mode and add contrast only when necessary', () => {
  const light = { id: '6', dim: 0 },
    dark = { id: 'custom', brightness: 25, dim: 10 };
  assert.equal(veil(light, 'light'), 'transparent');
  assert.notEqual(veil(dark, 'light'), 'transparent');
  assert.equal(veil(dark, 'dark'), 'transparent');
  assert.notEqual(veil(light, 'dark'), 'transparent');
  assert.equal(veil(undefined, 'dark'), 'transparent');
});
