const prefix='school-dash-'+self.registration.scope+'-', cache=prefix+'v1';
const files=['./','./index.html','./style.css','./js/app.js','./js/calendar.js','./js/storage.js','./manifest.webmanifest','./icons/192.png','./icons/512.png','./icons/maskable.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(cache).then(c=>c.addAll(files)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==cache).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return;e.respondWith(caches.open(cache).then(async c=>(await c.match(e.request))||(e.request.mode==='navigate'?await c.match('./index.html'):null)||fetch(e.request)))});
