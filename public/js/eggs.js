// Pets come out of eggs. Rounds can bring an egg, and levels and milestones always do.
// The nest warms one egg at a time, in real hours: focusing more doesn't hurry it.
// Shared by the server (which rolls, keeps the time and hatches) and the app.
import { COSMETICS, isUnlocked, levelFromXp } from './progression.js';
import { RARITY_ORDER } from './loot.js';

export const EGG_HOURS = { common: 4, rare: 12, epic: 24, legendary: 48, mythic: 72 };
export const EGG_ODDS = { common: 0.58, rare: 0.25, epic: 0.12, legendary: 0.04, mythic: 0.01 };
export const EGG_XP = { common: 20, rare: 40, epic: 80, legendary: 160, mythic: 300 }; // for a pet you already have
export const EGG_MAX = 4;  // one in the nest and three waiting
export const EGG_SURE = 6; // rounds of 25 minutes or more without an egg before the next one is certain
export const eggChance = minutes => minutes < 10 ? 0 : minutes < 25 ? 0.12 : minutes < 50 ? 0.25 : 0.4;

// The pets a found egg of this rarity can hold. Pets with a level or milestone have their own egg.
export const petsIn = rarity => COSMETICS.pet.filter(p => p.egg === rarity && !p.level && !p.badge);
const given = COSMETICS.pet.filter(p => p.id !== 'none' && (p.level || p.badge));

// Someone's nest, made the first time. Pets they had before there were eggs are theirs to keep.
export function openNest(stats) {
  return stats.nest ||= { pets: given.filter(p => isUnlocked('pet', p.id, levelFromXp(stats.xp || 0), stats.badges || [])).map(p => p.id), eggs: [], found: 0, dry: 0 };
}
export const warming = stats => stats?.nest?.eggs?.find(e => e.start) || null;
export const readyAt = egg => egg.start ? egg.start + EGG_HOURS[egg.rarity] * 3600000 : Infinity;

function lay(stats, egg, now) {
  const nest = openNest(stats);
  nest.n = (nest.n || 0) + 1;
  const e = { id: `${now.toString(36)}-${nest.n}`, got: now, start: nest.eggs.length ? 0 : now, ...egg };
  nest.eggs = [...nest.eggs, e];
  return e;
}
// Lays the eggs that levels and milestones have earned and that aren't there yet.
export function syncEggs(stats, now) {
  const nest = openNest(stats), lv = levelFromXp(stats.xp || 0);
  return given.filter(p => !nest.pets.includes(p.id) && !nest.eggs.some(e => e.pet === p.id) && isUnlocked('pet', p.id, lv, stats.badges || []))
    .map(p => lay(stats, { rarity: p.egg, pet: p.id }, now));
}
// After a finished round. The very first one always brings an egg.
export function grantEgg(stats, { minutes }, rng, now) {
  const nest = openNest(stats), first = !nest.found, long = minutes >= 25;
  if (nest.eggs.length >= EGG_MAX) return null;
  if (!first && !(long && (nest.dry || 0) >= EGG_SURE) && rng() >= eggChance(minutes)) { if (long) nest.dry = (nest.dry || 0) + 1; return null; }
  let rarity = 'common', x = first ? 0 : rng();
  for (const k of RARITY_ORDER) { rarity = k; if (x < EGG_ODDS[k]) break; x -= EGG_ODDS[k]; }
  nest.found = (nest.found || 0) + 1; nest.dry = 0;
  return lay(stats, { rarity }, now);
}
// Puts a waiting egg at the front of the line.
export function eggNext(stats, id) {
  const nest = openNest(stats), e = nest.eggs.find(x => x.id === id && !x.start);
  if (!e) return false;
  nest.eggs = [...nest.eggs.filter(x => x.start), e, ...nest.eggs.filter(x => !x.start && x !== e)];
  return true;
}
// Opens an egg whose time has come, and warms the next one. Null if it isn't ready.
export function hatchEgg(stats, id, rng, now) {
  const nest = openNest(stats), egg = nest.eggs.find(e => e.id === id);
  if (!egg || now < readyAt(egg)) return null;
  const all = petsIn(egg.rarity).map(p => p.id), left = all.filter(p => !nest.pets.includes(p)), pool = left.length ? left : all;
  const pet = egg.pet || pool[Math.floor(rng() * pool.length)], dup = nest.pets.includes(pet), xp = dup ? EGG_XP[egg.rarity] : 0;
  if (!dup) nest.pets = [...nest.pets, pet];
  if (xp) stats.xp = (stats.xp || 0) + xp;
  nest.eggs = nest.eggs.filter(e => e !== egg);
  if (nest.eggs.length && !warming(stats)) nest.eggs = nest.eggs.map((e, i) => i ? e : { ...e, start: now });
  return { pet, rarity: egg.rarity, dup, xp };
}
