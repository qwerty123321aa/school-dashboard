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

  await hit('tab', 'tasks');
  await hit('create', 'task');
  await dialog.locator('[name=title]').fill('Проверить главы');
  await dialog.locator('[name=subject]').fill('История');
  await save();
  await hit('tab', 'home');
  await hit('tab', 'board');
  await hit('availability');
  await dialog.locator('[name=windows]').check();
  await dialog.locator('[name=limit]').fill('40');
  await save();
  await hit('replan');
  assert.match(await dialog.textContent(), /Проверить главы/);
  await dialog.locator('[name=planFirst]').selectOption({ index: 1 });
  await save();
  await hit('tab', 'more');
  await hit('tab', 'focus');
  await hit('focus-start', 'watch');
  await dialog.locator('[name=task]').selectOption({ index: 1 });
  await save();
  await p.clock.setFixedTime(new Date('2026-12-16T09:25:00+10:00'));
  await hit('focus-stop');
  await dialog.locator('[name=result]').fill('Разобрал две главы');
  await dialog.locator('[name=outcome]').selectOption('Закончил');
  await save();
  await hit('tab', 'more');
  await hit('tab', 'stats');
  await hit('metric-details');
  assert.match(await dialog.textContent(), /Проверить главы/);
  await hit('close');
  await hit('tab', 'more');
  await hit('tab', 'settings');
  await hit('design');
  await dialog.locator('[name=density]').selectOption('Крупная');
  await save();
  await p.reload();
  await p.locator('html[data-density]').waitFor();
  assert.equal(await p.locator('html').getAttribute('data-density'), 'Крупная');
  await hit('tab', 'more');
  await hit('tab', 'settings');
  await hit('school-year');
  await dialog.locator('[name=year]').fill('Следующий год');
  await save();
  await p.waitForFunction(() => sessionStorage.getItem('school.active-profile') !== 'main');
  await hit('tab', 'exam');
  assert.match(await p.locator('main').textContent(), /История/);
  assert.deepEqual(errors, []);
  console.log('PASS replanning with priority, session outcome, analytics, density and academic year');
} finally {
  await browser.close();
  await server.close();
}
