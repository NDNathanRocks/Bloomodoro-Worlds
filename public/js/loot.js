// Collectibles: auras and trails that drop after focus rounds. Shared by the
// server (which rolls the drop) and the app (which shows and wears them).
// Longer rounds give better odds, focusing with friends and strict mode add a
// little luck, a pity counter guarantees something special now and then, and
// a duplicate turns into bonus XP. Each world also hides two of its own.

import { COSMETICS, isUnlocked, levelFromXp } from './progression.js';

export const RARITY = {
  common: { label: 'Common', color: '#9fb59a', weight: 60, dupXp: 5 },
  rare: { label: 'Rare', color: '#5aa7ff', weight: 25, dupXp: 15 },
  epic: { label: 'Epic', color: '#b46bff', weight: 10, dupXp: 40 },
  legendary: { label: 'Legendary', color: '#ffb52e', weight: 4, dupXp: 100 },
  mythic: { label: 'Mythic', color: '#ff5fa8', weight: 1, dupXp: 250 },
};
export const RARITY_ORDER = ['common', 'rare', 'epic', 'legendary', 'mythic'];

// look: c = colours, fx = particle style (glow, orbs, stars, hearts, petals,
// snow, notes, bubbles, flames, sparks, rings, rainbow, emoji), e = an emoji sprite
const I = (id, kind, label, rarity, look, world = null) => ({ id, kind, label, rarity, look, world });
export const LOOT = [
  // auras: a soft light that circles your character
  I('a_glow', 'aura', 'Soft Glow', 'common', { c: ['#ffe7b3'], fx: 'glow' }),
  I('a_mint', 'aura', 'Mint Halo', 'common', { c: ['#9ff0cf'], fx: 'glow' }),
  I('a_peach', 'aura', 'Peach Halo', 'common', { c: ['#ffc2a8'], fx: 'glow' }),
  I('a_firefly', 'aura', 'Firefly Ring', 'rare', { c: ['#fff27a', '#c6ff7a'], fx: 'orbs' }),
  I('a_bubble', 'aura', 'Bubble Halo', 'rare', { c: ['#bfe9ff'], fx: 'bubbles' }),
  I('a_star', 'aura', 'Starlight Crown', 'epic', { c: ['#fff6c8', '#ffd36b'], fx: 'stars' }),
  I('a_heart', 'aura', 'Heart Orbit', 'epic', { c: ['#ff8fb8'], fx: 'emoji', e: '💗' }),
  I('a_sun', 'aura', 'Sunburst', 'legendary', { c: ['#ffd36b', '#ff9f43'], fx: 'rings' }),
  I('a_prism', 'aura', 'Prism Aura', 'mythic', { c: ['#ff5fa8', '#5aa7ff', '#7affc4'], fx: 'rainbow' }),
  // trails: little things you leave behind as you walk
  I('t_dust', 'trail', 'Dust Puffs', 'common', { c: ['#e9dccb'], fx: 'glow' }),
  I('t_leaf', 'trail', 'Leaf Trail', 'common', { c: ['#8fd16a'], fx: 'emoji', e: '🍃' }),
  I('t_sparkle', 'trail', 'Sparkle Trail', 'rare', { c: ['#fff6c8'], fx: 'sparks' }),
  I('t_bubble', 'trail', 'Bubble Trail', 'rare', { c: ['#bfe9ff'], fx: 'bubbles' }),
  I('t_petal', 'trail', 'Petal Stream', 'epic', { c: ['#ffb3c7'], fx: 'emoji', e: '🌸' }),
  I('t_notes', 'trail', 'Music Notes', 'epic', { c: ['#c38fe0'], fx: 'emoji', e: '🎵' }),
  I('t_comet', 'trail', 'Comet Tail', 'legendary', { c: ['#ffd36b', '#fff1c9'], fx: 'stars' }),
  I('t_rainbow', 'trail', 'Rainbow Road', 'mythic', { c: ['#ff5fa8', '#ffd36b', '#7affc4', '#5aa7ff'], fx: 'rainbow' }),
  // world-only: these drop only in their own world
  I('w_meadow_a', 'aura', 'Bloom Halo', 'epic', { c: ['#ffb3c7'], fx: 'emoji', e: '🌷' }, 'meadow'),
  I('w_meadow_t', 'trail', 'Clover Steps', 'legendary', { c: ['#7fd16a'], fx: 'emoji', e: '🍀' }, 'meadow'),
  I('w_frost_a', 'aura', 'Aurora Crown', 'legendary', { c: ['#7affc4', '#9f8bff'], fx: 'rings' }, 'frost'),
  I('w_frost_t', 'trail', 'Snowflake Steps', 'epic', { c: ['#e8f4ff'], fx: 'emoji', e: '❄️' }, 'frost'),
  I('w_dunes_a', 'aura', 'Mirage Ring', 'epic', { c: ['#ffd29a', '#ff9f80'], fx: 'rings' }, 'dunes'),
  I('w_dunes_t', 'trail', 'Stardust Trail', 'legendary', { c: ['#fff1c9', '#c9b2ff'], fx: 'stars' }, 'dunes'),
  I('w_tide_a', 'aura', 'Seafoam Halo', 'epic', { c: ['#b8fff0'], fx: 'bubbles' }, 'tide'),
  I('w_tide_t', 'trail', 'Shell Steps', 'legendary', { c: ['#ffe0c8'], fx: 'emoji', e: '🐚' }, 'tide'),
  I('w_neon_a', 'aura', 'Glitch Halo', 'legendary', { c: ['#ff4fd8', '#33e1ff'], fx: 'rings' }, 'neon'),
  I('w_neon_t', 'trail', 'Neon Streak', 'epic', { c: ['#ff4fd8', '#33e1ff'], fx: 'sparks' }, 'neon'),
  I('w_reef_a', 'aura', 'Pearl Orbit', 'legendary', { c: ['#fff6f0', '#ffd1e8'], fx: 'orbs' }, 'reef'),
  I('w_reef_t', 'trail', 'Jelly Drift', 'epic', { c: ['#ff9ed8'], fx: 'emoji', e: '🪼' }, 'reef'),
  I('w_arcane_a', 'aura', 'Spell Sigils', 'legendary', { c: ['#b58cff', '#ffe08a'], fx: 'stars' }, 'arcane'),
  I('w_arcane_t', 'trail', 'Wand Sparks', 'epic', { c: ['#d9b8ff'], fx: 'sparks' }, 'arcane'),
  I('w_ember_a', 'aura', 'Inferno Halo', 'legendary', { c: ['#ff7a2e', '#ffd36b'], fx: 'flames' }, 'ember'),
  I('w_ember_t', 'trail', 'Ember Steps', 'epic', { c: ['#ff7a2e'], fx: 'emoji', e: '🔥' }, 'ember'),
  I('w_beat_a', 'aura', 'Bass Ring', 'epic', { c: ['#ffd34d', '#ff5fa8'], fx: 'rings' }, 'beat'),
  I('w_beat_t', 'trail', 'Mixtape Notes', 'legendary', { c: ['#ffd34d'], fx: 'emoji', e: '🎶' }, 'beat'),
  I('w_gym_a', 'aura', 'Power Aura', 'legendary', { c: ['#ff9f43', '#ffd36b'], fx: 'flames' }, 'gym'),
  I('w_gym_t', 'trail', 'Sprint Streak', 'epic', { c: ['#5aa7ff'], fx: 'sparks' }, 'gym'),
  I('w_dragon_a', 'aura', 'Dragonfire Halo', 'legendary', { c: ['#ff5a3a', '#ffb52e'], fx: 'flames' }, 'dragon'),
  I('w_dragon_t', 'trail', 'Gold Hoard', 'epic', { c: ['#ffd36b'], fx: 'emoji', e: '🪙' }, 'dragon'),
  I('w_drive_a', 'aura', 'Turbo Glow', 'epic', { c: ['#ff3b5c', '#ffd36b'], fx: 'rings' }, 'drive'),
  I('w_drive_t', 'trail', 'Nitro Flames', 'legendary', { c: ['#5aa7ff', '#ff3b5c'], fx: 'flames' }, 'drive'),
];
export const LOOT_BY_ID = Object.fromEntries(LOOT.map(x => [x.id, x]));

