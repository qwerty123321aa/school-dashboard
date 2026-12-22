import { chromium } from 'playwright';
import { preview } from 'vite';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { initial } from '../../js/calendar.js';
import { migrate } from '../../js/model.js';
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const addr = server.resolvedUrls.local[0];
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
let errors = [];
async function launch(src) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, locale: 'ru-RU' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  p.setDefaultTimeout(20000);
  if (src)
    await p.addInitScript((f) => {
      if (localStorage.getItem('school.profile.main')) return;
      localStorage.setItem('school.profile.main', 'Сергей');
      localStorage.setItem('school-dashboard.v1', JSON.stringify(f));
      localStorage.setItem('school-dashboard.v1.backup', '{');
      localStorage.setItem('school.profile.second', 'Другой');
      localStorage.setItem('school.seed.second', JSON.stringify({ week: f.week, bells: f.bells }));
      localStorage.setItem('secret.elsewhere', 'do-not-export');
    }, initial());
  await p.goto(addr);
  await p.waitForFunction(() => navigator.serviceWorker.controller);
  return p;
}
const hit = (p, a, x) =>
  p
    .locator('[data-act="' + a + '"]' + (x ? '[data-x="' + x + '"]' : ''))
    .first()
    .click();
const fill = (p, k, v) => p.locator('dialog[open] [name=' + k + ']').fill(v);
const submit = (p) => p.locator('dialog[open] button[type=submit]').click();
const check = async (p, text) =>
  p.locator('dialog[open]').getByText(text, { exact: false }).first().waitFor();
