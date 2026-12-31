// Collectibles: drop odds, rarity, world-only pieces, pity and repeats.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOOT, LOOT_BY_ID, RARITY, RARITY_ORDER, rollDrop, applyDrop, grantDrop, dropChance, itemChance, rarityOdds, luckFor, owned, PITY } from '../public/js/loot.js';
import { cleanAvatar, THEMES } from '../public/js/room.js';

// a small seeded random so the tests are repeatable
const seeded = (s = 7) => () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);

test('every world has its own aura and trail, and ids are unique', () => {
  assert.equal(new Set(LOOT.map(x => x.id)).size, LOOT.length);
  for (const th of THEMES) {
    const mine = LOOT.filter(x => x.world === th);
    assert.deepEqual(mine.map(x => x.kind).sort(), ['aura', 'trail'], th);
    assert.ok(mine.every(x => ['epic', 'legendary'].includes(x.rarity)));
  }
  for (const x of LOOT) assert.ok(RARITY[x.rarity] && x.look.c.length);
});

test('longer rounds drop more often and find rarer things', () => {
  assert.equal(dropChance(3), 0);
  assert.ok(dropChance(15) < dropChance(25) && dropChance(25) < dropChance(50));
  const short = rarityOdds(luckFor({ minutes: 15 })), long = rarityOdds(luckFor({ minutes: 90 }));
  assert.ok(long.legendary > short.legendary * 4);
  assert.ok(long.mythic > short.mythic * 10);
  for (const o of [short, long]) assert.ok(Math.abs(Object.values(o).reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.ok(luckFor({ minutes: 25, groupSize: 3, strict: true }) > luckFor({ minutes: 25 }));
});

test('world-only pieces only ever drop in their own world', () => {
  const rng = seeded(3);
  for (let i = 0; i < 4000; i++) {
    const d = rollDrop(rng, { minutes: 90, theme: 'frost', loot: {} });
    if (d && LOOT_BY_ID[d.id].world) assert.equal(LOOT_BY_ID[d.id].world, 'frost');
  }
  const seen = new Set(); const r2 = seeded(11);
  for (let i = 0; i < 6000; i++) { const d = rollDrop(r2, { minutes: 90, theme: 'frost', loot: {} }); if (d) seen.add(d.id); }
  assert.ok(seen.has('w_frost_a') || seen.has('w_frost_t'), 'frost pieces turn up in frost');
});

test('repeats turn into XP, and pity guarantees Epic or better', () => {
  const stats = { xp: 0 };
  applyDrop(stats, { id: 'a_glow', rarity: 'common', dup: false, xp: 0 });
  const again = rollDrop(() => 0, { minutes: 25, loot: stats.loot, theme: 'meadow' });
  assert.equal(again.rarity, 'common'); assert.equal(again.id, 'a_glow');
  assert.equal(again.dup, true); assert.equal(again.xp, RARITY.common.dupXp);
  applyDrop(stats, again); assert.equal(stats.xp, RARITY.common.dupXp); assert.equal(stats.loot.items.a_glow, 2);
  stats.loot.pity = PITY - 1;
  const p = rollDrop(() => 0, { minutes: 25, loot: stats.loot, theme: 'meadow' });
  assert.ok(RARITY_ORDER.indexOf(p.rarity) >= 2);
  applyDrop(stats, p); assert.equal(stats.loot.pity, 0);
});

test('the first drop is a sure thing, and only owned pieces can be worn', () => {
  const stats = { xp: 0 };
  assert.equal(grantDrop(stats, { minutes: 3 }), null);
  const d = grantDrop(stats, { minutes: 10 }, () => 0.99);
  assert.ok(d && d.rarity === 'rare');
  const mine = owned(stats);
  const other = LOOT.find(x => x.kind === LOOT_BY_ID[d.id].kind && x.id !== d.id);
  const kind = LOOT_BY_ID[d.id].kind;
  assert.equal(cleanAvatar({ [kind]: d.id }, 1, [], mine)[kind], d.id);
  assert.equal(cleanAvatar({ [kind]: other.id }, 1, [], mine)[kind], 'none');
  assert.equal(cleanAvatar({ aura: 'not-real' }).aura, 'none');
  assert.equal(cleanAvatar({ aura: 't_rainbow' }).aura, 'none', 'a trail is not an aura');
});

test('the chance shown for an item is what the drops really do', () => {
  // A fixed sequence, so this can't fail by bad luck.
  let s = 7; const rng = () => ((s = (s * 48271) % 2147483647) / 2147483647);
  const N = 200000, got = {};
  // pity is left out on purpose: it only ever makes good drops likelier
  for (let i = 0; i < N; i++) { const d = rollDrop(rng, { minutes: 50, theme: 'frost', loot: { drops: 1, pity: 0 } }); if (d) got[d.id] = (got[d.id] || 0) + 1; }
  for (const id of ['a_glow', 'a_firefly', 'a_star', 'a_sun', 'a_prism', 'w_frost_a', 'w_frost_t']) {
    const want = itemChance(LOOT_BY_ID[id], 50, 'frost'), is = (got[id] || 0) / N;
    assert.ok(Math.abs(is - want) < want * 0.1 + 0.0005, `${id}: shown ${want.toFixed(4)}, really ${is.toFixed(4)}`);
  }
  assert.equal(itemChance(LOOT_BY_ID.w_frost_a, 50, 'meadow'), 0);
});
