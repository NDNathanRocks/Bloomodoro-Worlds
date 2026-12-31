// In-page stand-in for the server, with three pretend friends, so the app
// can be tried without any backend. Same room rules as the real server.
import { RoomCore, emptyStats, creditRound, dayKey, weekOf } from './room.js';
import { levelFromXp, PUBLIC_WORLD_LEVEL } from './progression.js';
import { grantDrop, owned } from './loot.js';
import { openNest, syncEggs, grantEgg, hatchEgg, eggNext, readyAt } from './eggs.js';
import { moderate } from './moderation.js';

const FRIENDS = [
  { id: 'bot-juniper', name: 'Juniper', level: 7, badges: ['together'], avatar: { color: '#9fd3c7', accent: '#2f5d62', hat: 'flower', extra: 'scarf', pet: 'cat', shape: 'round', face: 'happy' } },
  { id: 'bot-milo', name: 'Milo', level: 5, avatar: { color: '#f6c177', accent: '#7a4b2a', hat: 'beanie', extra: 'backpack', pet: 'chick', shape: 'tall', face: 'sleepy' } },
  { id: 'bot-saffron', name: 'Saffron', level: 10, avatar: { color: '#e8a0bf', accent: '#6d3b55', hat: 'bunny', extra: 'glasses', pet: 'fox', shape: 'tiny', face: 'wink' } },
];
const COMMUNITY = [
  { id: 'jobhunt', name: 'Job Hunt HQ', theme: 'dunes', official: true, blurb: 'Apply, follow up and prep for interviews together.', prompt: 'Share an application you sent or a small win' },
  { id: 'studyhall', name: 'Study Hall', theme: 'frost', official: true, blurb: 'Classic 25 and 5 rounds for classes, courses and LeetCode.', prompt: 'What are you studying today?' },
  { id: 'deepwork', name: 'Deep Work Den', theme: 'tide', official: true, blurb: 'Long, quiet rounds for side projects and big tasks.', prompt: 'What are you building?' },
];
const INTENTS = ['finishing chapter 4', 'portfolio landing page', 'reading for class', 'inbox zero', 'sketching ideas'];
const THOUGHTS = ['almost done with this chapter', 'tea refill after this one', 'this bug is mine', 'slow and steady', 'one more page', 'brain is warming up', 'writing the intro'];
const CHATS = ['let’s gooo', 'focusing with you all is so nice', 'I’ll water the tulips', 'see you at the break!', 'brb grabbing tea', 'the garden looks so good'];
const EMOJI = ['🌱', '✨', '🔥', '💪', '🍵', '🌸', '🙌', '💛'];
const pick = a => a[Math.floor(Math.random() * a.length)];

export class DemoConnection {
  constructor(Emitter, store) {
    const em = new Emitter();
    this.on = em.on.bind(em); this.fire = em.fire.bind(em);
    this.store = store;
    this.mode = 'demo';
    this.config = { googleClientId: '', live: false };
    this.user = null;
    this.room = null;
    this.timers = [];
  }

  serverNow() { return Date.now(); }

  loadUser() {
    try { return JSON.parse(this.store.get('fg.demoUser')); } catch { return null; }
  }
  saveUser() { this.store.set('fg.demoUser', JSON.stringify(this.user)); }

  async restore() { this.user = this.loadUser(); return this.user; }
  async signInGuest(name) {
    this.user = this.loadUser() || { id: 'me-' + Math.random().toString(36).slice(2, 9), stats: emptyStats(), rooms: [] };
    const n = moderate(name || this.user.name || 'You', { where: 'name' });
    if (!n.ok) throw new Error(n.reason);
    this.user.name = n.text;
    this.saveUser();
    return this.user;
  }
  async signInGoogle() { throw new Error('Google sign-in works once the app is online.'); }
  signOut() { this.store.del('fg.demoUser'); this.user = null; }

