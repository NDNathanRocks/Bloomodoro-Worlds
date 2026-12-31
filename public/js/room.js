// Room logic shared by the real server (Node) and the in-browser demo.
// The server is the single source of truth for the timer: it stores an
// absolute `endsAt` time, and every client counts down to that same moment.
// That is what keeps a group in step even when a phone sleeps or a tab lags.

import { LOOT_BY_ID } from './loot.js';
import { openNest } from './eggs.js';
import { xpFor, levelFromXp, checkBadges, newUnlocks, isUnlocked, COSMETICS, PUBLIC_WORLD_LEVEL, TAGS, bumpDaily, claimQuests } from './progression.js';
import { moderate, REACTIONS } from './moderation.js';
import { GAMES, pickGame, MAX_SCORE, dropFour, fourWinner } from './arcade.js';

export const THEMES = ['meadow', 'frost', 'dunes', 'tide', 'neon', 'reef', 'arcane', 'ember', 'beat', 'gym', 'dragon', 'drive'];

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
// The first n characters, never ending in half an emoji.
export const cut = (s, n) => String(s ?? '').slice(0, n).replace(/[\ud800-\udbff]$/, '');
const clean = (s, n) => cut(String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').trim(), n);

// Keeps only real options, and (when a level is given) only unlocked ones.
export function cleanAvatar(a, level = null, badges = [], own = null) {
  if (!a || typeof a !== 'object') a = {};
  const hex = /^#[0-9a-f]{6}$/i;
  // A pet has to be hatched. The chick is everyone's.
  const pet = id => COSMETICS.pet.some(c => c.id === id) && (own == null || id === 'chick' || own.includes(id));
  const ok = (kind, id) => COSMETICS[kind].some(c => c.id === id) && (level == null || isUnlocked(kind, id, level, badges));
  return {
    color: hex.test(a.color) ? a.color : '#f2a65a',
    accent: hex.test(a.accent) ? a.accent : '#6b4f3a',
    hat: ok('hat', a.hat) ? a.hat : 'leaf',
    extra: ok('extra', a.extra) ? a.extra : 'none',
    pet: pet(a.pet) ? a.pet : 'none',
    shape: ['round', 'tall', 'tiny', 'chonky', 'bear', 'kitty', 'bunbun', 'dino', 'dragon', 'sprout'].includes(a.shape) ? a.shape : 'round',
    face: ['happy', 'sleepy', 'wink', 'cat'].includes(a.face) ? a.face : 'happy',
    aura: LOOT_BY_ID[a.aura]?.kind === 'aura' && (own == null || own.includes(a.aura)) ? a.aura : 'none',
    trail: LOOT_BY_ID[a.trail]?.kind === 'trail' && (own == null || own.includes(a.trail)) ? a.trail : 'none',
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

function mulberryLite(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const EMOTES = ['wave', 'dance', 'cheer', 'sleep', 'hug', 'water'];
export const STRICT_GRACE = 30000; // strict mode: the longest you can be away in one go
const MIND_CHANGE = 60000; // how long into a round you can still switch strict mode on or off for it
const BACK_SOON = 180000; // leave a world and come back within this, and the round goes on for you
export const WEEK_GOALS = [60, 150, 300, 600, 1200];
// Weeks start on Monday (the first day of 1970 was a Thursday).
export const weekKey = t => new Date((Math.floor((t / 86400000 - 4) / 7) * 7 + 4) * 86400000).toISOString().slice(0, 10);
export function weekOf(garden, t) {
  const w = garden.week, k = weekKey(t);
  return w?.k === k ? w : { k, min: 0, goal: w?.goal || 300, hit: false, won: w?.won || 0 };
}
// Someone kept a strict promise: their wilted plants stand up again. Returns how many.
export function reviveIn(garden, id) {
  const mine = (garden?.plants || []).filter(p => p.wilted && p.owner === id);
  for (const p of mine) { delete p.wilted; p.g = Math.max(p.g, 0.5); }
  return mine.length;
}
const HOST_ONLY = new Set(['weekGoal', 'start', 'pause', 'resume', 'skip', 'reset', 'settings', 'theme', 'rename', 'transfer', 'public', 'kick', 'ban', 'unban', 'lock']);
export const MAX_MEMBERS = 16, MAX_MEMBERS_OPEN = 40;
const REPORTS_TO_REMOVE = 3, REPORT_WINDOW = 30 * 60000, REMOVE_FOR = 60 * 60000;

// The same for a saved world: their name, posts and look go, the plants stay for everyone else.
export function forgetPerson(d, id) {
  const { [id]: _, ...bans } = d.bans || {};
  return { ...d, bans, hostId: d.hostId === id ? '' : d.hostId, allow: (d.allow || []).filter(x => x !== id), people: (d.people || []).filter(p => p.id !== id),
    timer: d.timer && { ...d.timer, startedBy: '', pausedBy: '' },
    board: (d.board || []).filter(p => p.uid !== id).map(p => ({ ...p, cheers: (p.cheers || []).filter(x => x !== id), reports: (p.reports || []).filter(x => x !== id) })),
    garden: d.garden && { ...d.garden, plants: (d.garden.plants || []).filter(p => !(p.wilted && p.owner === id)).map(p => p.owner === id ? { ...p, id: p.id.replace(id.slice(-4), 'gone'), owner: 'garden' } : p) } };
}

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
    this.gone = new Map();    // who left the world during this round, so leaving is no way out of a strict one
    this.roundMin = 0;        // how long the running focus round is, whatever the settings say by now
    this.garden = { plants: [], totalMin: 0, sessions: 0 };
    this.version = 0;
    this.listeners = new Set();
    this.hostId = hostId;          // who runs the timer
    this.isPublic = !!isPublic;     // listed in community worlds
    this.official = official;       // { prompt } for built-in community worlds, which run themselves
    this.board = [];                // community board posts
    this.pausedBy = '';
    this.bans = {};                 // userId -> until (ms), Infinity-like 0 means for good
    this.locked = false;            // host closed the door: only people already here can come back
    this.allow = [];                // who may rejoin a locked world
    this.reports = {};              // reported userId -> [{by, at}]
    this.arcade = null;             // the break-time game being played, if any
    this.nextGameAt = 0;
    if (saved) this.load(saved);
    else this.garden.plants = [ // a few sprouts so a new garden isn't bare
      { id: 'start-1', kind: 'tulip', x: 2.4, z: 1.1, g: 0.1, owner: 'garden', color: '#ffb3c7', at: 0 },
      { id: 'start-2', kind: 'fern', x: -2.1, z: 1.9, g: 0.15, owner: 'garden', color: '#8fcf6a', at: 0 },
      { id: 'start-3', kind: 'mushroom', x: 0.6, z: -2.6, g: 0.1, owner: 'garden', color: '#e05a4f', at: 0 },
    ];
  }

  // --- persistence -------------------------------------------------------
  save() {
    return {
      id: this.id, name: this.name, theme: this.theme, settings: this.settings, garden: this.garden, hostId: this.hostId, isPublic: this.isPublic, official: this.official, board: this.board.slice(0, 40), bans: this.bans, locked: this.locked, allow: this.allow.slice(-60),
      // the running round, so a server restart doesn't wipe a round in progress
      timer: { phase: this.phase, breakKind: this.breakKind, endsAt: this.endsAt, pausedLeft: this.pausedLeft, pausedBy: this.pausedBy, round: this.round, startedBy: this.startedBy, roundMin: this.roundMin, savedAt: this.now() },
      people: [...this.members.values()].slice(0, 40).map(m => ({ id: m.id, name: m.name, avatar: m.avatar, joinedAt: m.joinedAt, pos: m.pos, todayMin: m.todayMin || 0, level: m.level || 1, strict: !!m.strict, tag: m.tag || '', intent: m.intent || '', inRoundSince: m.inRoundSince || 0, vow: !!m.vow, broke: !!m.broke, hidden: !!m.hidden, phoneLocked: !!m.phoneLocked, awayMs: m.awayMs || 0, awaySince: m.awaySince || 0, tz: Number.isFinite(m.tz) ? m.tz : undefined, pic: m.pic || null, picture: m.picture || '', about: m.about || '' })),
    };
  }
  load(s) {
    this.name = clean(s.name, 40) || this.name;
    if (THEMES.includes(s.theme)) this.theme = s.theme;
    this.settings = { ...DEFAULT_SETTINGS, ...(s.settings || {}) };
    if (s.hostId) this.hostId = s.hostId;
    if (s.isPublic != null) this.isPublic = !!s.isPublic;
    if (s.official) this.official = s.official;
    if (Array.isArray(s.board)) this.board = s.board.slice(0, 40);
    if (s.bans && typeof s.bans === 'object') this.bans = s.bans;
    this.locked = !!s.locked; this.allow = Array.isArray(s.allow) ? s.allow : [];
    if (s.garden) this.garden = { plants: s.garden.plants || [], totalMin: s.garden.totalMin || 0, sessions: s.garden.sessions || 0, ...(s.garden.week ? { week: s.garden.week } : {}) };
    const tm = s.timer, t = this.now();
    // pick the round back up if the server was only gone for a little while
    // A focus round that ran out while the server was asleep still counts, so it is
    // picked back up and credited on the next tick, even hours later.
    if (tm && (tm.phase === 'focus' || tm.phase === 'break') && (tm.pausedLeft || tm.endsAt > t - 10 * 60000 || (tm.phase === 'focus' && tm.endsAt > t - 12 * 3600000 && (+tm.savedAt || 0) >= tm.endsAt - this.settings.focusMin * 30000))) {
      Object.assign(this, { phase: tm.phase, breakKind: tm.breakKind === 'long' ? 'long' : 'short', endsAt: +tm.endsAt || 0, pausedLeft: +tm.pausedLeft || 0, pausedBy: String(tm.pausedBy || ''), round: Math.max(1, +tm.round || 1), startedBy: String(tm.startedBy || ''), roundMin: +tm.roundMin || 0 });
      if (this.official && this.pausedLeft) { this.endsAt = t + this.pausedLeft; this.pausedLeft = 0; }
      for (const p of Array.isArray(s.people) ? s.people.slice(0, 40) : []) {
        if (!p?.id || this.members.has(p.id)) continue;
        // seats are kept warm: they come back online when their app reconnects
        // Only someone who had left before the server stopped is still "away" for that time.
        this.members.set(p.id, { ...p, online: false, leftAt: t, awaySince: (p.hidden && p.awaySince) || t, status: 'here', blocked: new Set() });
      }
    } else if (tm?.round) this.round = Math.max(1, +tm.round || 1);
  }

  // --- events -----------------------------------------------------------
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(type, data) { for (const fn of this.listeners) fn(type, data); }
  changed() { this.version++; this.emit('state', this.snapshot()); }

  snapshot() {
    return {
      id: this.id, name: this.name, theme: this.theme, settings: this.settings,
      phase: this.phase, breakKind: this.breakKind, endsAt: this.endsAt, pausedLeft: this.pausedLeft,
      roundMin: this.phase === 'focus' ? this.roundMin || this.settings.focusMin : 0, round: this.round, startedBy: this.startedBy, version: this.version, serverNow: this.now(),
      hostId: this.hostId, isPublic: this.isPublic, official: this.official, pausedBy: this.pausedBy, locked: this.locked,
      banned: Object.keys(this.bans).filter(id => this.isBanned(id)).slice(0, 30).map(id => ({ id, name: this.banNames?.[id] || 'Someone' })), board: this.board.filter(p => !p.hidden).slice(0, 30).map(({ reports, ...p }) => p),
      garden: { ...this.garden, week: weekOf(this.garden, this.now()) },
      arcade: { game: this.arcade, players: [...this.members.values()].filter(m => m.online && m.arcade).map(m => m.id) },
      members: [...this.members.values()].map(m => ({
        id: m.id, name: m.name, avatar: m.avatar, status: m.status, mood: m.mood,
        pos: m.pos, online: m.online, todayMin: m.todayMin || 0, joinedAt: m.joinedAt, level: m.level || 1, intent: m.intent || '', strict: !!m.strict, vow: !!m.vow, broke: !!m.broke, phoneLocked: !!m.phoneLocked, tag: m.tag || '', pic: m.pic || null, picture: m.picture || '', about: m.about || '',
      })),
    };
  }

  // --- members ----------------------------------------------------------
  isBanned(id) { const u = this.bans[id]; if (u == null) return false; if (u === 0 || u > this.now()) return true; delete this.bans[id]; return false; }
  open() { return !!(this.official || this.isPublic); }
  // Why someone can't come in, or '' if they can.
  canJoin(id) {
    if (this.isBanned(id)) return 'You can’t join this world.';
    if (this.members.get(id)?.online || this.members.has(id)) return '';
    if (this.locked && id !== this.hostId && !this.allow.includes(id)) return 'The host has locked this world, so new people can’t join right now.';
    const online = [...this.members.values()].filter(m => m.online).length;
    if (online >= (this.open() ? MAX_MEMBERS_OPEN : MAX_MEMBERS)) return 'This world is full right now. Try again in a bit.';
    return '';
  }
  remove(id, why) {
    const m = this.members.get(id); if (!m) return;
    this.members.delete(id); this.gone.delete(id);
    this.allow = this.allow.filter(x => x !== id);
    this.emit('kick', { id, text: why });
    this.emit('fx', { kind: 'system', text: `${m.name} was removed from the world`, at: this.now() });
    if (this.hostId === id && !this.official) this.hostId = '';
    this.changed();
  }
  join(user) {
    if (this.canJoin(user.id)) return null;
    let m = this.members.get(user.id);
    const fresh = !m, t = this.now();
    const left = this.gone.get(user.id); this.gone.delete(user.id);
    if (!m && left && this.phase === 'focus' && (left.vow || left.broke || t - left.leftAt < BACK_SOON)) this.members.set(user.id, m = left);
    if (!m) {
      const r = rng(hashStr(user.id + this.id));
      m = { id: user.id, joinedAt: this.now(), pos: [ (r() - 0.5) * 6, (r() - 0.5) * 6 ], mood: '', todayMin: user.todayMin || 0 };
      this.members.set(user.id, m);
    }
    m.name = clean(user.name, 24) || 'Friend';
    m.level = user.level || 1;
    m.badges = user.badges || [];
    m.owned = Array.isArray(user.owned) ? user.owned : [];
    m.avatar = cleanAvatar(user.avatar, m.level, m.badges, m.owned);
    m.online = true;
    m.leftAt = 0;
    m.newbie = !!user.newbie;
    m.pic = user.pic || null; m.picture = user.picture || ''; m.about = clean(user.about, 60);
    m.blocked = new Set(Array.isArray(user.blocked) ? user.blocked.slice(0, 300) : []);
    if (!this.allow.includes(m.id)) this.allow.push(m.id);
    if (user.strict != null) m.strict = !!user.strict;
    m.status = this.phase === 'focus' && !this.pausedLeft ? 'focusing' : 'here';
    // The connection dropping is not the same as leaving: the app says if it was open all along.
    this.back(m, t, { stayed: (user.stayed && !m.hidden) || user.locked });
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
    if (!m.awaySince) m.awaySince = m.leftAt;
    this.changed();
  }

  leave(userId) {
    const m = this.members.get(userId);
    if (!m) return;
    this.members.delete(userId);
    const t = this.now();
    if (this.phase === 'focus' && m.inRoundSince) this.gone.set(userId, { ...m, online: false, hidden: true, leftAt: t, awaySince: m.awaySince || t, phoneLocked: false });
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
    this.roundMin = phase === 'focus' ? this.settings.focusMin : 0;
    this.gone.clear();
    const t = this.now();
    for (const m of this.members.values()) {
      if (m.online) m.status = phase === 'focus' ? 'focusing' : 'break';
      this.clean(m); m.awaySince = m.hidden || !m.online ? t : 0;
      // Someone in strict mode who isn't looking hasn't promised anything yet. Their round begins when they're back.
      if (phase === 'focus' && m.online && !(m.strict && m.hidden)) this.begin(m, t);
    }
  }

  // --- strict mode --------------------------------------------------------
  // A promise (`vow`) is made as your round begins. Being out of the app for more than
  // 30 seconds in one go breaks it (`broke`), at that moment. A locked phone is fine: it
  // isn't being used. A pause stops this clock too, and so does the end of the round.
  clean(m) { Object.assign(m, { awayMs: 0, awaySince: 0, vow: false, broke: false, phoneLocked: false, inRoundSince: 0 }); }
  begin(m, t) { m.inRoundSince = t; m.vow = !!m.strict; }
  everyone() { return [...this.members.values(), ...this.gone.values()]; }
  // the longest single stretch away this round
  awayFor(m, t = this.now()) {
    if (this.phase === 'focus' && !this.pausedLeft) t = Math.min(t, this.endsAt);
    return Math.max(m.awayMs || 0, m.awaySince && !m.phoneLocked && !this.pausedLeft ? t - m.awaySince : 0);
  }
  back(m, t, { stayed = false } = {}) {
    if (!stayed) m.awayMs = this.awayFor(m, t);
    m.awaySince = 0; m.hidden = false; m.phoneLocked = false;
    if (this.phase !== 'focus') return;
    if (!m.inRoundSince) this.begin(m, t); else this.checkVow(m, t);
  }
  // One wilted plant each, however many rounds were left.
  wilt(m, t) {
    const plants = this.garden.plants;
    if (plants.some(p => p.wilted && p.owner === m.id)) return false;
    const r = rng(hashStr(this.id + m.id) + this.garden.sessions * 104729 + this.round), ang = r() * Math.PI * 2, rad = 2.4 + Math.sqrt(r()) * 3.4;
    plants.push({ id: `w${t.toString(36)}-${m.id.slice(-4)}`, kind: 'tulip', x: +(Math.cos(ang) * rad).toFixed(2), z: +(Math.sin(ang) * rad).toFixed(2), g: 0.6, owner: m.id, color: m.avatar?.color || '#f2a65a', at: t, wilted: true });
    return true;
  }
  checkVow(m, t) {
    if (!m.vow || m.broke || !m.inRoundSince || this.awayFor(m, t) <= STRICT_GRACE) return false;
    m.broke = true;
    this.wilt(m, t);
    this.emit('fx', { kind: 'wilted', to: m.id, secs: Math.round(this.awayFor(m, t) / 1000), at: t });
    this.emit('broke', { id: m.id, at: t });
    return true;
  }
  // The iPhone says it was locked just after the app was left.
  phoneLocked(id) {
    const m = this.members.get(id), t = this.now();
    if (!m || !m.awaySince || this.checkVow(m, t)) return;
    m.awayMs = this.awayFor(m, t); m.awaySince = 0; m.phoneLocked = true;
    this.changed();
  }

  // A finished round: every plant grows, and each person plants a new one.
  grow(present, minutes, at = this.now()) {
    const w = this.garden.week = { ...weekOf(this.garden, this.now()) };
    if (weekKey(at) === w.k) w.min += minutes * present.length;
    if (!w.hit && w.min >= w.goal) { w.hit = true; w.won++; if (!this.official) this.emit('fx', { kind: 'weekGoal', goal: w.goal, won: w.won, at: this.now() }); }
    this.garden.totalMin += minutes * present.length;
    this.garden.sessions += 1;
    const r = rng(hashStr(this.id) + this.garden.sessions * 7919);
    // every plant grows, and each person present plants a new seedling
    for (const p of this.garden.plants) if (!p.wilted) p.g = Math.min(1, +(p.g + 0.25).toFixed(2));
    for (const m of present) {
      if (this.garden.plants.filter(p => !p.wilted).length >= 60) {
        // garden is full: help the smallest plant instead
        const small = this.garden.plants.filter(p => !p.wilted).reduce((a, b) => (a.g <= b.g ? a : b));
        small.g = Math.min(1, small.g + 0.5);
        continue;
      }
      const ang = r() * Math.PI * 2, rad = 2.1 + Math.sqrt(r()) * 5.8;
      this.garden.plants.push({
        id: `${this.garden.sessions}-${m.id.slice(-4)}-${Math.floor(r() * 1e4)}`,
        kind: PLANT_KINDS[Math.floor(r() * PLANT_KINDS.length)],
        x: +(Math.cos(ang) * rad).toFixed(2), z: +(Math.sin(ang) * rad).toFixed(2),
        g: 0.25, owner: m.id, color: m.avatar?.color || m.color || '#f2a65a', at: this.now(),
      });
    }
  }

  // Someone deleted their account: nothing of theirs stays behind.
  forget(id) {
    this.members.delete(id); this.gone.delete(id);
    const d = forgetPerson(this.save(), id);
    this.board = d.board; this.garden = d.garden; this.allow = d.allow; this.bans = d.bans; this.hostId = d.hostId;
    delete this.reports[id]; if (this.banNames) delete this.banNames[id];
    if (this.arcade?.players.includes(id)) this.arcade = null;
  }

  finishFocus() {
    const minutes = this.roundMin || this.settings.focusMin;
    const t = this.now();
    for (const m of this.everyone()) this.checkVow(m, t);
    // Everyone who was part of this round counts, even if their phone locked or they
    // stepped away (gentle and steady focus). Joining for the last few minutes doesn't,
    // and neither does a broken strict promise.
    const len = minutes * 60000;
    const present = [...this.members.values()].filter(m => !m.broke && m.inRoundSince && t - m.inRoundSince >= Math.min(len * 0.5, len - 60000));
    if (!present.length) { this.emit('fx', { kind: 'system', text: 'The round ended with nobody here, so the garden waited.', at: t }); return; }
    this.grow(present, minutes);
    for (const m of present) if (m.vow) reviveIn(this.garden, m.id);
    for (const m of present) m.todayMin = (m.todayMin || 0) + minutes;
    for (const m of present) m.intent = '';
    for (const m of this.members.values()) m.inRoundSince = 0;
    this.emit('focusDone', { minutes, members: present.map(m => m.id), groupSize: present.length, roomId: this.id, strict: present.filter(m => m.vow).map(m => m.id), tags: Object.fromEntries(present.map(m => [m.id, m.tag || ''])) });
    this.emit('fx', { kind: 'system', text: `Focus round done. ${present.length > 1 ? `${present.length} of you` : 'You'} grew the garden.`, at: this.now(), chime: 'done' });
  }

  advance(by) {
    if (this.phase === 'focus') {
      const late = this.now() - this.endsAt > this.settings.shortMin * 60000 && !this.pausedLeft;
      this.finishFocus();
      if (late) { // the round ended long ago (the server was asleep): count it, but skip the stale break
        this.round += 1; this.phase = 'idle'; this.endsAt = 0; this.pausedLeft = 0; this.pausedBy = '';
        for (const m of this.members.values()) if (m.online) m.status = 'here';
        this.emit('fx', { kind: 'system', text: 'That round finished while everyone was away. It still counts.', at: this.now() });
        return;
      }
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
      const holding = this.phase === 'focus' && m.inRoundSince && t - m.leftAt < 3 * 3600000; // their phone may just be locked
      if (!m.online && m.leftAt && t - m.leftAt > 180000 && !holding) { this.members.delete(m.id); dirty = true; }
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
    if (this.phase === 'focus' && !this.pausedLeft) for (const m of this.everyone()) if (m.hidden && this.checkVow(m, t)) dirty = true;
    if ((this.phase === 'focus' || this.phase === 'break') && !this.pausedLeft && t >= this.endsAt) {
      this.advance('timer');
      dirty = true;
    }
    if (this.arcadeTick(t)) dirty = true;
    if (dirty) this.changed();
  }

  // --- break-time arcade --------------------------------------------------
  arcadeTick(t) {
    const g = this.arcade;
    if (this.phase !== 'break' || this.pausedLeft) { if (g) { this.arcade = null; return true; } return false; }
    if (g && !g.results) {
      if (g.kind === 'four' && !g.win && t > g.turnEnds) { // out of time: drop in a random column
        const cols = [0, 1, 2, 3, 4, 5, 6].filter(c => !g.board[c]); if (cols.length) this.fourMove(g, g.turn, cols[Math.floor(Math.random() * cols.length)], t); return true;
      }
      const allDone = g.kind !== 'four' && g.players.every(id => g.final[id] || !this.members.get(id)?.online);
      if (t >= g.endsAt + 1500 || allDone) { this.finishGame(g, t); return true; }
      return false;
    }
    if (g?.results) { if (t >= g.until) { this.arcade = null; return true; } return false; }
    const players = [...this.members.values()].filter(m => m.online && m.arcade);
    if (!players.length || t < this.nextGameAt) return false;
    const seed = Math.floor(Math.random() * 2 ** 31), rng = mulberryLite(seed);
    const kind = pickGame(rng, { theme: this.theme, players: players.length, msLeft: this.endsAt - t });
    if (!kind) return false;
    const ids = (GAMES[kind].duel ? players.sort(() => Math.random() - 0.5).slice(0, 2) : players).map(m => m.id);
    const startsAt = t + 5000;
    this.arcade = { id: `${this.round}-${seed % 100000}`, kind, seed, players: ids, names: Object.fromEntries(ids.map(id => [id, this.members.get(id).name])), startsAt, endsAt: startsAt + GAMES[kind].dur, scores: {}, final: {} };
    if (kind === 'four') Object.assign(this.arcade, { board: Array(42).fill(0), turn: ids[0], turnEnds: startsAt + 15000 });
    this.emit('fx', { kind: 'system', text: `Break game: ${GAMES[kind].label}. ${ids.length > 1 ? `${ids.length} playing.` : ''}`, at: t });
    return true;
  }
  fourMove(g, who, col, t) {
    if (g.win || who !== g.turn || t < g.startsAt) return false;
    const at = dropFour(g.board, col, g.players.indexOf(who) + 1); if (at < 0) return false;
    const w = fourWinner(g.board);
    if (w) { g.win = w.cells; g.winner = w.who ? g.players[w.who - 1] : ''; g.scores = Object.fromEntries(g.players.map(id => [id, id === g.winner ? 1 : 0])); this.finishGame(g, t); }
    else { g.turn = g.players.find(id => id !== who); g.turnEnds = t + 15000; }
    return true;
  }
  finishGame(g, t) {
    const ranked = g.players.map(id => ({ id, name: g.names[id], score: g.scores[id] || 0 })).sort((a, b) => b.score - a.score);
    g.results = { ranked, team: ranked.reduce((a, r) => a + r.score, 0), winner: g.kind === 'four' ? (g.winner || '') : (ranked.length > 1 && ranked[0].score > ranked[1].score ? ranked[0].id : '') };
    g.until = t + 9000; this.nextGameAt = g.until + 1500;
    this.emit('arcadeDone', { players: g.players, winner: g.results.winner, kind: g.kind });
  }

  canControl(userId) { return !this.official && userId === this.hostId; }

  // Every message passes through here: kindness filter, flood control, and a
  // short time-out for anyone who keeps posting hateful things.
  speak(m, text, where, t) {
    const deny = reason => { if (reason) this.emit('fx', { kind: 'denied', to: m.id, at: t, text: reason }); return null; };
    if (m.mutedUntil > t) return deny(`You can send messages again in ${Math.ceil((m.mutedUntil - t) / 60000)} min.`);
    const r = moderate(text, { where, open: !!(this.official || this.isPublic) });
    if (!r.ok) {
      if (r.severe) {
        m.strikes = (m.strikes || []).filter(x => t - x < 10 * 60000).concat(t);
        if (m.strikes.length >= 3) { m.mutedUntil = t + 10 * 60000; m.strikes = []; return deny('You’ve been paused from chatting for 10 minutes. Please keep this space kind.'); }
      }
      return deny(r.reason);
    }
    if (where === 'chat' || where === 'board') {
      m.sent = (m.sent || []).filter(x => t - x < 15000);
      const slow = m.newbie && this.open();
      if (slow && where === 'board') return deny('New players can post on the board once they reach level 2. Finish a round first.');
      const cap = where === 'board' ? 2 : slow ? 2 : 6;
      if (m.sent.length >= cap) return deny('Slow down a little. You can send more in a few seconds.');
      const key = r.text.toLowerCase();
      if (m.lastText === key && t - (m.lastTextAt || 0) < 60000) return deny('You just sent that.');
      m.sent.push(t); m.lastText = key; m.lastTextAt = t;
      m.said = [...(m.said || []), r.text].slice(-10); // only in memory, and only looked at if someone reports them
    }
    return r.text;
  }

  // one gesture per target per window, so nobody can be pinged over and over
  cool(m, key, ms) { const t = this.now(); m.cools = m.cools || {}; if (t - (m.cools[key] || 0) < ms) return false; m.cools[key] = t; return true; }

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
        if (h && h.id !== m.id && !h.blocked?.has(m.id) && this.cool(m, 'askPause', 30000)) this.emit('fx', { kind: 'askPause', from: m.id, name: m.name, to: h.id, at: t });
        break;
      }
      case 'transfer': {
        const to = this.members.get(msg.to);
        if (to && to.online && to.id !== m.id) { this.hostId = to.id; this.emit('fx', { kind: 'system', text: `${m.name} made ${to.name} the host`, at: t }); this.changed(); }
        break;
      }
      case 'public':
        if (msg.value && (m.level || 1) < PUBLIC_WORLD_LEVEL) { this.emit('fx', { kind: 'denied', to: m.id, at: t, text: `Listing a world for everyone opens at level ${PUBLIC_WORLD_LEVEL}.` }); break; }
        this.isPublic = !!msg.value;
        this.emit('fx', { kind: 'system', text: this.isPublic ? `${m.name} opened this world to the community` : `${m.name} made this world private`, at: t });
        this.changed();
        break;
      case 'post': {
        if (!(this.official || this.isPublic)) break;
        const text = this.speak(m, clean(msg.text, 140), 'board', t);
        if (!text) break;
        this.board.unshift({ id: `${t.toString(36)}${Math.floor(Math.random() * 1e4)}`, uid: m.id, name: m.name, text, at: t, cheers: [], reports: [] });
        this.board = this.board.slice(0, 40);
        this.emit('fx', { kind: 'post', from: m.id, name: m.name, text, at: t });
        this.changed();
        break;
      }
      case 'reportPost': {
        const p = this.board.find(x => x.id === msg.id);
        if (!p || p.uid === m.id) break;
        p.reports = [...new Set([...(p.reports || []), m.id])];
        // three reports, or the host, takes a post down
        if (p.reports.length >= 3 || m.id === this.hostId) { p.hidden = true; this.changed(); }
        this.emit('fx', { kind: 'denied', to: m.id, at: t, text: 'Thanks for telling us. It’s hidden for you, and we’ll take a look.' });
        break;
      }
      case 'deletePost': {
        const p = this.board.find(x => x.id === msg.id);
        if (p && (p.uid === m.id || m.id === this.hostId)) { this.board = this.board.filter(x => x !== p); this.changed(); }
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
        if (this.phase !== 'idle' && !this.pausedLeft) { for (const x of this.everyone()) { x.awayMs = this.awayFor(x, t); x.awaySince = 0; } this.pausedLeft = Math.max(1000, this.endsAt - t); this.pausedBy = m.name; this.emit('fx', { kind: 'paused', from: m.id, name: m.name, text: `${m.name} paused the timer for everyone`, at: t }); this.changed(); }
        break;
      case 'resume':
        if (this.pausedLeft) { this.endsAt = t + this.pausedLeft; this.pausedLeft = 0; this.pausedBy = ''; for (const x of this.everyone()) x.awaySince = x.hidden || !x.online ? t : 0; this.emit('fx', { kind: 'resumed', from: m.id, name: m.name, text: `${m.name} resumed the timer`, at: t }); this.changed(); }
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
        this.phase = 'idle'; this.endsAt = 0; this.pausedLeft = 0; this.pausedBy = ''; this.round = 1; this.breakKind = 'short'; this.arcade = null; this.roundMin = 0; this.gone.clear();
        for (const x of this.members.values()) { this.clean(x); if (x.online) x.status = 'here'; }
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
      case 'rename': {
        const n = this.speak(m, clean(msg.name, 40), 'world', t);
        if (n) { this.name = n; this.changed(); }
        break;
      }
      case 'avatar':
        m.avatar = cleanAvatar(msg.avatar, m.level, m.badges, m.owned || []);
        if (msg.name && clean(msg.name, 24) !== m.name) { const n = this.speak(m, clean(msg.name, 24), 'name', t); if (n) m.name = n; }
        this.changed();
        break;
      case 'strict':
        m.strict = !!msg.on;
        if (this.phase === 'focus' && !m.broke && m.inRoundSince && t - m.inRoundSince <= MIND_CHANGE) m.vow = m.strict;
        this.changed();
        break;
      case 'weekGoal':
        if (WEEK_GOALS.includes(msg.min) && !this.official) { const w = this.garden.week = { ...weekOf(this.garden, t), goal: msg.min }; w.hit = w.min >= w.goal; this.changed(); }
        break;
      case 'tag':
        m.tag = TAGS.some(x => x.id === msg.tag) ? msg.tag : ''; this.changed();
        break;
      case 'mood':
        m.mood = clean(msg.mood, 4); this.changed();
        break;
      case 'away': // tab hidden or back
        if (!msg.away) this.back(m, t, { stayed: !!msg.locked });
        else if (!m.hidden) { m.hidden = true; m.awaySince = t; }
        if (this.phase === 'focus') { m.status = msg.away ? 'away' : 'focusing'; this.changed(); }
        break;
      case 'move': {
        const p = Array.isArray(msg.pos) ? msg.pos : [0, 0];
        m.pos = [clamp(+p[0] || 0, -9, 9), clamp(+p[1] || 0, -9, 9)];
        this.emit('move', { id: m.id, pos: m.pos });
        break;
      }
      case 'intent': {
        const raw = clean(msg.text, 60);
        m.intent = raw ? (this.speak(m, raw, 'intent', t) || '') : ''; this.changed();
        break;
      }
      case 'kick': case 'ban': {
        const to = this.members.get(msg.to);
        if (!to || to.id === m.id) break;
        this.banNames = { ...(this.banNames || {}), [to.id]: to.name };
        this.bans[to.id] = msg.type === 'ban' ? 0 : t + 10 * 60000;
        this.remove(to.id, msg.type === 'ban' ? 'The host removed you from this world.' : 'The host asked you to leave this world for now.');
        break;
      }
      case 'unban': delete this.bans[msg.to]; this.changed(); break;
      case 'lock': this.locked = !!msg.on; this.emit('fx', { kind: 'system', text: this.locked ? 'The host locked the world. Only people who’ve been here can join.' : 'The world is open to anyone with the link again.', at: t }); this.changed(); break;
      case 'report': {
        const to = this.members.get(msg.to);
        if (!to || to.id === m.id) break;
        const list = (this.reports[to.id] || []).filter(r => t - r.at < REPORT_WINDOW && r.by !== m.id);
        list.push({ by: m.id, at: t, why: clean(msg.why, 40) });
        this.reports[to.id] = list;
        m.blocked = m.blocked || new Set(); m.blocked.add(to.id);
        this.emit('fx', { kind: 'reported', to: m.id, name: to.name, at: t });
        if (this.hostId && this.hostId !== to.id && !this.official) this.emit('fx', { kind: 'reportHost', to: this.hostId, name: to.name, uid: to.id, count: list.length, at: t });
        // several different people reporting the same person removes them for an hour
        const need = this.open() ? REPORTS_TO_REMOVE : 2;
        if (list.length >= need && to.id !== this.hostId) { this.bans[to.id] = t + REMOVE_FOR; this.banNames = { ...(this.banNames || {}), [to.id]: to.name }; delete this.reports[to.id]; this.remove(to.id, 'A few people reported you, so you’ve been removed from this world for an hour.'); }
        break;
      }
      case 'arcade': m.arcade = !!msg.on; this.changed(); break;
      case 'gscore': {
        const g = this.arcade;
        if (!g || g.results || g.id !== msg.gid || !g.players.includes(m.id) || t < g.startsAt) break;
        const v = Math.max(0, Math.min(MAX_SCORE[g.kind] ?? 0, Math.round(+msg.score || 0)));
        if (g.final[m.id]) break;
        g.scores[m.id] = v; if (msg.final) g.final[m.id] = true;
        this.emit('fx', { kind: 'gscore', gid: g.id, from: m.id, score: v, at: t });
        break;
      }
      case 'g4': { const g = this.arcade; if (g && g.kind === 'four' && g.id === msg.gid && this.fourMove(g, m.id, Math.max(0, Math.min(6, +msg.col | 0)), t)) this.changed(); break; }
      case 'block': { m.blocked = m.blocked || new Set(); msg.on ? m.blocked.add(String(msg.to)) : m.blocked.delete(String(msg.to)); break; }
      case 'highfive': {
        const to = this.members.get(msg.to);
        if (to && to.id !== m.id && !to.blocked?.has(m.id) && this.cool(m, 'hf' + to.id, 3000)) this.emit('fx', { kind: 'highfive', from: m.id, to: to.id, name: m.name, toName: to.name, at: t });
        break;
      }
      case 'react': case 'emote': {
        const ok = msg.type === 'react' ? REACTIONS.includes(msg.emoji) : EMOTES.includes(msg.emote);
        if (!ok) break;
        // reactions and emotes share one small budget so nobody can flood the screen
        m.reacts = (m.reacts || []).filter(x => t - x < 5000);
        if (m.reacts.length >= 12) break;
        m.reacts.push(t);
        this.emit('fx', msg.type === 'react' ? { kind: 'react', from: m.id, emoji: msg.emoji, at: t } : { kind: 'emote', from: m.id, emote: msg.emote, at: t });
        break;
      }
      case 'thought': {
        const text = this.speak(m, clean(msg.text, 80), 'chat', t);
        if (text) this.emit('fx', { kind: 'thought', from: m.id, text, at: t });
        break;
      }
      case 'chat': {
        const text = this.speak(m, clean(msg.text, 280), 'chat', t);
        if (text) this.emit('fx', { kind: 'chat', from: m.id, name: m.name, text, at: t });
        break;
      }
      case 'nudge': {
        const to = this.members.get(msg.to);
        if (to && to.id !== m.id && !to.blocked?.has(m.id) && this.cool(m, 'nudge' + to.id, 60000)) this.emit('fx', { kind: 'nudge', from: m.id, name: m.name, to: to.id, toName: to.name, at: t });
        break;
      }
      case 'cheerAll':
        if (this.cool(m, 'cheerAll', 20000)) this.emit('fx', { kind: 'cheerAll', from: m.id, name: m.name, at: t });
        break;
    }
  }
}

// After a finished round: add minutes and XP, check milestones and unlocks.
export function creditRound(stats, { minutes, groupSize, day, localHour, strict = false, tag = '', uid = '' }) {
  openNest(stats); // before anything is earned, so pets from earlier levels stay
  const fromLevel = levelFromXp(stats.xp || 0), fromBadges = [...(stats.badges || [])];
  addFocus(stats, minutes, day);
  stats.xp = (stats.xp || 0) + xpFor(minutes, groupSize);
  if (strict) stats.strictRounds = (stats.strictRounds || 0) + 1;
  if (tag) { stats.tags = { ...(stats.tags || {}) }; stats.tags[tag] = (stats.tags[tag] || 0) + minutes; bumpDaily(stats, day, 'tagged'); }
  bumpDaily(stats, day, 'rounds');
  if (groupSize > 1) bumpDaily(stats, day, 'together');
  if (strict) bumpDaily(stats, day, 'strict');
  if (localHour < 12 && localHour >= 4) bumpDaily(stats, day, 'morning');
  const quests = uid ? claimQuests(stats, uid, day) : { fresh: [], xp: 0 };
  stats.badges = checkBadges(stats, { groupSize, localHour, todayMin: stats.days[day] || 0, streakDays: streak(stats, day) });
  const toLevel = levelFromXp(stats.xp);
  return { fromLevel, toLevel, newBadges: stats.badges.filter(b => !fromBadges.includes(b)), unlocks: newUnlocks(fromLevel, toLevel, fromBadges, stats.badges), quests };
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
  let n = 0, since = 6; // days counted since the last day off
  const d = new Date(today + 'T12:00:00'), back = () => d.setDate(d.getDate() - 1);
  if (!stats.days[today]) back(); // today not started yet doesn't break it
  for (;;) {
    if (stats.days[dayKey(d)]) { n++; since++; back(); continue; }
    if (since < 6) return n;
    since = 0; back(); // one day off in a week is fine, two in a row are not
    if (!stats.days[dayKey(d)]) return n;
  }
}
