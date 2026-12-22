import { listProfiles, importedProfiles, databaseName, initializeStores, registryKey } from './registry.js';
import { checksum, requireValid, verifyArchive, verifyProfile } from './archive.js';
import { migrate, validate } from '../model.js';
import { blank } from '../schema.js';

function connect(id, create = false) {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(databaseName(id), ...(create ? [2] : []));
    let fresh = false,
      absent = false,
      blocked = false;
    r.onblocked = () => {
      blocked = true;
      reject(Error('Закройте остальные окна приложения и повторите.'));
    };
    r.onupgradeneeded = (e) => {
      if (!create || e.oldVersion || blocked) {
        absent = !create && !e.oldVersion;
        r.transaction.abort();
        return;
      }
      fresh = true;
      initializeStores(r);
    };
    r.onerror = () => (absent ? resolve(null) : reject(r.error));
    r.onsuccess = () => {
      if (blocked || (create && !fresh) || r.result.version > 2) {
        r.result.close();
        reject(Error('Неизвестная версия хранилища или конфликт профилей.'));
        return;
      }
      resolve(r.result);
    };
  });
}
function done(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error || Error('Не удалось завершить запись.'));
  });
}
async function read(id, revisionOnly = false) {
  const db = await connect(id);
  if (!db) return null;
  try {
    const names = Array.from(db.objectStoreNames);
    requireValid(
      names.includes('meta') && names.every((k) => ['meta', 'media', 'copies'].includes(k)),
      'Неизвестная структура базы. Экспорт остановлен.',
    );
    const tx = db.transaction(names, 'readonly'),
      end = done(tx);
    if (revisionOnly) {
      const live = tx.objectStore('meta').get('live');
      await end;
      return live.result?.rev ?? null;
    }
    const result = { meta: [], copies: [], media: [] };
    for (const k of names) {
      const store = tx.objectStore(k),
        keys = store.getAllKeys(),
        rows = store.getAll();
      rows.onsuccess = () => {
        result[k] = rows.result.map((value, i) => [keys.result[i], value]);
      };
    }
    await end;
    return result;
  } finally {
    db.close();
  }
}
const localFields = (id) => ({
  seed: localStorage.getItem('school.seed.' + id),
  greeting: localStorage.getItem('school.greetings.' + id),
  ...(id === 'main'
    ? {
        original: localStorage.getItem('school-dashboard.v1'),
        backup: localStorage.getItem('school-dashboard.v1.backup'),
      }
    : {}),
});
const inventory = () => listProfiles().map((p) => ({ ...p, local: localFields(p.id) }));
export async function collect(active, progress = () => {}) {
  const start = inventory(),
    profiles = [],
    revisions = new Map();
  for (const { id, name, local } of start) {
    progress('Чтение профиля ' + (profiles.length + 1) + ' из ' + start.length);
    const src = (await read(id)) ?? { meta: [], copies: [], media: [] };
    const live = new Map(src.meta).get('live');
    revisions.set(id, live?.rev ?? null);
    if (!live) {
      requireValid(
        local.original != null || local.seed != null || (id === 'main' && !src.meta.length),
        'Для профиля «' + name + '» нет базы. Полная копия не создана.',
      );
      const data =
        local.original != null
          ? migrate(JSON.parse(local.original))
          : validate(blank(migrate(), local.seed ? JSON.parse(local.seed) : null));
      src.meta.push(['live', { rev: 1, data }]);
      if (local.backup != null) {
        let legacy;
        try {
          legacy = migrate(JSON.parse(local.backup));
        } catch {
          /* Retain unreadable legacy text in source-local. */
        }
        if (legacy)
          src.copies.push([
            (src.copies.at(-1)?.[0] ?? 0) + 1,
            { at: Date.now(), title: 'Резервная копия 1.0', pinned: true, data: legacy },
          ]);
      }
    }
    if (!src.meta.some(([key]) => key === 'source-local') && (local.seed || local.original || local.backup)) {
      src.meta.push([
        'source-local',
        { seed: local.seed, original: local.original ?? null, backup: local.backup ?? null },
      ]);
    }
    // A verified portable copy is already a checkpoint on the destination.
    if (!src.meta.some(([key]) => key === 'checkpoint-v4'))
      src.meta.push(['checkpoint-v4', { at: Date.now() }]);
    profiles.push({ id, name, greeting: local.greeting, ...src });
  }
  const stale = 'Данные изменились во время копирования. Закройте другие окна и повторите.';
  for (const [id, rev] of revisions) requireValid((await read(id, true)) === rev, stale);
  requireValid(JSON.stringify(start) === JSON.stringify(inventory()), stale);
  return { format: 'SchoolBackup', version: 1, created: Date.now(), active, profiles };
}
async function write(db, p) {
  const tx = db.transaction(['meta', 'copies', 'media'], 'readwrite'),
    end = done(tx);
  try {
    for (const name of ['meta', 'copies', 'media']) {
      const store = tx.objectStore(name);
      for (const [key, row] of p[name]) store.add(row, key);
    }
    await end;
  } catch (e) {
    try {
      tx.abort();
    } catch {}
    await end.catch(() => {});
    throw e;
  }
}
const fingerprint = (p) =>
  checksum(
    JSON.stringify(
      ['meta', 'copies', 'media'].map((k) => p[k].slice().sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))),
    ),
  );