  async create(opts) {
    const n = moderate(opts.name || 'Our garden', { where: 'world' });
    if (!n.ok) throw new Error(n.reason);
    if (opts.isPublic && levelFromXp(this.user.stats.xp || 0) < PUBLIC_WORLD_LEVEL) throw new Error(`Listing a world for everyone opens at level ${PUBLIC_WORLD_LEVEL}. Invite links still work for friends.`);
    this.pendingOpts = { ...opts, name: n.text }; return 'demo' + Math.random().toString(36).slice(2, 6); }

  async join(roomId, profile) {
    this.stop();
    let saved = null;
    const comm = COMMUNITY.find(c => c.id === roomId);
    try { if (!comm) saved = JSON.parse(this.store.get('fg.demoRoom')); } catch {}
    const r = comm
      ? new RoomCore({ id: roomId, name: comm.name, theme: comm.theme, official: { prompt: comm.prompt, blurb: comm.blurb } })
      : new RoomCore({ id: roomId, name: this.pendingOpts?.name || saved?.name || 'Our cozy garden', theme: this.pendingOpts?.theme || saved?.theme || 'meadow', saved: saved && { ...saved, name: this.pendingOpts?.name || saved.name }, hostId: this.user.id });
    if (!comm) r.hostId = this.user.id;
    if (comm) r.board = [{ id: 'b1', uid: 'bot-milo', name: 'Milo', text: comm.id === 'jobhunt' ? 'Sent 3 applications and one follow-up 🙌' : comm.id === 'studyhall' ? 'Linear algebra, chapter 5' : 'Shipping the settings page', at: Date.now() - 600000, cheers: ['bot-juniper'] }];
    // Short rounds in the demo so the garden visibly grows while you look.
    if (!saved) r.settings = { ...r.settings, focusMin: 2, shortMin: 1, longMin: 2 };
    if (this.pendingOpts?.quick) r.settings = { ...r.settings, focusMin: 1, shortMin: 1 };
    this.pendingOpts = null;
    if (!saved) seedGarden(r);
    this.room = r;
    r.on((type, data) => {
      if (type === 'state') { this.fire('state', data); if (!comm) this.store.set('fg.demoRoom', JSON.stringify(r.save())); }
      else if (type === 'fx') { this.fire('fx', data); this.botsReact(data); }
      else if (type === 'move') this.fire('move', data);
      else if (type === 'focusDone' && data.members.includes(this.user.id)) {
        // the preview counts rounds 10x so you can see levels move
        const res = creditRound(this.user.stats, { minutes: data.minutes * 10, groupSize: data.groupSize, day: dayKey(), localHour: new Date().getHours(), strict: (data.strict || []).includes(this.user.id), tag: data.tags?.[this.user.id] || '', uid: this.user.id });
        const drop = grantDrop(this.user.stats, { minutes: data.minutes * 10, groupSize: data.groupSize, strict: (data.strict || []).includes(this.user.id), theme: r.theme });
        if (drop) { res.drop = drop; res.toLevel = levelFromXp(this.user.stats.xp); }
        res.eggs = [grantEgg(this.user.stats, { minutes: data.minutes * 10 }, Math.random, Date.now()), ...syncEggs(this.user.stats, Date.now())].filter(Boolean);
        this.hurry();
        const m = r.members.get(this.user.id); if (m) { m.level = res.toLevel; m.badges = this.user.stats.badges; m.owned = owned(this.user.stats); }
        this.saveUser();
        this.fire('stats', this.user.stats);
        this.fire('progress', res);
        if (res.toLevel > res.fromLevel) r.emit('fx', { kind: 'levelup', from: this.user.id, name: this.user.name, level: res.toLevel, at: Date.now() });
      }
    });
    if (profile?.name) this.user.name = profile.name;
    if (profile?.avatar) this.user.avatar = profile.avatar;
    this.saveUser();
    this.user.stats = { ...emptyStats(), ...this.user.stats }; openNest(this.user.stats);
    r.join({ id: this.user.id, name: this.user.name, avatar: this.user.avatar, todayMin: this.user.stats.days[dayKey()] || 0, level: levelFromXp(this.user.stats.xp), badges: this.user.stats.badges, owned: owned(this.user.stats), strict: profile?.strict });
    if (profile?.tag) r.act(this.user.id, { type: 'tag', tag: profile.tag });
    this.fire('state', r.snapshot());
    this.fire('stats', this.user.stats);
    this.fire('link', 'online');
    this.timers.push(setInterval(() => r.tick(), 500));
    FRIENDS.forEach((f, i) => this.timers.push(setTimeout(() => this.room === r && r.join(f), 1500 + i * 2200)));
    this.timers.push(setInterval(() => this.botLife(), 4000));
    return { state: r.snapshot(), stats: this.user.stats, me: this.user.id };
  }