// How lucky a round is: longer rounds weigh the rarer tiers up.
export function luckFor({ minutes, groupSize = 1, strict = false }) {
  const base = Math.max(0.2, Math.min(3.2, minutes / 25));
  return base * (1 + Math.min(0.3, 0.1 * Math.max(0, groupSize - 1))) * (strict ? 1.2 : 1);
}
// Chance of any drop at all after a round.
export function dropChance(minutes) { return minutes < 5 ? 0 : minutes < 15 ? 0.35 : minutes < 25 ? 0.6 : minutes < 50 ? 0.85 : 1; }
export function rarityOdds(luck) {
  const w = { common: 60, rare: 25 * luck, epic: 10 * luck ** 1.5, legendary: 4 * luck ** 2, mythic: 1 * luck ** 2.5 };
  const sum = Object.values(w).reduce((a, b) => a + b, 0);
  return Object.fromEntries(Object.entries(w).map(([k, v]) => [k, v / sum]));
}

// How likely one finished round is to bring exactly this piece, on your own and with no
// extra luck. Has to match rollDrop below.
export function itemChance(item, minutes, theme = item.world || 'meadow') {
  if (item.world && item.world !== theme) return 0;
  const own = RARITY_ORDER.indexOf(item.rarity) >= 2 ? LOOT.filter(x => x.world === theme && x.rarity === item.rarity).length : 0;
  const pool = item.world ? own : LOOT.filter(x => !x.world && x.rarity === item.rarity).length;
  const share = item.world ? WORLD_SHARE : own ? 1 - WORLD_SHARE : 1;
  return dropChance(minutes) * rarityOdds(luckFor({ minutes }))[item.rarity] * share / pool;
}
const WORLD_SHARE = 0.4; // of the Epic and better drops, where a world has its own

