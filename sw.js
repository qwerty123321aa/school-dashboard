const prefix = 'school-dash-' + self.registration.scope + '-',
  cache = prefix + '3.0.0';
const files = [
  './',
  './index.html',
  './style.css',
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
  './icons/192.png',
  './icons/512.png',
  './icons/maskable.png',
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
  './vendor/cyrillic.woff2',
  './vendor/latin.woff2',
  './vendor/qrcode.js',
  ...['schema', 'manual', 'setup', 'parse', 'importer', 'share', 'hub', 'exams', 'library', 'insights'].map(
    (k) => './js/' + k + '.js',
  ),
);
self.addEventListener('install', (event) => event.waitUntil(caches.open(cache).then((c) => c.addAll(files))));
self.addEventListener('activate', (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith(prefix) && k !== cache).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || !r.url.startsWith(self.registration.scope)) return;
  e.respondWith(
    (async () => {
      const c = await caches.open(cache),
        hit = await c.match(r);
      if (hit) return hit;
      if (r.mode === 'navigate') return (await c.match('./index.html')) || fetch(r);
      const response = await fetch(r);
      if (response.ok && r.url.startsWith(self.registration.scope + 'vendor/ocr/'))
        await c.put(r, response.clone()).catch(() => {});
      return response;
    })(),
  );
});