  // Eggs take a minute here, so you can see one hatch.
  hurry() { const now = Date.now(); for (const e of this.user.stats.nest.eggs) if (e.start && readyAt(e) - now > 60000) e.start -= readyAt(e) - now - 60000; }
  async egg(action, id) {
    const s = this.user.stats, from = levelFromXp(s.xp || 0);
    if (action === 'next') eggNext(s, id);
    const hatched = action === 'hatch' ? hatchEgg(s, id, Math.random, Date.now()) : null;
    if (action === 'hatch' && !hatched) throw new Error('That egg needs a little longer.');
    this.hurry(); this.saveUser(); this.fire('stats', s);
    const m = this.room?.members.get(this.user.id); if (m) m.owned = owned(s);
    return { hatched, stats: s, progress: { fromLevel: from, toLevel: levelFromXp(s.xp || 0), newBadges: [], unlocks: [], eggs: [] } };
  }

  stop() { this.timers.forEach(t => { clearInterval(t); clearTimeout(t); }); this.timers = []; }
  leave() { this.stop(); this.room = null; }

  tutorialDone() { if (this.user.stats.tutorial) return; this.user.stats.tutorial = true; const from = levelFromXp(this.user.stats.xp || 0); this.user.stats.xp = (this.user.stats.xp || 0) + 15; this.saveUser(); this.fire('stats', this.user.stats); this.fire('progress', { fromLevel: from, toLevel: levelFromXp(this.user.stats.xp), newBadges: [], unlocks: [], bonus: 15 }); }
  friend() {}
  async friends() { return { friends: FRIENDS.map((f, i) => ({ id: f.id, name: f.name, color: f.avatar.color, avatar: f.avatar, level: f.level, week: [312, 185, 96][i], streak: [6, 3, 1][i], online: i < 2, roomId: i < 2 ? 'studyhall' : '', roomName: i < 2 ? 'Study Hall' : '', focusing: i === 0, endsAt: Date.now() + 14 * 60000 })), requests: [] }; }
  async saveProfile(d) { const u = this.user; if (d.name) u.name = String(d.name).slice(0, 24); if (d.about != null) u.about = String(d.about).slice(0, 60); if (d.pic) u.pic = d.pic; if (d.privacy) u.privacy = d.privacy; u.friendCode = 'demo'; this.saveUser(); return u; }
  async deleteAccount() { this.signOut(); }
  async friendCode() { return { error: 'Friend codes work in the live app.' }; }
  async pingFriend() { return { ok: true, name: 'your friend' }; }
  async manageWorld(action, body) { if (action === 'rename') { const d = JSON.parse(this.store.get('fg.demoRoom') || 'null'); if (d) { d.name = String(body.name || '').slice(0, 40) || d.name; this.store.set('fg.demoRoom', JSON.stringify(d)); } return { ok: true, name: body.name }; } if (action === 'delete' || action === 'hide') this.store.del('fg.demoRoom'); return { ok: true }; }
  async peek() { return {}; }
  async inviteFriend() { return { error: 'In the preview your friends are pretend.' }; }
  async linkCode() { throw new Error('Codes for other devices work in the real app, not this preview.'); }
  async redeem() { throw new Error('Codes for other devices work in the real app, not this preview.'); }
  async myWorlds() { let d = null; try { d = JSON.parse(this.store.get('fg.demoRoom')); } catch {} return d ? [{ id: d.id, name: d.name, theme: d.theme, plants: d.garden?.plants?.length || 0, totalMin: Math.round(d.garden?.totalMin || 0), sessions: d.garden?.sessions || 0, week: d.garden ? weekOf(d.garden, Date.now()) : null, mine: true, online: 0 }] : []; }
  async worlds() { return COMMUNITY.map(w => ({ ...w, online: 3 + w.name.length % 9, focusing: 2 + w.name.length % 5, totalMin: 4000 })); }
  async enablePush() { throw new Error('Alerts work in the real app, not this preview.'); }
  async disablePush() {}
  setGoal(min) { this.user.stats.goal = Math.round(min); this.saveUser(); this.fire('stats', this.user.stats); }
  reflect(feel) { const f = this.user.stats.feel ||= { great: 0, okay: 0, meh: 0 }; f[feel] = (f[feel] || 0) + 1; this.saveUser(); }