export const PITY = 12; // drops in a row without Epic or better before one is guaranteed

// Roll a drop. rng returns 0..1. loot is the player's { items, pity, drops }.
export function rollDrop(rng, { minutes, groupSize = 1, strict = false, theme = 'meadow', loot = {}, first = false }) {
  if (!first && rng() >= dropChance(minutes)) return null;
  const odds = rarityOdds(luckFor({ minutes, groupSize, strict }));
  let rarity = 'common';
  if (first) rarity = 'rare';
  else {
    let x = rng();
    for (const k of RARITY_ORDER) { if (x < odds[k]) { rarity = k; break; } x -= odds[k]; rarity = k; }
    if ((loot.pity || 0) + 1 >= PITY && RARITY_ORDER.indexOf(rarity) < 2) rarity = rng() < 0.8 ? 'epic' : 'legendary';
  }
  // epic and better: sometimes this world's own piece
  const worldPool = LOOT.filter(x => x.world === theme && x.rarity === rarity);
  let pool = LOOT.filter(x => !x.world && x.rarity === rarity);
  if (worldPool.length && (RARITY_ORDER.indexOf(rarity) >= 2) && rng() < WORLD_SHARE) pool = worldPool;
  const item = pool[Math.floor(rng() * pool.length)];
  const dup = !!loot.items?.[item.id];
  return { id: item.id, rarity, dup, xp: dup ? RARITY[rarity].dupXp : 0 };
}
// Record a drop on the player's stats; returns the drop.
export function applyDrop(stats, drop) {
  const L = stats.loot = { items: {}, pity: 0, drops: 0, ...(stats.loot || {}) };
  L.items = { ...L.items, [drop.id]: (L.items[drop.id] || 0) + 1 };
  L.drops = (L.drops || 0) + 1;
  L.pity = RARITY_ORDER.indexOf(drop.rarity) >= 2 ? 0 : (L.pity || 0) + 1;
  if (drop.xp) stats.xp = (stats.xp || 0) + drop.xp;
  return drop;
}
// Everything someone has that isn't simply a matter of level: treasures and hatched pets.
// Pets from before there were eggs count too, even if their nest hasn't been made yet.
export const owned = stats => [...Object.keys(stats?.loot?.items || {}), ...(stats?.nest?.pets || COSMETICS.pet.filter(p => p.id !== 'none' && isUnlocked('pet', p.id, levelFromXp(stats?.xp || 0), stats?.badges || [])).map(p => p.id))];
// Roll and record a drop after a credited round. Returns the drop or null.
export function grantDrop(stats, { minutes, groupSize = 1, strict = false, theme = 'meadow' }, rng = Math.random) {
  const loot = stats.loot || {};
  const drop = rollDrop(rng, { minutes, groupSize, strict, theme, loot, first: !loot.drops && minutes >= 5 });
  return drop ? applyDrop(stats, drop) : null;
}
