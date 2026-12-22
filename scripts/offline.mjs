import { cp, readFile, writeFile, readdir, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const dist = 'dist/';
for (const item of ['.nojekyll', 'icons', 'wallpapers', 'manifest.webmanifest', 'vendor'])
  await cp(item, dist + item, { recursive: true });
const entries = [],
  digest = createHash('sha256');
for (const path of (await readdir(dist, { recursive: true })).sort()) {
  const file = dist + path;
  if (!(await stat(file)).isFile() || path === 'sw.js') continue;
  digest.update(path).update(await readFile(file));
  if (!path.startsWith('vendor/ocr/') && !path.startsWith('vendor/emoji/') && !/^icons\/[0-9]/.test(path))
    entries.push('./' + path);
}
const worker = await readFile('sw.js', 'utf8');
const body = worker.slice(worker.indexOf("self.addEventListener('install'"));
if (!body.startsWith('self.addEventListener')) throw Error('Missing service worker install handler');
const version = JSON.parse(await readFile('package.json', 'utf8')).version + '-' + digest.update(body).digest('hex').slice(0, 16);
await writeFile(
  dist + 'sw.js',
  `const prefix='school-dash-'+self.registration.scope+'-',cache=prefix+'${version}';
const files=${JSON.stringify(['./', ...entries])};
${body}`,
);
console.log(version, entries.length, 'offline assets');
