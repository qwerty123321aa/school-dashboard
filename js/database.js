import { databaseName, initializeStores } from './transfer/registry.js';
import { packSnapshot, unpackSnapshot } from './snapshot-media.js';
import { blank } from './schema.js';
import { profile } from './profiles.js';
import { migrate, validate, fromLegacy } from './model.js';
let db, revision;
const dbName = databaseName(profile);
const channel = 'BroadcastChannel' in window ? new BroadcastChannel(dbName) : null;
export function listen(fn) {
  if (channel) channel.onmessage = fn;
}
const request = (r) =>
  new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
const finish = (tx) =>
  new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error || Error('Изменение отменено.'));
    tx.onerror = () => {};
  });
function transaction(mode, fn) {
  const tx = db.transaction(['meta', 'copies', 'media'], mode),
    done = finish(tx);
  return (async () => {
    try {
      const result = await fn(tx.objectStore('meta'), tx.objectStore('copies'), tx.objectStore('media'));
      await done;
      return result;
    } catch (e) {
      try {
        tx.abort();
      } catch {}
      await done.catch(() => {});
      throw e;
    }
  })();
}
export async function open() {
  const r = indexedDB.open(dbName, 2);
  r.onupgradeneeded = () => initializeStores(r);
  db = await request(r);
  db.onversionchange = () => db.close();
  const row = await transaction('readwrite', async (meta, copies) => {
    const current = await request(meta.get('live'));
    // The marker and snapshot commit together. Older builds ignore this extra meta key.
    if (!(await request(meta.get('checkpoint-v4')))) {
      if (current?.data?.schema === 3) {
        copies.add({ at: Date.now(), title: 'Перед переходом на 4.0', pinned: true, data: current.data });
      }
      meta.add({ at: Date.now() }, 'checkpoint-v4');
    }
    if (current) {
      if (current.data.schema === 3) {
        validate(current.data);
        return current;
      }
      const upgraded = { rev: current.rev + 1, data: migrate(current.data) };
      copies.add({ at: Date.now(), title: 'Перед обновлением до 3.0', data: current.data, pinned: true });
      meta.put(upgraded, 'live');
      return upgraded;
    }
    const seed = localStorage.getItem('school.seed.' + profile);
    const data =
        profile === 'main' && localStorage.getItem('school-dashboard.v1') !== null
          ? fromLegacy()
          : validate(blank(migrate(), seed ? JSON.parse(seed) : null)),
      backup = profile === 'main' ? localStorage.getItem('school-dashboard.v1.backup') : null;
    if (backup !== null) {
      try {
        copies.add({
          at: Date.now(),
          title: 'Резервная копия 1.0',
          data: migrate(JSON.parse(backup)),
          pinned: true,
        });
      } catch {
        // Preserve the damaged original without blocking first startup.
        meta.put({ backup }, 'recovery-' + Date.now());
      }
    }
    if (profile === 'main' && localStorage.getItem('school-dashboard.v1') !== null)
      copies.add({ at: Date.now(), title: 'При переходе с 1.0', data, pinned: true });
    const row = { rev: 1, data };
    meta.add(row, 'live');
    return row;
  });
  revision = row.rev;
  localStorage.removeItem('school.seed.' + profile);
  return row.data;
}
export async function refresh() {
  const r = await transaction('readonly', (meta) => request(meta.get('live')));
  validate(r.data);
  revision = r.rev;
  return r.data;
}
export async function persist(data, title) {
  validate(data);
  const expected = revision;
  const previous = await transaction('readonly', (meta) => request(meta.get('live')));
  const stale = () => Error('Данные изменились в другом окне. Откройте экран заново и повторите правку.');
  if (previous.rev !== expected) throw stale();
  const packed = await packSnapshot(previous.data);
  const rev = await transaction('readwrite', async (meta, copies, media) => {
    const cur = await request(meta.get('live'));
    if (cur.rev !== expected) throw stale();
    for (const [id, value] of packed.assets) {
      if ((await request(media.getKey(id))) === undefined) media.add(value, id);
    }
    copies.add({
      at: Date.now(),
      title: title.slice(0, 500),
      data: packed.data,
      links: packed.links,
      assetIds: [...packed.assets.keys()],
    });
    const keys = await request(copies.getAllKeys()),
      discarded = new Set();
    for (const key of keys.slice(0, -12)) {
      const row = await request(copies.get(key));
      if (!row.pinned) {
        copies.delete(key);
        for (const id of row.assetIds || []) discarded.add(id);
      }
    }
    for (const id of discarded) if (!(await request(copies.index('byAsset').count(id)))) media.delete(id);
    meta.put({ rev: cur.rev + 1, data }, 'live');
    return cur.rev + 1;
  });
  revision = rev;
  channel?.postMessage(rev);
}
export const backups = () =>
  transaction('readonly', async (_, copies) => {
    const keys = await request(copies.getAllKeys());
    return Promise.all(
      keys.reverse().map(async (key) => {
        const { at, title } = await request(copies.get(key));
        return { key, at, title };
      }),
    );
  });
export const restore = (key) =>
  transaction('readonly', async (_, copies, media) => {
    const row = await request(copies.get(key));
    if (!row) throw Error('Копия недоступна.');
    const values = new Map();
    for (const id of row.assetIds || []) {
      const value = await request(media.get(id));
      if (value !== undefined) values.set(id, value);
    }
    return migrate(unpackSnapshot(row, values));
  });

// Recovery is an explicit action on the error screen. Keep any unreadable
// current record as well as the original two localStorage strings.
export async function recoverFromFile(snapshot) {
  const data = migrate(snapshot);
  if (!db) throw Error('Хранилище браузера недоступно. Разрешите локальное хранение и повторите.');
  await transaction('readwrite', async (meta, copies) => {
    const old = await request(meta.get('live'));
    if (old) {
      meta.put(old, 'recovery-' + Date.now());
      try {
        validate(old.data);
        copies.add({ at: Date.now(), title: 'Перед восстановлением', data: old.data, pinned: true });
      } catch {}
    }
    const rev = Number.isSafeInteger(old?.rev) ? old.rev + 1 : 1;
    meta.put({ data, rev }, 'live');
  });
  channel?.postMessage('recovered');
}

// Keep the most recent pre-install snapshot pinned until the next successful checkpoint.
export async function checkpointUpdate(version, code) {
  await transaction('readwrite', async (meta, copies) => {
    const cur = await request(meta.get('live'));
    if (!cur || cur.rev !== revision) throw Error('Профиль изменился. Откройте приложение заново.');
    const last = await request(meta.get('android-checkpoint'));
    const old = last && await request(copies.get(last.key));
    if (old && last.code === code && last.rev === cur.rev) return;
    if (old) copies.put({ ...old, pinned: false }, last.key);
    const key = await request(copies.add({
      at: Date.now(), pinned: true, title: 'Перед обновлением Android до ' + version, data: cur.data,
    }));
    meta.put({ key, code, rev: cur.rev }, 'android-checkpoint');
  });
}
