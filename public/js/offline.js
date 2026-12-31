// Focusing with no connection. The same room rules run on the device, in your own world
// and with your own progress. Finished rounds wait in a list and are sent in once the
// phone is back online, where the server checks and counts them.
import { RoomCore, emptyStats, creditRound, dayKey, weekOf } from './room.js';
import { levelFromXp } from './progression.js';
import { owned } from './loot.js';
import { moderate } from './moderation.js';
import { hasNative } from './native.js';

const ME = 'fg.me', ROOMS = 'fg.offRooms', QUEUE = 'fg.offQueue';
const NEEDS_NET = 'You’re offline. This works again once you’re connected.';
const read = (store, k, d) => { try { return JSON.parse(store.get(k)) ?? d; } catch { return d; } };
const write = (store, k, v) => store.set(k, JSON.stringify(v));

// ---- kept by the live connection, so there is something to come back to
export const rememberMe = (store, user) => user && write(store, ME, user);
export const recallMe = store => read(store, ME, null);
export const isLocal = user => !!user?.id?.startsWith('off-');
export function rememberRoom(store, s, me) {
  if (!s || s.official || s.hostId !== me) return;
  // A round running on the server is counted there, so only the garden comes along.
  const d = { id: s.id, name: s.name, theme: s.theme, settings: s.settings, garden: s.garden, hostId: me };
  write(store, ROOMS, [d, ...read(store, ROOMS, []).filter(r => r.id !== s.id)].slice(0, 4));
}
export function forgetAll(store) { for (const k of [ME, ROOMS, QUEUE]) store.del(k); }
export const waiting = store => read(store, QUEUE, []);
// What to tell a world about you when you come back to it, kept up to date as you change it.
export function keepProfile(p, msg) {
  if (msg.type === 'avatar') return { ...p, avatar: msg.avatar, name: msg.name || p?.name };
  if (msg.type === 'strict') return { ...p, strict: !!msg.on };
  if (msg.type === 'tag') return { ...p, tag: msg.tag };
  return p;
}
// Worlds planted offline don't exist on the server yet: they get planted there first.
export async function sendRounds(store, conn) {
  const rounds = waiting(store); if (!rounds.length) return null;
  let rooms = read(store, ROOMS, []);
  for (const r of rooms.filter(r => r.id.startsWith('off') && !r.gone)) {
    if (!rounds.some(x => x.room === r.id)) continue;
    const id = await conn.create({ name: r.name, theme: r.theme });
    for (const x of rounds) if (x.room === r.id) x.room = id;
    rooms = rooms.filter(x => x.id !== r.id);
    write(store, ROOMS, rooms); write(store, QUEUE, rounds); // saved as we go, so a lost line never plants it twice
  }
  const res = await conn.api('/api/offline', { rounds, tz: new Date().getTimezoneOffset() });
  // Rounds finished while this was being sent are kept for next time.
  write(store, QUEUE, waiting(store).filter(x => !rounds.some(r => r.at === x.at)));
  return res;
}

export class OfflineConnection {
  constructor(Emitter, store) {
    const em = new Emitter();
    this.on = em.on.bind(em); this.fire = em.fire.bind(em);
    this.store = store; this.mode = 'offline'; this.config = { live: false };
    this.user = null; this.room = null; this.timers = [];
    this.inApp = hasNative(); this.hold = false;
  }
  serverNow() { return Date.now(); }
  save() { rememberMe(this.store, this.user); }
  rooms() { return read(this.store, ROOMS, []); }
  saveRoom(r = this.room) { if (r) write(this.store, ROOMS, [r.save(), ...this.rooms().filter(x => x.id !== r.id)].slice(0, 4)); }

  async restore() {
    this.user = recallMe(this.store);
    if (this.user) this.user.stats = { ...emptyStats(), ...this.user.stats };
    return this.user;
  }
  async signInGuest(name) {
    const n = moderate(name || 'Friend', { where: 'name' });
    if (!n.ok) throw new Error(n.reason);
    this.user = { id: 'off-' + Math.random().toString(36).slice(2, 11), name: n.text, stats: emptyStats(), account: 'guest' };
    this.save(); return this.user;
  }
  signOut() { this.stop(); forgetAll(this.store); this.user = null; }

  async create(opts) {
    const n = moderate(opts.name || 'My garden', { where: 'world' });
    if (!n.ok) throw new Error(n.reason);
    if (opts.isPublic) throw new Error('Listing a world for everyone needs a connection. Plant it without that for now.');
    this.planting = { ...opts, name: n.text };
    return 'off' + Math.random().toString(36).slice(2, 10).replace(/[^a-z0-9]/g, '');
  }
  // A round that was running when the app closed.
  running() { const r = this.rooms()[0]; return r?.timer && (r.timer.phase === 'focus' || r.timer.pausedLeft) ? r.id : null; }

