import { migrate, validate } from '../model.js';
import { unpackSnapshot } from '../snapshot-media.js';

const encoder = new TextEncoder(),
  header = encoder.encode('SchoolBackup/1\n');
export const maxBytes = 128 * 1024 * 1024;
const invalid = 'Структура архива повреждена или версия не поддерживается.';
export function requireValid(condition, message = invalid) {
  if (!condition) throw Error(message);
}
const isKey = (k) => typeof k === 'string' && !['__proto__', 'constructor', 'prototype'].includes(k);
function inspect(value, depth = 0) {
  requireValid(depth <= 60);
  if (value && typeof value === 'object')
    for (const k of Object.keys(value)) {
      requireValid(isKey(k));
      inspect(value[k], depth + 1);
    }
}
function pairs(rows, good) {
  requireValid(Array.isArray(rows));
  const keys = new Set();
  for (const entry of rows) {
    requireValid(Array.isArray(entry) && entry.length === 2 && good(entry[0]) && !keys.has(entry[0]));
    keys.add(entry[0]);
  }
  return new Map(rows);
}
const hashKey = (k) => typeof k === 'string' && /^[a-f0-9]{64}$/.test(k);
export async function checksum(value) {
  const bytes = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return Array.from(new Uint8Array(bytes), (x) => x.toString(16).padStart(2, '0')).join('');
}
export async function verifyProfile(p) {
  requireValid(typeof p.name === 'string' && p.name.trim() && p.name.length <= 48);
  requireValid(typeof p.id === 'string' && /^[\w-]{1,80}$/.test(p.id));
  const meta = pairs(
    p.meta,
    (k) => typeof k === 'string' && /^(live|recovery-\d+|source-local|checkpoint-v4)$/.test(k),
  );
  const live = meta.get('live');
  requireValid(Number.isSafeInteger(live?.rev) && live.rev >= 1);
  validate(migrate(live.data));
  const assets = pairs(p.media, hashKey);
  for (const [id, value] of assets) {
    requireValid(typeof value === 'string' && id === (await checksum(value)), 'Вложение повреждено.');
  }
  for (const row of pairs(
    p.copies,
    (k) => Number.isSafeInteger(k) && k > 0 && k < Number.MAX_SAFE_INTEGER,
  ).values()) {
    requireValid(Number.isFinite(row.at) && typeof row.title === 'string' && row.title.length <= 500);
    requireValid(Array.isArray(row.links ?? []) && Array.isArray(row.assetIds ?? []));
    const refs = new Set();
    for (const ref of row.links || []) {
      requireValid(
        Array.isArray(ref.path) && ref.path.length > 0 && ref.path.length <= 50 && assets.has(ref.id),
      );
      let node = row.data;
      for (const k of ref.path) {
        requireValid(isKey(k) && node !== null && typeof node === 'object' && Object.hasOwn(node, k));
        node = node[k];
      }
      requireValid(node === null);
      refs.add(ref.id);
    }
    const ids = row.assetIds || [];
    requireValid(
      ids.length === refs.size && new Set(ids).size === refs.size && ids.every((id) => refs.has(id)),
    );
    validate(migrate(unpackSnapshot(structuredClone(row), assets)));
  }
  if (p.greeting != null) {
    requireValid(typeof p.greeting === 'string' && p.greeting.length <= 8192);
    const g = JSON.parse(p.greeting);
    requireValid(
      typeof g?.last === 'string' && Array.isArray(g.bag) && g.bag.every((x) => typeof x === 'string'),
    );
  }
  return live.data;
}
export async function verifyArchive(a) {
  inspect(a);
  requireValid(a?.format === 'SchoolBackup' && a.version === 1 && Number.isFinite(a.created));
  requireValid(Array.isArray(a.profiles) && a.profiles.length > 0);
  const seen = new Set(),
    summary = [];
  for (const p of a.profiles) {
    requireValid(!seen.has(p.id));
    seen.add(p.id);
    const data = migrate(await verifyProfile(p));
    summary.push({
      name: p.name,
      records: data.records.length,
      history: p.copies.length,
      library: data.library.length,
      courses: data.exam.length + data.archived.length,
      lessons: data.week.flat().filter(Boolean).length,
    });
  }
  requireValid(seen.has(a.active));
  return summary;
}
async function keyFor(password, salt) {
  requireValid(crypto.subtle, 'Откройте приложение через HTTPS.');
  requireValid(typeof password === 'string' && password.length >= 10, 'Введите пароль от 10 символов.');
  const raw = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 },
    raw,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
export async function seal(archive, password) {
  await verifyArchive(archive);
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = encoder.encode(JSON.stringify(archive));
  requireValid(bytes.length <= maxBytes, 'Архив больше 128 МБ. Полная копия не создана.');
  const result = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: header },
    await keyFor(password, salt),
    bytes,
  );
  return new Blob([header, salt, iv, result], { type: 'application/octet-stream' });
}
export async function unseal(file, password) {
  const start = header.length;
  requireValid(
    file && file.size > start + 44 && file.size <= maxBytes + start + 44,
    'Нужен файл .schoolbackup до 128 МБ.',
  );
  const bytes = new Uint8Array(await file.arrayBuffer());
  requireValid(
    header.every((n, i) => n === bytes[i]),
    'Это не архив School Dashboard 1. Для старого JSON используйте импорт профиля.',
  );
  const key = await keyFor(password, bytes.subarray(start, start + 16));
  let raw;
  try {
    raw = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bytes.subarray(start + 16, start + 28), additionalData: header },
      key,
      bytes.subarray(start + 28),
    );
  } catch {
    throw Error('Неверный пароль или файл изменён. Данные не затронуты.');
  }
  const archive = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw));
  return { archive, summary: await verifyArchive(archive) };
}
