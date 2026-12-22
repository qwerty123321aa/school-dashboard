import { chromium } from 'playwright';
import { preview } from 'vite';
import assert from 'node:assert/strict';
import { initial } from '../../js/calendar.js';

const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const p = await browser.newPage({ viewport: { width: 360, height: 800 }, hasTouch: true, locale: 'ru-RU' });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.setDefaultTimeout(5000);
  await p.clock.setFixedTime(new Date('2026-12-16T09:12:00+10:00'));
  await p.addInitScript((f) => {
    if (!localStorage.getItem('school-dashboard.v1'))
      localStorage.setItem('school-dashboard.v1', JSON.stringify(f));
  }, initial());
  await p.goto(server.resolvedUrls.local[0]);
  const hit = (act, x) =>
    p
      .locator('[data-act="' + act + '"]' + (x ? '[data-x="' + x + '"]' : ''))
      .first()
      .click();
  const dialog = p.locator('#sheet[open]');
  const save = async () => {
    await dialog.locator('button[type=submit]').click();
    await dialog.waitFor({ state: 'hidden' });
  };
  const slot = (i) => dialog.locator('#slot-list fieldset').nth(i);
  const room = (i) => slot(i).locator('[name=room]');
  const count = () => dialog.locator('#slot-list fieldset').count();
  await hit('tab', 'week');
  await hit('day-editor');
  assert.equal(await count(), 7);
  await room(1).fill('А-404');
  await slot(0).locator('.cut-slot').click();
  assert.equal(await room(0).inputValue(), 'А-404');
  await dialog.locator('.append-slot').click();
  assert.equal(await count(), 7);
  assert.equal(await room(0).inputValue(), 'А-404');
  await dialog.locator('[data-pos="0"] .remove').click();
  await dialog.locator('.rewind').click();
  assert.equal(await room(0).inputValue(), 'А-404');
  await dialog.locator('.day-copy summary').click();
  await dialog.locator('[name=copy]').fill('2026-12-15');
  await dialog.locator('.load-day').click();
  assert.equal(await slot(0).locator('[name=subject]').inputValue(), 'Геометрия');
  assert.match(await dialog.locator('[data-pos="0"]').textContent(), /Геометрия/);
  assert.equal(await dialog.locator('.rewind').isDisabled(), true);
  await room(0).fill('В-303');
  await save();
  await p.reload();
  await hit('tab', 'week');
  await hit('day-editor');
  assert.equal(await room(0).inputValue(), 'В-303');
  await dialog.locator('[data-act=close]').click();
  await hit('scope', 'week');
  await hit('day-editor');
  assert.equal(await slot(0).locator('[name=subject]').inputValue(), 'Алгебра');
  await dialog.locator('[data-act=close]').click();
  console.log('PASS day slots, draft retained, undo, copying, date override and weekly template');

  await hit('tab', 'tasks');
  await hit('create', 'task');
  const name = 'Сочинение <план> & цитаты';
  for (const [key, value] of Object.entries({ title: name, date: '2026-12-16', subject: 'Русский язык' })) {
    await dialog.locator('[name=' + key + ']').fill(value);
  }
  await save();
  const card = p.locator('button.land-task').filter({ hasText: name });
  await card.waitFor();
  await p.locator('#query').fill('нет совпадений');
  assert.equal(await card.count(), 0);
  await p.locator('#query').fill('');
  await hit('task-view', 'Календарь');
  await card.waitFor();
  await hit('task-view', 'Список');
  await card.scrollIntoViewIfNeeded();
  const box = await card.boundingBox();
  await p.mouse.move(box.x + 40, box.y + box.height / 2);
  await p.mouse.down();
  await p.mouse.move(box.x + 160, box.y + box.height / 2, { steps: 10 });
  await p.mouse.up();
  await card.waitFor({ state: 'hidden' });
  await hit('task-filter', 'Архив');
  await card.waitFor();
  assert.match(await card.textContent(), /Выполнено/);
  await p.locator('.done-row .unfinish').click();
  await card.waitFor({ state: 'hidden' });
  await hit('task-filter', 'Сегодня');
  await card.waitFor();
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(errors, []);
  console.log('PASS task calendar, search, swipe, archive undo, narrow display');
} finally {
  await browser.close();
  await server.close();
}