  async join(roomId, profile) {
    this.stop();
    const saved = this.rooms().find(r => r.id === roomId);
    if (!saved && !this.planting) throw new Error('That world needs a connection. You can focus in one of your own for now.');
    const u = this.user, r = new RoomCore({ id: roomId, name: this.planting?.name, theme: this.planting?.theme, saved, hostId: u.id });
    if (this.planting?.quick) r.settings = { ...r.settings, focusMin: 1, shortMin: 1 };
    this.planting = null; this.room = r; r.hostId = u.id; r.isPublic = false;
    for (const id of [...r.members.keys()]) if (id !== u.id) r.members.delete(id);
    if (profile?.name) u.name = profile.name;
    if (profile?.avatar) u.avatar = profile.avatar;
    r.on((type, data) => {
      if (type === 'state') { this.saveRoom(r); this.fire('state', data); }
      else if (type === 'fx' || type === 'move') this.fire(type, data);
      else if (type === 'broke' && data.id === u.id) this.broke(r);
      else if (type === 'focusDone' && data.members.includes(u.id)) this.finished(r, data);
    });
    r.join({ id: u.id, name: u.name, avatar: u.avatar, pic: u.pic, picture: u.picture, about: u.about, todayMin: u.stats.days[dayKey()] || 0, level: levelFromXp(u.stats.xp || 0), badges: u.stats.badges, owned: owned(u.stats), strict: typeof profile?.strict === 'boolean' ? profile.strict : undefined, locked: profile?.locked === true });
    if (profile?.tag != null) r.act(u.id, { type: 'tag', tag: profile.tag });
    this.hold = false;
    this.save();
    this.fire('link', 'online');
    this.timers.push(setInterval(() => this.hold || r.tick(), 500), setInterval(() => r.phase === 'focus' && this.saveRoom(r), 20000));
    return { state: r.snapshot(), stats: u.stats, me: u.id };
  }
  // A strict round that was left. The server wilts the plant in its own copy of this world too.
  broke(r) {
    write(this.store, QUEUE, [...waiting(this.store), { at: Date.now(), minutes: r.roundMin || r.settings.focusMin, strict: true, broke: true, tag: '', room: r.id }].slice(-100));
    this.saveRoom(r);
  }
  finished(r, { minutes, strict = [], tags = {} }) {
    // A phone that slept through the end still finished on time.
    const at = Math.min(Date.now(), r.endsAt || Date.now()), done = new Date(at), u = this.user;
    const round = { at, minutes, strict: strict.includes(u.id), tag: tags[u.id] || '', room: r.id };
    write(this.store, QUEUE, [...waiting(this.store), round].slice(-100));
    const res = creditRound(u.stats, { minutes, groupSize: 1, day: dayKey(done), localHour: done.getHours(), strict: round.strict, tag: round.tag, uid: u.id });
    const m = r.members.get(u.id); if (m) { m.level = res.toLevel; m.badges = u.stats.badges; }
    this.save();
    this.fire('stats', u.stats); this.fire('progress', res);
  }
  stop() { this.timers.forEach(clearInterval); this.timers = []; }
  leave() {
    const r = this.room; this.stop(); this.room = null; if (!r) return;
    Object.assign(r, { phase: 'idle', endsAt: 0, pausedLeft: 0 }); r.members.clear(); this.saveRoom(r);
  }
  act(msg) {
    if (!this.room || ['public', 'transfer', 'askPause'].includes(msg.type)) return;
    if (msg.type === 'avatar') { this.user.avatar = msg.avatar; if (msg.name) this.user.name = msg.name; this.save(); }
    // Only the iPhone knows if it was locked or if you went to another app, and it says so once
    // you're back. Until then the round waits with its verdict.
    if (msg.type === 'away') this.hold = this.inApp && msg.away;
    this.room.act(this.user.id, msg);
  }

  async myWorlds() { return this.rooms().map(d => ({ id: d.id, name: d.name, theme: d.theme, plants: d.garden?.plants?.length || 0, totalMin: Math.round(d.garden?.totalMin || 0), sessions: d.garden?.sessions || 0, mine: true, online: 0, week: d.garden ? weekOf(d.garden, Date.now()) : null })); }
  setGoal(min) { this.user.stats.goal = Math.round(min); this.save(); this.fire('stats', this.user.stats); }
  reflect(feel) { const f = this.user.stats.feel ||= { great: 0, okay: 0, meh: 0 }; f[feel] = (f[feel] || 0) + 1; this.save(); }
  tutorialDone() { this.user.stats.tutorial = true; this.save(); this.fire('stats', this.user.stats); }
  async saveProfile(d) {
    if (!isLocal(this.user)) throw new Error(NEEDS_NET);
    if (d.name) { const n = moderate(String(d.name).slice(0, 24), { where: 'name' }); if (!n.ok) throw new Error(n.reason); this.user.name = n.text; }
    if (d.pic) this.user.pic = d.pic;
    this.save(); return this.user;
  }
  async deleteAccount() { if (!isLocal(this.user)) throw new Error('Deleting your account needs a connection, so everything really goes.'); this.signOut(); }

  // The parts with other people in them.
  async friends() { return { friends: [], requests: [] }; }
  async worlds() { return []; }
  async peek() { return {}; }
  friend() {}
  async block() { throw new Error(NEEDS_NET); }
  async egg(action) { throw new Error(action === 'hatch' ? 'Your egg hatches once you’re back online. It keeps warm until then.' : NEEDS_NET); }
  async manageWorld() { throw new Error(NEEDS_NET); }
  async friendCode() { return { error: NEEDS_NET }; }
  async pingFriend() { return { error: NEEDS_NET }; }
  async inviteFriend() { return { error: NEEDS_NET }; }
  async linkCode() { throw new Error(NEEDS_NET); }
  async redeem() { throw new Error(NEEDS_NET); }
  async signInWith() { throw new Error(NEEDS_NET); }
  async enablePush() { throw new Error(NEEDS_NET); }
  async disablePush() {}
}
