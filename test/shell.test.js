// The small decisions behind Home, the timer bar and the look of the app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { breaksFor, flowerBed, hoursMin, mainAction, spaceBeside } from '../public/js/shell.js';

test('the flower bed fills one flower at a time and never overfills', () => {
  assert.deepEqual(flowerBed(0, 100, 25), [0, 0, 0, 0]);
  const half = flowerBed(60, 100, 25);
  assert.equal(half.length, 4); assert.deepEqual(half.slice(0, 2), [1, 1]); assert.ok(half[2] > 0 && half[2] < 1); assert.equal(half[3], 0);
  assert.ok(flowerBed(9999, 100, 25).every(x => x === 1));
  assert.ok(flowerBed(0, 600, 5).length <= 6 && flowerBed(0, 10, 50).length >= 1);
});

test('the world gets the room the controls leave free', () => {
  const rect = (left, top, right, bottom) => ({ left, top, right, bottom });
  assert.deepEqual(spaceBeside({ w: 440, h: 956 }, [rect(10, 850, 430, 946), null], 66), { l: 0, t: 66, r: 440, b: 850 });
  assert.equal(spaceBeside({ w: 956, h: 440 }, [rect(0, 0, 344, 440)]).l, 344);
  assert.equal(spaceBeside({ w: 956, h: 440 }, [rect(596, 100, 946, 430)]).r, 596);
  const tight = spaceBeside({ w: 375, h: 667 }, [rect(0, 60, 375, 667)], 66);
  assert.ok(tight.b - tight.t >= 120, 'there is always something left to look at');
});

test('the round button only offers what this person may do', () => {
  const at = o => mainAction({ phase: 'focus', paused: false, isHost: true, official: false, ...o });
  assert.equal(at({ phase: 'idle' }).label, 'Start');
  assert.equal(at({}).label, 'Pause');
  assert.equal(at({ paused: true }).label, 'Resume');
  assert.equal(at({ isHost: false }).label, 'Ask to pause');
  assert.equal(at({ isHost: false, phase: 'idle', hostName: 'Mo' }).on, false);
  assert.equal(at({ official: true }).on, false);
});

test('every length on Home comes with breaks, and times read naturally', () => {
  for (const n of [2, 15, 25, 50]) { const b = breaksFor(n); assert.ok(b.shortMin >= 1 && b.longMin >= b.shortMin); }
  assert.match(hoursMin(400), /6 h/); assert.match(hoursMin(20), /20 min/);
});

test('the app starts light, and dark is only used when someone picks it or matches a dark phone', () => {
  const run = (saved, phoneDark) => {
    const store = { 'fg.look': saved }, html = { dataset: {} }, meta = {};
    const ctx = { matchMedia: () => ({ matches: phoneDark, addEventListener() {} }), addEventListener() {}, dispatchEvent() {}, localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } },
      document: { documentElement: html, querySelector: () => ({ setAttribute: (k, v) => { meta[k] = v; }, set content(v) { meta.content = v; } }) },
      CustomEvent: class {}, Event: class {} };
    vm.runInNewContext(readFileSync(new URL('../public/js/look.js', import.meta.url), 'utf8'), ctx);
    return ctx.BloomLook.isDark();
  };
  assert.equal(run(undefined, true), false);
  assert.equal(run('light', true), false);
  assert.equal(run('dark', false), true);
  assert.equal(run('auto', true), true);
  assert.equal(run('auto', false), false);
});

test('links for worlds and friends are understood, and nothing else is', async () => {
  const { readLink } = await import('../public/js/shell.js');
  const at = 'https://bloomodoro-worlds.onrender.com';
  assert.deepEqual(readLink(at + '/?room=AbC123'), { room: 'abc123', friend: '' });
  assert.deepEqual(readLink(at + '/r/studyhall'), { room: 'studyhall', friend: '' });
  assert.deepEqual(readLink(at + '/?friend=x%2B1'), { room: '', friend: 'x+1' });
  for (const bad of ['', 'nonsense', at + '/?room=<script>', at + '/privacy.html', null]) assert.deepEqual(readLink(bad), { room: '', friend: '' });
});

test('friends who are focusing come first, with the time they have left', async () => {
  const { focusingNow } = await import('../public/js/shell.js');
  const f = (id, o) => ({ id, name: id, online: true, roomId: 'w' + id, roomName: 'W', focusing: false, endsAt: 0, ...o });
  const list = focusingNow([f('idle'), f('a', { focusing: true, endsAt: 600000 }), f('off', { online: false, focusing: true }), f('b', { focusing: true, endsAt: 1200000 }), f('home', { roomId: '' })], 0);
  assert.deepEqual(list.map(x => [x.id, x.text]), [['b', '20 min left in W'], ['a', '10 min left in W'], ['idle', 'In W']]);
});
