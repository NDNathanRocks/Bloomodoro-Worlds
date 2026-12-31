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
    { id: 'laurel', label: 'Laurel crown', badge: 'steady' },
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
    { id: '#ff6f91', label: 'Strawberry', level: 1 }, { id: '#ff8a66', label: 'Coral', level: 1 }, { id: '#ff9f38', label: 'Tangerine', level: 1 },
    { id: '#ffc52e', label: 'Honey', level: 1 }, { id: '#ffe45c', label: 'Lemon', level: 1 }, { id: '#b4e04f', label: 'Lime', level: 1 },
    { id: '#5fcf6e', label: 'Clover', level: 1 }, { id: '#7fe8bd', label: 'Mint', level: 1 }, { id: '#35c9c4', label: 'Lagoon', level: 1 },
    { id: '#6cc6ff', label: 'Sky', level: 1 }, { id: '#5f8bff', label: 'Blueberry', level: 1 }, { id: '#a78bff', label: 'Lavender', level: 1 },
    { id: '#8f5be8', label: 'Grape', level: 1 }, { id: '#e57fe8', label: 'Orchid', level: 1 }, { id: '#ffb8cf', label: 'Blush', level: 1 },
    { id: '#ffeccb', label: 'Cream', level: 1 }, { id: '#b0774d', label: 'Cocoa', level: 1 }, { id: '#f7f7ff', label: 'Cloud', level: 1 },
    { id: '#e8304f', label: 'Ruby', level: 3 }, { id: '#12b886', label: 'Emerald', level: 5 }, { id: '#3a4fae', label: 'Midnight', level: 7 },
    { id: '#8496b5', label: 'Storm', level: 9 }, { id: '#96386b', label: 'Plum', level: 11 }, { id: '#ff3d9a', label: 'Dragonfruit', level: 14 },
  ],
  pet: [
    { id: 'none', label: 'No pet', level: 1 },
    { id: 'chick', label: 'Pip the chick', level: 1 },
    { id: 'cat', label: 'Mochi the cat', level: 3, egg: 'common' },
    { id: 'bunny', label: 'Bun the bunny', level: 5, egg: 'common' },
    { id: 'fox', label: 'Ember the fox', level: 8, egg: 'rare' },
    { id: 'sprite', label: 'Glim the sprite', badge: 'earlybird', egg: 'rare' },
    { id: 'owl', label: 'Hoot the owl', badge: 'nightowl', egg: 'rare' },
    { id: 'turtle', label: 'Shelly the turtle', badge: 'streak7', egg: 'epic' },
    { id: 'dragon', label: 'Puff the dragonlet', level: 12, egg: 'epic' },
    // only found in eggs (see eggs.js)
    { id: 'hedgehog', label: 'Thistle the hedgehog', egg: 'common' },
    { id: 'frog', label: 'Pond the frog', egg: 'common' },
    { id: 'duck', label: 'Waddle the duckling', egg: 'common' },
    { id: 'penguin', label: 'Pebble the penguin', egg: 'rare' },
    { id: 'koala', label: 'Dozy the koala', egg: 'rare' },
    { id: 'piglet', label: 'Truffle the piglet', egg: 'rare' },
    { id: 'axolotl', label: 'Bubbles the axolotl', egg: 'epic' },
    { id: 'redpanda', label: 'Maple the red panda', egg: 'epic' },
    { id: 'phoenix', label: 'Cinder the phoenix', egg: 'legendary' },
    { id: 'moonwhale', label: 'Luna the moon whale', egg: 'mythic' },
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
  { id: 'steady', label: 'Steady hands', text: 'Finish 5 rounds in strict mode' },
];

// What you're focusing on, for your stats.
export const TAGS = [
  { id: 'study', label: 'Study', icon: '📚' },
  { id: 'work', label: 'Work', icon: '💼' },
  { id: 'jobs', label: 'Job hunt', icon: '📮' },
  { id: 'read', label: 'Reading', icon: '📖' },
  { id: 'create', label: 'Create', icon: '🎨' },
  { id: 'life', label: 'Life admin', icon: '🧺' },
];

