// Pets come out of eggs that hatch in real hours.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EGG_HOURS, EGG_ODDS, EGG_SURE, EGG_MAX, eggChance, openNest, syncEggs, grantEgg, hatchEgg, eggNext, warming, readyAt, petsIn } from '../public/js/eggs.js';
import { RARITY_ORDER, owned } from '../public/js/loot.js';
import { COSMETICS, newUnlocks, xpForLevel } from '../public/js/progression.js';
import { cleanAvatar, creditRound, emptyStats } from '../public/js/room.js';

const H = 3600000, T0 = Date.UTC(2026, 0, 5, 9);
const seeded = (s = 7) => () => ((s = (s * 48271) % 2147483647) / 2147483647);
const fresh = (o = {}) => { const s = { ...emptyStats(), ...o }; openNest(s); return s; };

test('rarer eggs take longer, the odds add up, and every rarity has a pet inside', () => {
  const hours = RARITY_ORDER.map(k => EGG_HOURS[k]);
  assert.deepEqual(hours, [4, 12, 24, 48, 72]);
  assert.ok(Math.abs(RARITY_ORDER.reduce((a, k) => a + EGG_ODDS[k], 0) - 1) < 1e-9);
  for (const k of RARITY_ORDER) assert.ok(petsIn(k).length >= 1, k);
  assert.ok(COSMETICS.pet.filter(p => p.egg && !p.level && !p.badge).length >= 8);
});

test('pets people had before eggs stay theirs, and newcomers start with the chick', () => {
  assert.deepEqual(owned({ xp: xpForLevel(5), badges: ['nightowl'] }).sort(), ['bunny', 'cat', 'chick', 'owl'], 'even before anything was saved');
  const old = fresh({ xp: xpForLevel(8), badges: ['streak7'] });
  assert.deepEqual([...old.nest.pets].sort(), ['bunny', 'cat', 'chick', 'fox', 'turtle']);
  assert.deepEqual(syncEggs(old, T0), []);
  assert.deepEqual(fresh().nest.pets, ['chick']);
  assert.equal(cleanAvatar({ pet: 'fox' }, 8, ['streak7'], owned(old)).pet, 'fox');
});

test('the first round always gives an egg, and it hatches in real hours, not a minute sooner', () => {
  const s = fresh(), egg = grantEgg(s, { minutes: 1 }, () => 0.999, T0);
  assert.equal(egg.rarity, 'common'); assert.equal(warming(s).id, egg.id); assert.equal(readyAt(egg), T0 + 4 * H);
  s.totalMin += 9999; // focusing more does not hurry it
  assert.equal(hatchEgg(s, egg.id, () => 0, T0 + 4 * H - 1), null);
  const got = hatchEgg(s, egg.id, () => 0, T0 + 4 * H);
  assert.equal(got.dup, false); assert.ok(petsIn('common').some(p => p.id === got.pet));
  assert.equal(cleanAvatar({ pet: got.pet }, 1, [], owned(s)).pet, got.pet);
  assert.equal(hatchEgg(s, egg.id, () => 0, T0 + 9 * H), null, 'an egg hatches once');
  assert.equal(cleanAvatar({ pet: 'moonwhale' }, 50, [], owned(s)).pet, 'none', 'no level gives you a pet you never hatched');
});

test('one egg is warmed at a time, up to three wait, and you can say which is next', () => {
  const s = fresh(); const eggs = Array.from({ length: 6 }, (_, i) => grantEgg(s, { minutes: 50 }, () => 0, T0 + i));
  assert.equal(s.nest.eggs.length, EGG_MAX); assert.deepEqual(eggs.slice(4), [null, null]);
  assert.equal(s.nest.eggs.filter(e => e.start).length, 1);
  assert.equal(hatchEgg(s, eggs[2].id, () => 0, T0 + 500 * H), null, 'a waiting egg is cold');
  assert.ok(eggNext(s, eggs[3].id)); assert.equal(eggNext(s, eggs[0].id), false);
  hatchEgg(s, eggs[0].id, () => 0, T0 + 5 * H);
  assert.equal(warming(s).id, eggs[3].id); assert.equal(warming(s).start, T0 + 5 * H, 'the next one starts when the nest is free');
});

test('levels and milestones bring the egg of their pet, once, even with a full nest', () => {
  const s = fresh(); for (let i = 0; i < 5; i++) grantEgg(s, { minutes: 50 }, () => 0, T0);
  s.xp = xpForLevel(5); s.badges = ['earlybird'];
  const got = syncEggs(s, T0); assert.deepEqual(got.map(e => e.pet).sort(), ['bunny', 'cat', 'sprite']);
  assert.deepEqual(syncEggs(s, T0), []);
  assert.ok(!owned(s).includes('cat'), 'not until it hatches');
  assert.ok(newUnlocks(1, 12, [], ['nightowl']).every(u => u.kind !== 'pet'));
  while (s.nest.eggs.length) { const e = warming(s), h = hatchEgg(s, e.id, () => 0, readyAt(e)); if (e.pet) assert.equal(h.pet, e.pet); }
  assert.ok(['cat', 'bunny', 'sprite'].every(p => owned(s).includes(p)));
  assert.deepEqual(syncEggs(s, T0), []);
});

test('repeats only happen when nothing new is left, and turn into XP', () => {
  const s = fresh(), rng = seeded(3), all = petsIn('common').length, seen = [];
  for (let i = 0; i < all + 1; i++) {
    s.nest.eggs = [{ id: 'e' + i, rarity: 'common', got: T0, start: T0 }];
    const before = s.xp, h = hatchEgg(s, 'e' + i, rng, T0 + 5 * H); seen.push(h.pet);
    assert.equal(h.dup, i >= all); assert.equal(s.xp - before, h.xp); assert.equal(h.xp > 0, h.dup);
  }
  assert.equal(new Set(seen.slice(0, all)).size, all);
});

test('the odds shown are the odds used, and a dry spell ends', () => {
  const rng = seeded(11), N = 60000, got = {}; let any = 0;
  for (let i = 0; i < N; i++) { const s = { xp: 0, nest: { pets: [], eggs: [], found: 1, dry: 0 } }, e = grantEgg(s, { minutes: 25 }, rng, T0); if (e) { any++; got[e.rarity] = (got[e.rarity] || 0) + 1; } }
  assert.ok(Math.abs(any / N - eggChance(25)) < 0.01);
  for (const k of RARITY_ORDER) assert.ok(Math.abs((got[k] || 0) / any - EGG_ODDS[k]) < 0.012, k);
  assert.equal(eggChance(9), 0); assert.ok(eggChance(15) < eggChance(25) && eggChance(25) < eggChance(50));
  const s = fresh(); s.nest.found = 1; let n = 0; while (!grantEgg(s, { minutes: 25 }, () => 0.999, T0)) n++;
  assert.equal(n, EGG_SURE);
});

test('crediting a round on the phone keeps earlier pets safe', () => {
  const s = { ...emptyStats(), xp: xpForLevel(3) - 1 };
  creditRound(s, { minutes: 25, groupSize: 1, day: '2026-01-05', localHour: 10 });
  assert.deepEqual(s.nest.pets, ['chick'], 'the cat was not theirs yet when the round began');
});
