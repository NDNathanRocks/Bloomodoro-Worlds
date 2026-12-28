// Room logic shared by the real server (Node) and the in-browser demo.
// The server is the single source of truth for the timer: it stores an
// absolute `endsAt` time, and every client counts down to that same moment.
// That is what keeps a group in step even when a phone sleeps or a tab lags.

import { xpFor, levelFromXp, checkBadges, newUnlocks, isUnlocked, COSMETICS } from './progression.js';

export const THEMES = ['meadow', 'frost', 'dunes', 'tide'];

export const DEFAULT_SETTINGS = {
  focusMin: 25,
  shortMin: 5,
  longMin: 15,
  roundsBeforeLong: 4,
  autoNext: true,
};

const PLANT_KINDS = ['tulip', 'sunflower', 'fern', 'mushroom', 'bush', 'lily', 'sapling'];

// World pieces that appear as the room's total focus time grows.
export const LANDMARKS = [
  { id: 'bench', at: 25, label: 'A cozy bench' },
  { id: 'lanterns', at: 60, label: 'String lanterns' },
  { id: 'pond', at: 120, label: 'A little pond' },
  { id: 'cabin', at: 240, label: 'A tiny cabin' },
  { id: 'windmill', at: 420, label: 'A windmill' },
  { id: 'bigtree', at: 720, label: 'The great tree' },
];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);

// Keeps only real options, and (when a level is given) only unlocked ones.
export function cleanAvatar(a, level = null, badges = []) {
  if (!a || typeof a !== 'object') a = {};
  const hex = /^#[0-9a-f]{6}$/i;
  const ok = (kind, id) => COSMETICS[kind].some(c => c.id === id) && (level == null || isUnlocked(kind, id, level, badges));
  return {
    color: hex.test(a.color) ? a.color : '#f2a65a',
    accent: hex.test(a.accent) ? a.accent : '#6b4f3a',
    hat: ok('hat', a.hat) ? a.hat : 'leaf',
    extra: ok('extra', a.extra) ? a.extra : 'none',
    pet: ok('pet', a.pet) ? a.pet : 'none',
    shape: ['round', 'tall', 'tiny'].includes(a.shape) ? a.shape : 'round',
    face: ['happy', 'sleepy', 'wink', 'cat'].includes(a.face) ? a.face : 'happy',
  };
}

