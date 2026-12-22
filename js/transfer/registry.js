// One localStorage write makes a verified batch visible to the app.
export const registryKey = 'school.transfers.v1';
export function importedProfiles() {
  const raw = localStorage.getItem(registryKey);
  if (raw === null) return [];
  const entries = JSON.parse(raw);
  if (
    !Array.isArray(entries) ||
    !entries.every((x) => typeof x.name === 'string' && /^[a-f0-9-]{36}$/.test(x.id))
  )
    throw Error('Не удалось прочитать список перенесённых профилей.');
  return entries;
}
export function listProfiles() {
  const prefix = 'school.profile.';
  const names = new Map([['main', 'Мой профиль'], ...importedProfiles().map((x) => [x.id, x.name])]);
  for (const k of Object.keys(localStorage))
    if (k.startsWith(prefix)) names.set(k.slice(prefix.length), localStorage.getItem(k));
  return [...names].map(([id, name]) => ({ id, name }));
}
export const databaseName = (id) => 'school-dashboard.v2' + (id === 'main' ? '' : '.' + id);
export function initializeStores(r) {
  const db = r.result;
  if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
  const copies = db.objectStoreNames.contains('copies')
    ? r.transaction.objectStore('copies')
    : db.createObjectStore('copies', { autoIncrement: true });
  if (!copies.indexNames.contains('byAsset')) copies.createIndex('byAsset', 'assetIds', { multiEntry: true });
  if (!db.objectStoreNames.contains('media')) db.createObjectStore('media');
}
