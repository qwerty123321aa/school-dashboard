import test from 'node:test';
import assert from 'node:assert/strict';
import { seal, unseal, verifyArchive, checksum } from '../js/transfer/archive.js';
import { singleProfile } from '../js/transfer/storage.js';
import { migrate } from '../js/model.js';
import { initial } from '../js/calendar.js';
import { packSnapshot } from '../js/snapshot-media.js';

const password = 'test-' + crypto.randomUUID();
const fixture = () => singleProfile(initial(), 'Мой профиль');
test('archive authenticates encrypted data, rejects wrong password and tampering', async () => {
  const data = fixture();
  const file = await seal(data, password);
  assert.equal((await file.text()).includes('Мой профиль'), false);
  assert.deepEqual((await unseal(file, password)).archive, data);
  await assert.rejects(unseal(file, password + '?'), /пароль/);
  const buf = new Uint8Array(await file.arrayBuffer());
  buf[buf.length - 1] ^= 1;
  await assert.rejects(unseal(new Blob([buf]), password), /пароль/);
  await assert.rejects(unseal(file.slice(0, 12), password));
});
test('archive validates snapshots and their actual media', async () => {
  const a = fixture(),
    p = a.profiles[0];
  const data = migrate();
  data.portrait = 'data:image/jpeg;base64,/9j/' + 'a'.repeat(2400);
  const { assets, ...snap } = await packSnapshot(data);
  p.media = [...assets];
  p.copies = [[8, { ...snap, assetIds: [...assets.keys()], title: 'До правки', at: 10 }]];
  assert.equal((await verifyArchive(a))[0].history, 1);
  p.media[0][1] += 'a';
  await assert.rejects(verifyArchive(a), /Вложение/);
  p.media = [];
  await assert.rejects(verifyArchive(a));
});
test('foreign versions, malformed profiles and dangerous snapshot paths fail closed', async () => {
  const a = fixture(),
    p = a.profiles[0];
  await assert.rejects(verifyArchive({ ...a, version: 99 }));
  await assert.rejects(verifyArchive({ ...a, profiles: [p, p] }));
  await assert.rejects(verifyArchive({ ...a, active: 'invalid' }));
  const id = await checksum('x');
  p.media = [[id, 'x']];
  p.copies = [
    [1, { at: 0, title: '', data: {}, links: [{ path: ['__proto__', 'bad'], id }], assetIds: [id] }],
  ];
  await assert.rejects(verifyArchive(a));
  assert.equal({}.bad, undefined);
  assert.throws(() => singleProfile({ format: 'SchoolWeek-1' }, 'Ошибка'));
});