// A small seeded random so the same room grows the same garden everywhere.
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
function hashStr(str) {
  let h = 2166136261;
  for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

const HOST_ONLY = new Set(['start', 'pause', 'resume', 'skip', 'reset', 'settings', 'theme', 'rename', 'transfer', 'public']);

export class RoomCore {
  constructor({ id, name, theme, now = Date.now, saved = null, hostId = '', isPublic = false, official = null }) {
    this.now = now;
    this.id = id;
    this.name = clean(name, 40) || 'Cozy garden';
    this.theme = THEMES.includes(theme) ? theme : 'meadow';
    this.settings = { ...DEFAULT_SETTINGS };
    this.phase = 'idle'; // idle | focus | break
    this.breakKind = 'short';
    this.endsAt = 0;
    this.pausedLeft = 0; // ms left while paused, 0 when running
    this.round = 1;
    this.startedBy = '';
    this.members = new Map(); // userId -> member
    this.garden = { plants: [], totalMin: 0, sessions: 0 };
    this.version = 0;
    this.listeners = new Set();
    this.hostId = hostId;          // who runs the timer
    this.isPublic = !!isPublic;     // listed in community worlds
    this.official = official;       // { prompt } for built-in community worlds, which run themselves
    this.board = [];                // community board posts
    this.pausedBy = '';
    if (saved) this.load(saved);
    else this.garden.plants = [ // a few sprouts so a new garden isn't bare
      { id: 'start-1', kind: 'tulip', x: 2.4, z: 1.1, g: 0.1, owner: 'garden', color: '#ffb3c7', at: 0 },
      { id: 'start-2', kind: 'fern', x: -2.1, z: 1.9, g: 0.15, owner: 'garden', color: '#8fcf6a', at: 0 },
      { id: 'start-3', kind: 'mushroom', x: 0.6, z: -2.6, g: 0.1, owner: 'garden', color: '#e05a4f', at: 0 },
    ];
  }

  // --- persistence -------------------------------------------------------
  save() {
    return { id: this.id, name: this.name, theme: this.theme, settings: this.settings, garden: this.garden, hostId: this.hostId, isPublic: this.isPublic, official: this.official, board: this.board.slice(0, 40) };
  }
  load(s) {
    this.name = clean(s.name, 40) || this.name;
    if (THEMES.includes(s.theme)) this.theme = s.theme;
    this.settings = { ...DEFAULT_SETTINGS, ...(s.settings || {}) };
    if (s.hostId) this.hostId = s.hostId;
    if (s.isPublic != null) this.isPublic = !!s.isPublic;
    if (s.official) this.official = s.official;
    if (Array.isArray(s.board)) this.board = s.board.slice(0, 40);
    if (s.garden) this.garden = { plants: s.garden.plants || [], totalMin: s.garden.totalMin || 0, sessions: s.garden.sessions || 0 };
  }

  // --- events -----------------------------------------------------------
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(type, data) { for (const fn of this.listeners) fn(type, data); }
  changed() { this.version++; this.emit('state', this.snapshot()); }

  snapshot() {
    return {
      id: this.id, name: this.name, theme: this.theme, settings: this.settings,
      phase: this.phase, breakKind: this.breakKind, endsAt: this.endsAt, pausedLeft: this.pausedLeft,
      round: this.round, startedBy: this.startedBy, version: this.version, serverNow: this.now(),
      hostId: this.hostId, isPublic: this.isPublic, official: this.official, pausedBy: this.pausedBy, board: this.board.slice(0, 30),
      garden: this.garden,
      members: [...this.members.values()].map(m => ({
        id: m.id, name: m.name, avatar: m.avatar, status: m.status, mood: m.mood,
        pos: m.pos, online: m.online, todayMin: m.todayMin || 0, joinedAt: m.joinedAt, level: m.level || 1, intent: m.intent || '',
      })),
    };
  }

  // --- members ----------------------------------------------------------
  join(user) {
    let m = this.members.get(user.id);
    const fresh = !m;
    if (!m) {
      const r = rng(hashStr(user.id + this.id));
      m = { id: user.id, joinedAt: this.now(), pos: [ (r() - 0.5) * 6, (r() - 0.5) * 6 ], mood: '', todayMin: user.todayMin || 0 };
      this.members.set(user.id, m);
    }
    m.name = clean(user.name, 24) || 'Friend';
    m.level = user.level || 1;
    m.badges = user.badges || [];
    m.avatar = cleanAvatar(user.avatar, m.level, m.badges);
    m.online = true;
    m.leftAt = 0;
    m.hidden = false;
    m.status = this.phase === 'focus' && !this.pausedLeft ? 'focusing' : 'here';
    if (!this.hostId && !this.official) this.hostId = m.id;
    if (fresh) this.emit('fx', { kind: 'system', text: `${m.name} joined the garden`, at: this.now() });
    // community worlds keep a round going whenever someone is there
    if (this.official && this.phase === 'idle') { this.startPhase('focus', 'the world'); }
    this.changed();
    return m;
  }

  // Called on disconnect: keep the seat warm for a while so a flaky
  // connection or a phone switching apps doesn't kick anyone out.
  drop(userId) {
    const m = this.members.get(userId);
    if (!m) return;
    m.online = false;
    m.leftAt = this.now();
    this.changed();
  }

  leave(userId) {
    const m = this.members.get(userId);
    if (!m) return;
    this.members.delete(userId);
    this.emit('fx', { kind: 'system', text: `${m.name} left the garden`, at: this.now() });
    this.changed();
  }

  // --- timer --------------------------------------------------------------
  phaseLength(phase = this.phase, kind = this.breakKind) {
    const s = this.settings;
    if (phase === 'focus') return s.focusMin * 60000;
    return (kind === 'long' ? s.longMin : s.shortMin) * 60000;
  }

  timeLeft() {
    if (this.phase === 'idle') return this.phaseLength('focus');
    if (this.pausedLeft) return this.pausedLeft;
    return Math.max(0, this.endsAt - this.now());
  }

  startPhase(phase, by) {
    this.phase = phase;
    this.pausedLeft = 0;
    this.pausedBy = '';
    this.endsAt = this.now() + this.phaseLength();
    this.startedBy = by || '';
    for (const m of this.members.values()) if (m.online) m.status = phase === 'focus' ? 'focusing' : 'break';
  }

  finishFocus() {
    const minutes = this.settings.focusMin;
    const present = [...this.members.values()].filter(m => m.online && m.status !== 'away');
    this.garden.totalMin += minutes * Math.max(1, present.length);
    this.garden.sessions += 1;
    const r = rng(hashStr(this.id) + this.garden.sessions * 7919);
    // every plant grows, and each person present plants a new seedling
    for (const p of this.garden.plants) p.g = Math.min(1, +(p.g + 0.25).toFixed(2));
    for (const m of present) {
      if (this.garden.plants.length >= 60) {
        // garden is full: help the smallest plant instead
        const small = this.garden.plants.reduce((a, b) => (a.g <= b.g ? a : b));
        small.g = Math.min(1, small.g + 0.5);
        continue;
      }
      const ang = r() * Math.PI * 2, rad = 1.6 + Math.sqrt(r()) * 6.2;
      this.garden.plants.push({
        id: `${this.garden.sessions}-${m.id.slice(-4)}-${Math.floor(r() * 1e4)}`,
        kind: PLANT_KINDS[Math.floor(r() * PLANT_KINDS.length)],
        x: +(Math.cos(ang) * rad).toFixed(2), z: +(Math.sin(ang) * rad).toFixed(2),
        g: 0.25, owner: m.id, color: m.avatar.color, at: this.now(),
      });
      m.todayMin = (m.todayMin || 0) + minutes;
    }
    for (const m of present) m.intent = '';
    this.emit('focusDone', { minutes, members: present.map(m => m.id), groupSize: present.length, roomId: this.id });
    this.emit('fx', { kind: 'system', text: `Focus round done. ${present.length > 1 ? `${present.length} of you` : 'You'} grew the garden.`, at: this.now(), chime: 'done' });
  }

  advance(by) {
    if (this.phase === 'focus') {
      this.finishFocus();
      this.breakKind = this.round % this.settings.roundsBeforeLong === 0 ? 'long' : 'short';
      this.startPhase('break', by);
    } else if (this.phase === 'break') {
      this.round += 1;
      if (this.settings.autoNext || this.official) this.startPhase('focus', by);
      else { this.phase = 'idle'; this.endsAt = 0; this.pausedLeft = 0; for (const m of this.members.values()) if (m.online) m.status = 'here'; }
      this.emit('fx', { kind: 'system', text: this.phase === 'focus' ? 'Break over. Back to focus together.' : 'Break over. Start when everyone is ready.', at: this.now(), chime: 'start' });
    }
  }

  tick() {
    const t = this.now();
    let dirty = false;
    // drop people who have been disconnected for more than 3 minutes
    for (const m of [...this.members.values()]) {
      if (!m.online && m.leftAt && t - m.leftAt > 180000) { this.members.delete(m.id); dirty = true; }
    }
    const host = this.members.get(this.hostId);
    if (!this.official && (!host || (!host.online && t - host.leftAt > 60000))) {
      const next = [...this.members.values()].filter(m => m.online).sort((a, b) => a.joinedAt - b.joinedAt)[0];
      if (next && next.id !== this.hostId) {
        const wasSet = !!this.hostId;
        this.hostId = next.id; dirty = true;
        if (wasSet) this.emit('fx', { kind: 'system', text: `${next.name} is now the host`, at: t });
      }
    }
    if (this.official && this.pausedLeft) { this.endsAt = t + this.pausedLeft; this.pausedLeft = 0; dirty = true; }
    if ((this.phase === 'focus' || this.phase === 'break') && !this.pausedLeft && t >= this.endsAt) {
      this.advance('timer');
      dirty = true;
    }
    if (dirty) this.changed();
  }

  canControl(userId) { return !this.official && userId === this.hostId; }

  // --- actions from members -----------------------------------------------
  act(userId, msg = {}) {
    const m = this.members.get(userId);
    if (!m) return;
    const t = this.now();
    if (HOST_ONLY.has(msg.type) && !this.canControl(userId)) {
      this.emit('fx', { kind: 'denied', to: userId, at: t, text: this.official ? 'This community world runs its own timer for everyone.' : `Only the host can change the timer. You can ask ${this.members.get(this.hostId)?.name || 'them'} to pause.` });
      return;
    }
    switch (msg.type) {
      case 'askPause': {
        const h = this.members.get(this.hostId);
        if (h && h.id !== m.id) this.emit('fx', { kind: 'askPause', from: m.id, name: m.name, to: h.id, at: t });
        break;
      }
      case 'transfer': {
        const to = this.members.get(msg.to);
        if (to && to.online && to.id !== m.id) { this.hostId = to.id; this.emit('fx', { kind: 'system', text: `${m.name} made ${to.name} the host`, at: t }); this.changed(); }
        break;
      }
      case 'public':
        this.isPublic = !!msg.value;
        this.emit('fx', { kind: 'system', text: this.isPublic ? `${m.name} opened this world to the community` : `${m.name} made this world private`, at: t });
        this.changed();
        break;
      case 'post': {
        const text = clean(msg.text, 140);
        if (!text || !(this.official || this.isPublic)) break;
        this.board.unshift({ id: `${t.toString(36)}${Math.floor(Math.random() * 1e4)}`, uid: m.id, name: m.name, text, at: t, cheers: [] });
        this.board = this.board.slice(0, 40);
        this.emit('fx', { kind: 'post', from: m.id, name: m.name, text, at: t });
        this.changed();
        break;
      }
      case 'cheerPost': {
        const p = this.board.find(x => x.id === msg.id);
        if (p && !p.cheers.includes(m.id)) { p.cheers.push(m.id); this.changed(); }
        break;
      }
      case 'start':
        if (this.phase === 'idle') { this.startPhase('focus', m.name); this.emit('fx', { kind: 'system', text: `${m.name} started a focus round`, at: t, chime: 'start' }); this.changed(); }
        break;
      case 'pause':
        if (this.phase !== 'idle' && !this.pausedLeft) { this.pausedLeft = Math.max(1000, this.endsAt - t); this.pausedBy = m.name; this.emit('fx', { kind: 'paused', from: m.id, name: m.name, text: `${m.name} paused the timer for everyone`, at: t }); this.changed(); }
        break;
      case 'resume':
        if (this.pausedLeft) { this.endsAt = t + this.pausedLeft; this.pausedLeft = 0; this.pausedBy = ''; this.emit('fx', { kind: 'resumed', from: m.id, name: m.name, text: `${m.name} resumed the timer`, at: t }); this.changed(); }
        break;
      case 'skip':
        if (this.phase !== 'idle') {
          if (this.phase === 'focus') { // skipping focus gives no garden credit
            this.breakKind = 'short'; this.startPhase('break', m.name);
          } else this.advance(m.name);
          this.emit('fx', { kind: 'system', text: `${m.name} skipped ahead`, at: t });
          this.changed();
        }
        break;
      case 'reset':
        this.phase = 'idle'; this.endsAt = 0; this.pausedLeft = 0; this.round = 1;
        for (const x of this.members.values()) if (x.online) x.status = 'here';
        this.emit('fx', { kind: 'system', text: `${m.name} reset the timer`, at: t });
        this.changed();
        break;
      case 'settings': {
        const s = msg.settings || {};
        this.settings = {
          focusMin: clamp(Math.round(+s.focusMin || 25), 1, 120),
          shortMin: clamp(Math.round(+s.shortMin || 5), 1, 60),
          longMin: clamp(Math.round(+s.longMin || 15), 1, 90),
          roundsBeforeLong: clamp(Math.round(+s.roundsBeforeLong || 4), 2, 8),
          autoNext: !!s.autoNext,
        };
        if (this.phase === 'idle') this.endsAt = 0;
        this.emit('fx', { kind: 'system', text: `${m.name} set focus to ${this.settings.focusMin} min, break ${this.settings.shortMin} min`, at: t });
        this.changed();
        break;
      }
      case 'theme':
        if (THEMES.includes(msg.theme) && msg.theme !== this.theme) { this.theme = msg.theme; this.emit('fx', { kind: 'system', text: `${m.name} moved the garden to a new world`, at: t }); this.changed(); }
        break;
      case 'rename':
        this.name = clean(msg.name, 40) || this.name; this.changed();
        break;
      case 'avatar':
        m.avatar = cleanAvatar(msg.avatar, m.level, m.badges); if (msg.name) m.name = clean(msg.name, 24) || m.name; this.changed();
        break;
      case 'mood':
        m.mood = clean(msg.mood, 4); this.changed();
        break;
      case 'away': // tab hidden or back
        m.hidden = !!msg.away;
        if (this.phase === 'focus') { m.status = msg.away ? 'away' : 'focusing'; this.changed(); }
        break;
      case 'move': {
        const p = Array.isArray(msg.pos) ? msg.pos : [0, 0];
        m.pos = [clamp(+p[0] || 0, -9, 9), clamp(+p[1] || 0, -9, 9)];
        this.emit('move', { id: m.id, pos: m.pos });
        break;
      }
      case 'intent':
        m.intent = clean(msg.text, 60); this.changed();
        break;
      case 'highfive': {
        const to = this.members.get(msg.to);
        if (to && to.id !== m.id) this.emit('fx', { kind: 'highfive', from: m.id, to: to.id, name: m.name, toName: to.name, at: t });
        break;
      }
      case 'react':
        this.emit('fx', { kind: 'react', from: m.id, emoji: clean(msg.emoji, 8), at: t });
        break;
      case 'emote':
        if (['wave', 'dance', 'cheer', 'sleep', 'hug', 'water'].includes(msg.emote)) this.emit('fx', { kind: 'emote', from: m.id, emote: msg.emote, at: t });
        break;
      case 'thought':
        this.emit('fx', { kind: 'thought', from: m.id, text: clean(msg.text, 80), at: t });
        break;
      case 'chat': {
        const text = clean(msg.text, 280);
        if (text) this.emit('fx', { kind: 'chat', from: m.id, name: m.name, text, at: t });
        break;
      }
      case 'nudge': {
        const to = this.members.get(msg.to);
        if (to && to.id !== m.id) this.emit('fx', { kind: 'nudge', from: m.id, name: m.name, to: to.id, toName: to.name, at: t });
        break;
      }
      case 'cheerAll':
        this.emit('fx', { kind: 'cheerAll', from: m.id, name: m.name, at: t });
        break;
    }
  }
}

// After a finished round: add minutes and XP, check milestones and unlocks.
export function creditRound(stats, { minutes, groupSize, day, localHour }) {
  const fromLevel = levelFromXp(stats.xp || 0), fromBadges = [...(stats.badges || [])];
  addFocus(stats, minutes, day);
  stats.xp = (stats.xp || 0) + xpFor(minutes, groupSize);
  stats.badges = checkBadges(stats, { groupSize, localHour, todayMin: stats.days[day] || 0, streakDays: streak(stats, day) });
  const toLevel = levelFromXp(stats.xp);
  return { fromLevel, toLevel, newBadges: stats.badges.filter(b => !fromBadges.includes(b)), unlocks: newUnlocks(fromLevel, toLevel, fromBadges, stats.badges) };
}

// Personal stats, kept per person (server store, or this browser in demo mode).
export function emptyStats() { return { totalMin: 0, sessions: 0, days: {}, plants: 0, best: 0, xp: 0, badges: [], goal: 100 }; }
export function addFocus(stats, minutes, dayKey) {
  stats.totalMin += minutes;
  stats.sessions += 1;
  stats.plants += 1;
  stats.days[dayKey] = (stats.days[dayKey] || 0) + minutes;
  const keys = Object.keys(stats.days).sort();
  if (keys.length > 120) for (const k of keys.slice(0, keys.length - 120)) delete stats.days[k];
  stats.best = Math.max(stats.best || 0, streak(stats, dayKey));
  return stats;
}
export function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function streak(stats, today = dayKey()) {
  let n = 0;
  const d = new Date(today + 'T12:00:00');
  if (!stats.days[today]) d.setDate(d.getDate() - 1); // today not started yet doesn't break it
  while (stats.days[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