// Daily quests: three small goals a day, picked from this list.
export const QUESTS = [
  { id: 'min50', label: 'Focus for 50 minutes', goal: 50, of: d => d.min },
  { id: 'rounds2', label: 'Finish 2 rounds', goal: 2, of: d => d.rounds },
  { id: 'rounds3', label: 'Finish 3 rounds', goal: 3, of: d => d.rounds },
  { id: 'friend', label: 'Finish a round with a friend', goal: 1, of: d => d.together },
  { id: 'strict', label: 'Finish a round in strict mode', goal: 1, of: d => d.strict },
  { id: 'morning', label: 'Finish a round before noon', goal: 1, of: d => d.morning },
  { id: 'kind', label: 'Send 3 high fives, cheers or hearts', goal: 3, of: d => d.social },
  { id: 'tagged', label: 'Tag what you focus on, twice', goal: 2, of: d => d.tagged },
  { id: 'game', label: 'Play a break game', goal: 1, of: d => d.games },
];
export const QUEST_XP = 10, QUEST_BONUS = 20;
const hash = s => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
export function questsFor(uid, day) {
  const pool = [...QUESTS], out = [];
  let h = hash(uid + day);
  while (out.length < 3) { const i = h % pool.length; out.push(pool.splice(i, 1)[0]); h = hash(String(h)); }
  return out;
}
export function dailyOf(stats, day) { return { rounds: 0, together: 0, strict: 0, morning: 0, social: 0, tagged: 0, games: 0, ...(stats.daily?.[day] || {}), min: stats.days?.[day] || 0 }; }
export function questState(stats, uid, day) {
  const d = dailyOf(stats, day), done = stats.questsDone?.[day] || [];
  return questsFor(uid, day).map(q => ({ id: q.id, label: q.label, goal: q.goal, cur: Math.min(q.goal, q.of(d) || 0), done: done.includes(q.id) }));
}
// Marks newly finished quests and adds their XP. Returns what was finished.
export function claimQuests(stats, uid, day) {
  const st = questState(stats, uid, day), done = new Set(stats.questsDone?.[day] || []);
  const fresh = st.filter(q => !q.done && q.cur >= q.goal).map(q => q.id);
  if (!fresh.length) return { fresh: [], xp: 0 };
  fresh.forEach(id => done.add(id));
  let xp = fresh.length * QUEST_XP;
  const all = st.every(q => done.has(q.id));
  if (all) xp += QUEST_BONUS;
  stats.questsDone = { ...(stats.questsDone || {}), [day]: [...done] };
  const keys = Object.keys(stats.questsDone).sort(); for (const k of keys.slice(0, -10)) delete stats.questsDone[k];
  stats.xp = (stats.xp || 0) + xp;
  return { fresh, xp, all };
}
export function bumpDaily(stats, day, key, n = 1) {
  stats.daily = { ...(stats.daily || {}) };
  stats.daily[day] = { ...(stats.daily[day] || {}) }; stats.daily[day][key] = (stats.daily[day][key] || 0) + n;
  const keys = Object.keys(stats.daily).sort(); for (const k of keys.slice(0, -10)) delete stats.daily[k];
}

// What each milestone gives you, so the app can say exactly what's new and where.
export function rewardsFor(badgeId) {
  const out = [];
  for (const [kind, list] of Object.entries(COSMETICS)) for (const c of list) if (c.badge === badgeId) out.push({ kind, ...c, label: c.egg ? `the egg of ${c.label}` : c.label });
  return out;
}

// Listing a world for everyone is earned: it keeps community worlds friendly.
export const PUBLIC_WORLD_LEVEL = 12;
export const PUBLIC_WORLD_LIMIT = 2;

export function isUnlocked(kind, id, level, badges = []) {
  const item = COSMETICS[kind]?.find(c => c.id === id);
  if (!item) return false;
  if (item.badge) return badges.includes(item.badge);
  return level >= (item.level || Infinity);
}

export function unlockHint(item) {
  if (item.badge) return BADGES.find(b => b.id === item.badge)?.text || 'Earn a badge';
  return `Level ${item.level}`;
}

// What became newly available when moving between two states. Pets aren't here: they come as eggs.
export function newUnlocks(fromLevel, toLevel, fromBadges = [], toBadges = []) {
  const out = [];
  for (const [kind, list] of Object.entries(COSMETICS)) {
    if (kind === 'pet') continue;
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
  if ((stats.strictRounds || 0) >= 5) add('steady');
  return [...have];
}