function uniqueName(name, used) {
  let target = name;
  for (let n = 1; used.has(target); n++) {
    const suffix = ' (' + (n + 1) + ')';
    target = name.slice(0, 48 - suffix.length) + suffix;
  }
  used.add(target);
  return target;
}
async function stage(archive, progress) {
  await verifyArchive(archive);
  const existing = localStorage.getItem(registryKey),
    batch = importedProfiles(),
    added = [],
    created = [];
  const names = new Set(listProfiles().map((x) => x.name));
  let selected;
  try {
    for (const p of archive.profiles) {
      progress('Перенос и сверка ' + (added.length + 1) + ' из ' + archive.profiles.length);
      const id = crypto.randomUUID(),
        db = await connect(id, true);
      created.push(id);
      try {
        await write(db, p);
      } finally {
        db.close();
      }
      const restored = await read(id);
      requireValid(
        restored && (await fingerprint(restored)) === (await fingerprint(p)),
        'Сверка записей не прошла. Перенос отменён.',
      );
      await verifyProfile({ ...p, ...restored });
      if (p.greeting) localStorage.setItem('school.greetings.' + id, p.greeting);
      const entry = { id, name: uniqueName(p.name, names) };
      added.push(entry);
      if (p.id === archive.active) selected = entry;
    }
    requireValid(
      localStorage.getItem(registryKey) === existing,
      'Список профилей успел измениться. Повторите перенос.',
    );
    localStorage.setItem(registryKey, JSON.stringify([...batch, ...added]));
    return { selected, added };
  } catch (err) {
    await Promise.all(
      created.map((id) => {
        try {
          localStorage.removeItem('school.greetings.' + id);
        } catch {}
        return new Promise((resolve) => {
          const req = indexedDB.deleteDatabase(databaseName(id));
          req.onsuccess = req.onblocked = req.onerror = resolve;
        });
      }),
    );
    throw err;
  }
}
export function restoreAll(archive, progress = () => {}) {
  const run = () => stage(archive, progress);
  return globalThis.navigator?.locks ? navigator.locks.request('school-transfer-v1', run) : run();
}
export function singleProfile(data, name) {
  return {
    format: 'SchoolBackup',
    version: 1,
    created: Date.now(),
    active: 'main',
    profiles: [
      {
        id: 'main',
        name,
        greeting: null,
        meta: [
          ['live', { rev: 1, data: validate(migrate(data)) }],
          ['checkpoint-v4', { at: Date.now() }],
        ],
        media: [],
        copies: [],
      },
    ],
  };
}
