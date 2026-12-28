// Focus levels, pets, cosmetics and little milestones. Shared by the server
// (which decides what is unlocked) and the app (which shows it).

// XP: one point per focused minute, plus a small bonus for focusing with others.
export function xpFor(minutes, groupSize) {
  return Math.round(minutes * (groupSize > 1 ? 1.2 : 1));
}

// Level n needs 40 * n * (n - 1) / 2 total XP: L2 at 40, L3 at 120, L5 at 400, L10 at 1800.
export function levelFromXp(xp = 0) {
  let n = 1;
  while (xpForLevel(n + 1) <= xp) n++;
  return n;
}
export function xpForLevel(n) { return 40 * n * (n - 1) / 2; }
export function levelInfo(xp = 0) {
  const level = levelFromXp(xp);
  const from = xpForLevel(level), to = xpForLevel(level + 1);
  return { level, xp, into: xp - from, need: to - from, pct: (xp - from) / (to - from), title: titleFor(level) };
}

const TITLES = ['Seedling', 'Sprout', 'Leafling', 'Bud', 'Blossom', 'Gardener', 'Grove keeper', 'Bloom whisperer', 'Orchard sage', 'Forest friend', 'Garden legend'];
export function titleFor(level) { const i = level <= 5 ? level - 1 : 5 + Math.floor((level - 6) / 2); return TITLES[Math.min(TITLES.length - 1, i)]; }

// Every cosmetic has a way to earn it: a level, or a milestone.
export const COSMETICS = {
  hat: [
    { id: 'none', label: 'None', level: 1 },
    { id: 'leaf', label: 'Sprout', level: 1 },
    { id: 'beanie', label: 'Beanie', level: 1 },
    { id: 'flower', label: 'Flower', level: 1 },
    { id: 'cap', label: 'Cap', level: 1 },
    { id: 'cat', label: 'Cat ears', level: 2 },
    { id: 'bunny', label: 'Bunny ears', level: 4 },
    { id: 'mushroom', label: 'Mushroom hat', badge: 'nightowl' },
    { id: 'beret', label: 'Painter beret', badge: 'streak3' },
    { id: 'wizard', label: 'Starry wizard hat', badge: 'deep' },
    { id: 'halo', label: 'Halo', level: 10 },
    { id: 'crown', label: 'Crown', level: 15 },
  ],
  extra: [
    { id: 'none', label: 'None', level: 1 },
    { id: 'glasses', label: 'Round glasses', level: 1 },
    { id: 'backpack', label: 'Backpack', level: 1 },
    { id: 'flowerpin', label: 'First-bloom pin', badge: 'first' },
    { id: 'scarf', label: 'Cozy scarf', badge: 'together' },
    { id: 'cape', label: 'Little cape', level: 6 },
    { id: 'headphones', label: 'Headphones', badge: 'tenhours' },
  ],
  color: [
    { id: '#f2a65a', level: 1 }, { id: '#e8a0bf', level: 1 }, { id: '#9fd3c7', level: 1 }, { id: '#f6c177', level: 1 },
    { id: '#a7c7e7', level: 1 }, { id: '#c3b1e1', level: 1 }, { id: '#8fcf6a', level: 1 }, { id: '#f5e6c8', level: 1 },
    { id: '#ff8f7a', level: 3 }, { id: '#7c6a5c', level: 5 }, { id: '#6fb7c9', level: 7 }, { id: '#d65f73', level: 10 },
  ],
  pet: [
    { id: 'none', label: 'No pet', level: 1 },
    { id: 'chick', label: 'Pip the chick', level: 1 },
    { id: 'cat', label: 'Mochi the cat', level: 3 },
    { id: 'bunny', label: 'Bun the bunny', level: 5 },
    { id: 'fox', label: 'Ember the fox', level: 8 },
    { id: 'sprite', label: 'Glim the sprite', badge: 'earlybird' },
    { id: 'owl', label: 'Hoot the owl', badge: 'nightowl' },
    { id: 'turtle', label: 'Shelly the turtle', badge: 'streak7' },
    { id: 'dragon', label: 'Puff the dragonlet', level: 12 },
  ],
};

export const BADGES = [
  { id: 'first', label: 'First round', text: 'Finish your first focus round' },
  { id: 'together', label: 'Better together', text: 'Finish a round with a friend' },
  { id: 'streak3', label: 'Three in a row', text: 'Focus 3 days in a row' },
  { id: 'streak7', label: 'Week of focus', text: 'Focus 7 days in a row' },
  { id: 'earlybird', label: 'Early bird', text: 'Finish a round before 8 am' },
  { id: 'nightowl', label: 'Night owl', text: 'Finish a round after 10 pm' },
  { id: 'deep', label: 'Deep work', text: 'Focus 3 hours in one day' },
  { id: 'tenhours', label: 'Ten hours', text: 'Reach 10 hours in total' },
];

// What each milestone gives you, so the app can say exactly what's new and where.
export function rewardsFor(badgeId) {
  const out = [];
  for (const [kind, list] of Object.entries(COSMETICS)) for (const c of list) if (c.badge === badgeId) out.push({ kind, ...c });
  return out;
}

// Listing a world for everyone is earned: it keeps community worlds friendly.
export const PUBLIC_WORLD_LEVEL = 12;
export const PUBLIC_WORLD_LIMIT = 2;

export function isUnlocked(kind, id, level, badges = []) {
  const item = COSMETICS[kind]?.find(c => c.id === id);
  if (!item) return false;
  if (item.badge) return badges.includes(item.badge);
  return level >= item.level;
}

export function unlockHint(item) {
  if (item.badge) return BADGES.find(b => b.id === item.badge)?.text || 'Earn a badge';
  return `Level ${item.level}`;
}

// What became newly available when moving between two states.
export function newUnlocks(fromLevel, toLevel, fromBadges = [], toBadges = []) {
  const out = [];
  for (const [kind, list] of Object.entries(COSMETICS)) {
    for (const c of list) {
      const was = c.badge ? fromBadges.includes(c.badge) : fromLevel >= c.level;
      const now = c.badge ? toBadges.includes(c.badge) : toLevel >= c.level;
      if (!was && now && c.id !== 'none' && kind !== 'color') out.push({ kind, ...c });
    }
  }
  return out;
}

// Milestones are checked after each finished round.
export function checkBadges(stats, { groupSize, localHour, todayMin, streakDays }) {
  const have = new Set(stats.badges || []);
  const add = id => have.add(id);
  if (stats.sessions >= 1) add('first');
  if (groupSize > 1) add('together');
  if (streakDays >= 3) add('streak3');
  if (streakDays >= 7) add('streak7');
  if (localHour < 8 && localHour >= 4) add('earlybird');
  if (localHour >= 22 || localHour < 4) add('nightowl');
  if (todayMin >= 180) add('deep');
  if (stats.totalMin >= 600) add('tenhours');
  return [...have];
}