const pw = crypto.randomUUID();
try {
  const a = await launch(true);
  await hit(a, 'tab', 'settings');
  const data = migrate();
  data.overrides['2026-12-23'] = [{ name: 'Перенос', room: '310' }];
  data.portrait = 'data:image/jpeg;base64,/9j/' + 'a'.repeat(1200);
  data.records.push({
    type: 'note',
    title: 'Приватная запись',
    id: 'a',
    category: 'Контроль',
    date: '2026-12-21',
    body: 'Текст',
    star: true,
    subject: '',
    file: { name: 'example.txt', payload: 'data:application/octet-stream;base64,' + 'YWJj'.repeat(1000) },
  });
  await a.locator('#file').setInputFiles({
    name: 'one.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(data)),
  });
  await a.locator('dialog[open] footer .primary').click();
  await a.locator('dialog').waitFor({ state: 'hidden' });
  await hit(a, 'land-theme', 'light');
  await a.waitForFunction(() => document.documentElement.dataset.theme === 'light');
  // Simulate an existing 3.9 database and reopen twice. No duplicate pinned snapshots.
  const original = await a.evaluate(async () => {
    const db = await new Promise((r) => {
      const q = indexedDB.open('school-dashboard.v2');
      q.onsuccess = () => r(q.result);
    });
    const tx = db.transaction('meta', 'readwrite');
    tx.objectStore('meta').delete('checkpoint-v4');
    const live = tx.objectStore('meta').get('live');
    await new Promise((ok, fail) => {
      tx.oncomplete = ok;
      tx.onabort = fail;
    });
    db.close();
    return live.result.data;
  });
  await a.context().setOffline(true);
  for (let i = 0; i < 2; i++) {
    await a.reload();
    await hit(a, 'tab', 'settings');
  }
  await hit(a, 'transfer');
  await hit(a, 'archive-new');
  await fill(a, 'password', pw);
  await fill(a, 'repeat', pw);
  await a.locator('dialog[open] footer .primary').click();
  await check(a, 'Архив проверен');
  const dl = a.waitForEvent('download');
  await a.locator('[data-save-archive]').click();
  const file = await dl;
  const bytes = await readFile(await file.path());
  console.log('PASS offline encrypted download', bytes.length);
  const fresh = await launch(false);
  await fresh.context().setOffline(true);
  await hit(fresh, 'transfer');
  await hit(fresh, 'archive-open');
  await fresh
    .locator('input[name=archive]')
    .setInputFiles({ name: file.suggestedFilename(), mimeType: 'application/octet-stream', buffer: bytes });
  await fill(fresh, 'password', 'wrong-' + pw);
  await submit(fresh);
  await check(fresh, 'Неверный пароль');
  await fill(fresh, 'password', pw);
  await submit(fresh);
  await check(fresh, 'Копия проверена');
  assert.equal(await fresh.evaluate(() => localStorage.getItem('school.transfers.v1')), null);
  const databases = () => fresh.evaluate(async () => (await indexedDB.databases()).map((x) => x.name).sort());
  const before = await databases();
  await fresh.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, ...args) {
      if (key === 'school.transfers.v1') {
        Storage.prototype.setItem = set;
        throw new DOMException('Full', 'QuotaExceededError');
      }
      return set.call(this, key, ...args);
    };
  });
  await submit(fresh);
  await check(fresh, 'Недостаточно места');
  assert.deepEqual(await databases(), before);
  assert.equal(await fresh.evaluate(() => localStorage.getItem('school.transfers.v1')), null);
  console.log('PASS rollback on storage quota error');
  await submit(fresh);
  await check(fresh, 'Перенос завершён');
  await submit(fresh);
  await fresh.waitForFunction(
    () =>
      sessionStorage.getItem('school.active-profile') !== 'main' && !!document.querySelector('#nav button'),
  );
  const result = await fresh.evaluate(async () => {
    const profiles = JSON.parse(localStorage.getItem('school.transfers.v1'));
    const db = await new Promise((r) => {
      const q = indexedDB.open('school-dashboard.v2.' + profiles[0].id);
      q.onsuccess = () => r(q.result);
    });
    const live = await new Promise((r) => {
      const q = db.transaction('meta').objectStore('meta').get('live');
      q.onsuccess = () => r(q.result.data);
    });
    db.close();
    return [
      profiles.map((p) => p.name),
      live.week[1][0].name,
      live.records[0]?.file?.payload.length,
      live.overrides['2026-12-23']?.[0]?.room,
      live.theme,
    ];
  });
  assert.deepEqual(result[0], ['Сергей', 'Другой']);
  assert.equal(result[1], 'Алгебра');
  assert.equal(result[2], 4037);
  assert.equal(result[3], '310');
  assert.equal(result[4], 'light');
  const media = await fresh.evaluate(async () => {
    const db = await new Promise((r) => {
      const q = indexedDB.open('school-dashboard.v2.' + sessionStorage.getItem('school.active-profile'));
      q.onsuccess = () => r(q.result);
    });
    const tx = db.transaction(['copies', 'media', 'meta']);
    const values = await Promise.all(
      ['copies', 'media', 'meta'].map(
        (k) =>
          new Promise((r) => {
            const q = tx.objectStore(k).getAll();
            q.onsuccess = () => r(q.result);
          }),
      ),
    );
    db.close();
    return values;
  });
  const pinned = media[0].filter((x) => x.title === 'Перед переходом на 4.0' && x.pinned);
  assert.equal(pinned.length, 1);
  assert.deepEqual(pinned[0].data, original);
  console.log('PASS single 3.9 checkpoint with intact media after reopening twice and transfer');
  assert.ok(media[1].some((v) => v === data.records[0].file.payload));
  assert.ok(media[0].some((v) => v.links?.length));
  assert.ok(!JSON.stringify(media).includes('do-not-export'));
  console.log('PASS import preview, wrong password, multiple profiles, offline reopen', result);
  await hit(fresh, 'tab', 'settings');
  await hit(fresh, 'transfer');
  await hit(fresh, 'archive-json');
  await fresh.locator('input[name=archive]').setInputFiles({
    name: 'one.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(migrate())),
  });
  await fill(fresh, 'title', 'Сергей');
  await submit(fresh);
  await check(fresh, 'Копия проверена');
  await submit(fresh);
  await check(fresh, 'Перенос завершён');
  assert.equal(
    await fresh.evaluate(() => JSON.parse(localStorage.getItem('school.transfers.v1')).at(-1).name),
    'Сергей (2)',
  );
  assert.deepEqual(errors, []);
  console.log('PASS old JSON, duplicate names, no page errors');
} finally {
  await b.close();
  await server.close();
}
