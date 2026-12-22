import pkg from '../../package.json' with { type: 'json' };
import { chromium } from 'playwright';
import { resolve, sep } from 'node:path';
import { initial } from '../../js/calendar.js';
import assert from 'node:assert/strict';
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const ctx = await b.newContext({
  viewport: { width: 412, height: 915 },
  locale: 'ru-RU',
  permissions: ['microphone'],
});
const p = await ctx.newPage();
p.setDefaultTimeout(20000);
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
const hit = (a, x) =>
  p
    .locator('[data-act="' + a + '"]' + (x === undefined ? '' : '[data-x="' + x + '"]'))
    .first()
    .click();
const dlg = p.locator('dialog[open]'),
  fill = (n, v) => dlg.locator('[name="' + n + '"]').fill(String(v)),
  save = async () => {
    await dlg.locator('button[type=submit]').click();
    await dlg.waitFor({ state: 'hidden' });
  },
  tab = (k) => hit('tab', k);
const snap = () =>
  p.evaluate(async () => {
    const id = sessionStorage.getItem('school.active-profile'),
      name = 'school-dashboard.v2' + (id === 'main' ? '' : '.' + id);
    const db = await new Promise((r) => {
      const q = indexedDB.open(name);
      q.onsuccess = () => r(q.result);
    });
    const row = await new Promise((r) => {
      const q = db.transaction('meta').objectStore('meta').get('live');
      q.onsuccess = () => r(q.result);
    });
    db.close();
    return row.data;
  });
try {
  await p.addInitScript((fixture) => {
    if (!localStorage.getItem('school-dashboard.v1'))
      localStorage.setItem('school-dashboard.v1', JSON.stringify(fixture));
  }, initial());
  const http = await import('node:http'),
    { readFile } = await import('node:fs/promises');
  let root = resolve(process.env.BASELINE_DIR || '.baseline');
  const server = http.createServer(async (req, res) => {
    try {
      const key = new URL(req.url, 'http://localhost').pathname;
      const file = resolve(root, '.' + (key === '/' ? '/index.html' : key));
      if (!file.startsWith(root + sep)) throw Error('Missing file');
      const bin = await readFile(file);
      res.setHeader(
        'content-type',
        { js: 'text/javascript', css: 'text/css', html: 'text/html', webp: 'image/webp' }[
          key === '/' ? 'html' : key.split('.').pop()
        ] || 'application/octet-stream',
      );
      res.setHeader('cache-control', 'no-store');
      res.end(bin);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  server.unref();
  const addr = 'http://127.0.0.1:' + server.address().port + '/';
  p.setDefaultTimeout(12000);
  await p.clock.setFixedTime(new Date('2026-12-16T09:12:00+10:00'));
  await p.goto(addr);
  await p.waitForSelector('#count');
  await p.waitForFunction(() => !!navigator.serviceWorker.controller);
  await tab('tasks');
  await hit('create', 'task');
  await fill('title', 'Тест данных');
  await fill('date', '2026-12-18');
  await fill('subject', 'Русский язык');
  await save();
  await tab('exam');
  await hit('exam-plus', '0|0');
  await p.waitForTimeout(500);
  await tab('more');
  await hit('atelier');
  await dlg.locator('[name=clock]').selectOption('Полоса');
  await dlg.locator('[name=theme][value=light]').check();
  await fill('preset', 'Старый');
  await save();
  await hit('atelier');
  await hit('wallpaper');
  await dlg.locator('[data-wall-id="2"]').click();
  await fill('dim', 30);
  await save();
  const before = await snap();
  console.log('starting upgrade', await p.evaluate(() => caches.keys()));
  root = resolve('dist');
  await p.evaluate(async () => {
    const r = await navigator.serviceWorker.getRegistration();
    await r.update();
  });
  await p.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration()).waiting);
  const q = await ctx.newPage();
  await p.close();
  await q.waitForTimeout(1000);
  await ctx.setOffline(true);
  q.on('pageerror', (e) => errors.push(e.message));
  await q.clock.setFixedTime(new Date('2026-12-16T09:12:00+10:00'));
  await q.goto(addr);
  await q.waitForTimeout(600);
  console.log((await q.locator('body').innerText()).slice(0, 250));
  await q.waitForSelector('#count', { timeout: 8000 });
  console.log('After:', await q.evaluate(() => caches.keys()));
  const after = await q.evaluate(async () => {
    const db = await new Promise((r) => {
      const q = indexedDB.open('school-dashboard.v2');
      q.onsuccess = () => r(q.result);
    });
    const row = await new Promise((r) => {
      const q = db.transaction('meta').objectStore('meta').get('live');
      q.onsuccess = () => r(q.result);
    });
    db.close();
    return row.data;
  });
  assert.deepEqual(before, after);
  assert.ok((await q.evaluate(() => caches.keys())).some((k) => k.includes('-' + pkg.version + '-')));
  await q.click('[data-act=tab][data-x=exam]');
  await q.click('.exam-mini .unfinish');
  await q.waitForSelector('.exam-mini .unfinish', { state: 'hidden' });
  assert.equal(await q.locator('.exam-mini .unfinish').count(), 0);
  await q.click('[data-act=tab][data-x=more]');
  await q.click('[data-act=atelier]');
  assert.equal(await q.locator('[name=theme]').count(), 2);
  assert.equal(await q.locator('[name=clock]').inputValue(), 'Полоса');
  await q.click('[data-act=wallpaper]', { timeout: 5000 });
  assert.deepEqual(errors, []);
  console.log('3.9.2 -> ' + pkg.version + ', original data and offline upgrade OK');
  server.close();
} finally {
  await b.close();
}
