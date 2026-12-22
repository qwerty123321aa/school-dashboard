// Run on a compiled .app, APK, AAB or a freshly synced Capacitor asset folder.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { join } from 'node:path';

const expected = JSON.parse(readFileSync('capacitor.config.json', 'utf8'));
const targets = process.argv.slice(2);
assert(targets.length, 'Provide at least one package or asset directory');
for (const target of targets) {
  const zip = /\.(apk|aab)$/.test(target);
  const base = target.endsWith('.aab') ? 'base/assets/' : 'assets/';
  const read = (path) =>
    zip
      ? execFileSync('unzip', ['-p', target, base + path], { maxBuffer: 32 * 1024 * 1024 })
      : readFileSync(join(target, path));
  const config = JSON.parse(read('capacitor.config.json').toString('utf8'));
  assert.equal(config.appId, expected.appId);
  assert(!config.server?.url, 'Mobile builds must load bundled assets');
  let count = 0;
  for (const path of readdirSync('dist', { recursive: true })) {
    const src = join('dist', path);
    if (path === '.nojekyll' || !statSync(src).isFile()) continue;
    assert(read('public/' + path).equals(readFileSync(src)), 'Asset mismatch: ' + path);
    count++;
  }
  assert(count > 0);
  console.log('PASS', target, count, 'bundled assets match dist');
}
