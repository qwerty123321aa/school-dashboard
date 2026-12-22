const prefix = 'school-dash-' + self.registration.scope + '-',
  cache = prefix + '4.0.0-transfer.1';
const files = [
  './',
  './index.html',
  ...['archive', 'registry', 'storage', 'panel'].map((name) => './js/transfer/' + name + '.js'),
  './style.css',
  './schools.css',
  './focus.css',
  './js/schools.js',
  './js/grid-ocr.js',
  './js/blocks.js',
  './js/flame.js',
  './js/navigation.js',
  './update.css',
  './vendor/comfortaa-latin.woff2',
  './vendor/comfortaa-cyrillic.woff2',
  './studio.css',
  './js/app.js',
  './js/ui.js',
  './js/records.js',
  './js/model.js',
  './js/studio.js',
  './js/database.js',
  './js/calendar.js',
  './js/storage.js',
  './manifest.webmanifest',
  './icons/clock-light-32.png',
  './icons/clock-light-180.png',
  './icons/clock-light-192.png',
  './icons/clock-light-512.png',
  './icons/clock-light-maskable.png',
];
files.push(
  './js/subject-icons.js',
  ...[
    'algebra.png',
    'biology.png',
    'book.png',
    'chemistry.png',
    'civics.png',
    'computing.png',
    'english.png',
    'geography.png',
    'geometry.png',
    'history.png',
    'horizon.png',
    'literature.png',
    'morning.png',
    'pe.png',
    'physics.png',
    'probability.png',
    'project.png',
    'psychology.png',
    'russian.png',
    'safety.png',
  ].map((name) => './icons/subjects/' + name),
);
files.push(
  './plus.css',
  ...['profiles', 'practice', 'atelier', 'organizer', 'planning'].map((k) => './js/' + k + '.js'),
  ...files
    .filter((k) => k.startsWith('./icons/subjects/') && k.endsWith('.png'))
    .map((k) => k.replace('/subjects/', '/subjects/line/').replace('.png', '.svg')),
);
files.push(
  './v3.css',
  './wallpaper.css',
  './faces.css',
  './egeland.css',
  './personal.css',
  './js/completion.js',
  ...['greetings', 'task-gestures', 'snapshot-media', 'schedule-conflicts'].map((n) => './js/' + n + '.js'),
  ...['day-edit', 'energy', 'exam-board', 'journal', 'portrait'].map((k) => './js/' + k + '.js'),
  './js/land.js',
  './js/faces.js',
  './vendor/oswald-latin.woff2',
  './vendor/oswald-cyrillic.woff2',
  './js/wallpaper.js',
  ...[1, 2, 3, 4, 5, 6].map((id) => './wallpapers/' + id + '.webp'),
  './vendor/cyrillic.woff2',
  './vendor/latin.woff2',
  './vendor/qrcode.js',
  ...['schema', 'manual', 'setup', 'parse', 'importer', 'share', 'hub', 'exams', 'library', 'insights'].map(
    (k) => './js/' + k + '.js',
  ),
);
self.addEventListener('install', (event) =>
  event.waitUntil(
    caches.open(cache).then((c) => c.addAll(files.map((path) => new Request(path, { cache: 'reload' })))),
  ),
);
async function activate() {
  const active = await caches.open(cache);
  for (const key of await caches.keys()) {
    if (!key.startsWith(prefix) || key === cache) continue;
    // The optional OCR distribution has the same assets in 3.0–3.9. Retain its offline downloads.
    if (
      key.startsWith(prefix + '4.0-') ||
      key === prefix + '4.0.0-transfer.1' ||
      key === prefix + '3.0.0' ||
      key === prefix + '3.1.0' ||
      key === prefix + '3.2.0' ||
      key === prefix + '3.3.0' ||
      key === prefix + '3.4.0' ||
      key === prefix + '3.5.0' ||
      key === prefix + '3.6.0' ||
      key === prefix + '3.7.0' ||
      key === prefix + '3.8.0' ||
      key === prefix + '3.9.0' ||
      key === prefix + '3.9.1' ||
      key === prefix + '3.9.2'
    ) {
      const previous = await caches.open(key);
      for (const req of await previous.keys()) {
        if (req.url.startsWith(self.registration.scope + 'vendor/ocr/')) {
          const response = await previous.match(req);
          if (response) await active.put(req, response).catch(() => {});
        }
      }
    }
    await caches.delete(key);
  }
  await self.clients.claim();
}
self.addEventListener('activate', (event) => event.waitUntil(activate()));
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || !r.url.startsWith(self.registration.scope)) return;
  e.respondWith(
    (async () => {
      const c = await caches.open(cache),
        // Only app-owned static resources. Vite serves them with Vary: Origin.
        hit = await c.match(r, {
          ignoreVary: files.includes('./' + r.url.slice(self.registration.scope.length)),
        });
      if (hit) return hit;
      if (r.mode === 'navigate') return (await c.match('./index.html')) || fetch(r);
      const response = await fetch(r);
      if (response.ok && r.url.startsWith(self.registration.scope + 'vendor/ocr/'))
        await c.put(r, response.clone()).catch(() => {});
      return response;
    })(),
  );
});