  act(msg) {
    if (!this.room) return;
    if (msg.type === 'avatar') { this.user.avatar = msg.avatar; if (msg.name) this.user.name = msg.name; this.saveUser(); }
    this.room.act(this.user.id, msg);
  }

  bots() { return FRIENDS.filter(f => this.room?.members.has(f.id)); }

  botLife() {
    const r = this.room; if (!r) return;
    for (const b of this.bots()) {
      const roll = Math.random();
      if (r.phase === 'idle' && !r.members.get(b.id)?.intent && roll < 0.2) r.act(b.id, { type: 'intent', text: pick(INTENTS) });
      else if (r.phase !== 'focus' && roll < 0.35) r.act(b.id, { type: 'move', pos: [(Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12] });
      else if (r.phase === 'focus' && roll < 0.06) r.act(b.id, { type: 'thought', text: pick(THOUGHTS) });
      else if (roll < 0.09) r.act(b.id, { type: 'react', emoji: pick(EMOJI) });
      else if (r.phase !== 'focus' && roll < 0.13) r.act(b.id, { type: 'emote', emote: pick(['wave', 'dance', 'cheer', 'water']) });
      else if (r.phase === 'break' && roll < 0.16) r.act(b.id, { type: 'chat', text: pick(CHATS) });
    }
  }

  // Friends answer you, so reactions and nudges feel alive in the demo.
  botsReact(fx) {
    const r = this.room; const me = this.user?.id;
    if (!r || fx.from !== me) return;
    const b = pick(this.bots()); if (!b) return;
    const later = (fn, ms = 900 + Math.random() * 1500) => this.timers.push(setTimeout(() => this.room === r && fn(), ms));
    if (fx.kind === 'react') later(() => r.act(b.id, { type: 'react', emoji: fx.emoji }));
    if (fx.kind === 'emote') later(() => r.act(b.id, { type: 'emote', emote: fx.emote === 'hug' ? 'hug' : 'wave' }));
    if (fx.kind === 'chat') later(() => r.act(b.id, { type: 'chat', text: pick(CHATS) }), 1800);
    if (fx.kind === 'highfive') later(() => r.act(fx.to, { type: 'emote', emote: 'highfive' }), 300);
    if (fx.kind === 'nudge') later(() => { r.act(fx.to, { type: 'chat', text: 'ok ok, back to it 🌱' }); r.act(fx.to, { type: 'nudge', to: me }); }, 2200);
    if (fx.kind === 'cheerAll') for (const x of this.bots()) later(() => r.act(x.id, { type: 'emote', emote: 'cheer' }));
  }
}

function seedGarden(r) {
  r.garden.plants = [];
  const kinds = ['tulip', 'sunflower', 'fern', 'mushroom', 'bush', 'lily', 'sapling'];
  const colors = ['#9fd3c7', '#f6c177', '#e8a0bf', '#f2a65a'];
  for (let i = 0; i < 14; i++) {
    const a = i * 2.39996, rad = 2 + Math.sqrt(i / 14) * 5.6;
    r.garden.plants.push({ id: 'seed' + i, kind: kinds[i % kinds.length], x: +(Math.cos(a) * rad).toFixed(2), z: +(Math.sin(a) * rad).toFixed(2), g: 0.3 + (i % 4) * 0.2, owner: 'bot', color: colors[i % 4], at: Date.now() });
  }
  r.garden.totalMin = 70; r.garden.sessions = 6;
}
