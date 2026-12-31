// The app carries everything it runs: no code from outside sites, on the web or in the iPhone app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const read = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

test('the 3D code is the published three.js, kept in the project', () => {
  const map = JSON.parse(read('public/index.html').match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
  for (const [name, at] of Object.entries(map)) {
    assert.match(at, /^\.\//, name + ' is loaded from our own site');
    assert.ok(existsSync('public/' + at.slice(2)), at);
    assert.ok(read('public/sw.js').includes(at.slice(1)), at + ' is saved for offline use');
  }
  assert.equal(read('public/js/vendor/three/three.module.min.js'), read('node_modules/three/build/three.module.min.js'));
  assert.equal(read('public/js/vendor/three/OrbitControls.js'), read('node_modules/three/examples/jsm/controls/OrbitControls.js'));
});

test('every script the service worker keeps really exists, and none are missing', () => {
  const sw = read('public/sw.js');
  for (const f of readdirSync('public/js').filter(f => f.endsWith('.js'))) assert.ok(sw.includes(`'/js/${f}'`), f);
  for (const [, f] of sw.matchAll(/'(\/(?:js|css|fonts|icons)\/[^']+)'/g)) assert.ok(existsSync('public' + f), f);
});

test('the iPhone build is complete and points at the right server', () => {
  const build = server => { execFileSync(process.execPath, ['mobile/build-www.mjs'], { env: { ...process.env, BLOOM_SERVER: server } }); return read('mobile/www/index.html'); };
  const live = build('https://worlds.example/');
  assert.match(live, /<meta name="bloom-server" content="https:\/\/worlds\.example">/);
  assert.match(live, /href="https:\/\/worlds\.example\/privacy\.html"/);
  assert.doesNotMatch(live, /__V__|<!--OG-->|jsdelivr/);
  assert.ok(existsSync('mobile/www/socket.io/socket.io.esm.min.js'));
  assert.ok(!existsSync('mobile/www/sw.js'));
  assert.throws(() => execFileSync(process.execPath, ['mobile/build-www.mjs'], { env: { ...process.env, BLOOM_SERVER: 'http://plain.example' }, stdio: 'pipe' }));
  assert.match(build(''), /<meta name="bloom-server" content="">/);
});
