// Focus Garden server: serves the web app, runs shared rooms over Socket.IO,
// verifies Google sign-in, and keeps stats, levels and gardens in the store.
import express from 'express';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { OAuth2Client } from 'google-auth-library';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RoomCore, THEMES, emptyStats, cleanAvatar, creditRound, streak, forgetPerson, reviveIn, weekOf, cut } from './public/js/room.js';
import { levelFromXp, PUBLIC_WORLD_LEVEL, PUBLIC_WORLD_LIMIT, bumpDaily, claimQuests, newUnlocks, TAGS } from './public/js/progression.js';
import { moderate } from './public/js/moderation.js';
import { grantDrop, owned, LOOT_BY_ID } from './public/js/loot.js';
import { openNest, syncEggs, grantEgg, hatchEgg, eggNext } from './public/js/eggs.js';
import { openStore } from './store.js';
import webpush from 'web-push';
import { verifyApple, appleAccess } from './signin.js';
import { napTime } from './awake.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
// The iPhone app signs in with its own Google client. Its ID is public, like the one above.
const GOOGLE_IOS_CLIENT_ID = process.env.GOOGLE_IOS_CLIENT_ID || '';
const APPLE_APP = 'com.bloomodoro.worlds';
const SUPPORT = /^[^\s@<>"]+@[^\s@<>"]+$/.test(process.env.SUPPORT_EMAIL || '') ? process.env.SUPPORT_EMAIL : '';
const ADMIN_KEY = (process.env.ADMIN_KEY || '').length >= 16 ? process.env.ADMIN_KEY : '';
const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
if (!process.env.SESSION_SECRET) console.warn('SESSION_SECRET not set: sign-ins reset when the server restarts.');

const store = await openStore({ databaseUrl: process.env.DATABASE_URL, dataDir: process.env.DATA_DIR || path.join(__dirname, 'data') });

// ---------------------------------------------------------------- push alerts
// Keys are made once and kept in the database, so nobody has to handle them.
let vapid = await store.getMeta('vapid');
if (!vapid) { vapid = webpush.generateVAPIDKeys(); await store.putMeta('vapid', vapid); }
webpush.setVapidDetails(process.env.RENDER_EXTERNAL_URL || 'https://bloomodoro-worlds.onrender.com', vapid.publicKey, vapid.privateKey);
const lastPush = new Map();
async function pushTo(uid, payload) {
  const u = await store.getUser(uid);
  if (!u?.push?.length) return;
  const now = Date.now();
  if (now - (lastPush.get(uid) || 0) < 15000) return; // never more than one alert every 15 seconds
  lastPush.set(uid, now);
  for (const sub of [...u.push]) {
    try { await webpush.sendNotification(sub, JSON.stringify(payload), { TTL: 600, urgency: 'high' }); }
    catch (e) { if (e.statusCode === 404 || e.statusCode === 410) { u.push = u.push.filter(x => x.endpoint !== sub.endpoint); store.putUser(u); } }
  }
}
// alert people in a room who aren't looking at it right now
function pushRoom(room, payload, exceptId) {
  for (const m of room.members.values()) if (m.id !== exceptId && (!m.online || m.hidden)) pushTo(m.id, { ...payload, url: '/?room=' + room.id }).catch(() => {});
}

// ---------------------------------------------------------------- community worlds
const OFFICIAL = [
  { id: 'jobhunt', name: 'Job Hunt HQ', theme: 'dunes', blurb: 'Apply, follow up and prep for interviews together.', prompt: 'Share an application you sent or a small win', settings: { focusMin: 50, shortMin: 10, longMin: 20, roundsBeforeLong: 3, autoNext: true } },
  { id: 'studyhall', name: 'Study Hall', theme: 'frost', blurb: 'Classic 25 and 5 rounds for classes, courses and LeetCode.', prompt: 'What are you studying today?', settings: { focusMin: 25, shortMin: 5, longMin: 15, roundsBeforeLong: 4, autoNext: true } },
  { id: 'deepwork', name: 'Deep Work Den', theme: 'tide', blurb: 'Long, quiet rounds for side projects and big tasks.', prompt: 'What are you building?', settings: { focusMin: 50, shortMin: 10, longMin: 20, roundsBeforeLong: 3, autoNext: true } },
];

// ---------------------------------------------------------------- auth
const b64 = s => Buffer.from(s).toString('base64url');
function sign(payload) {
  const body = b64(JSON.stringify(payload));
  return `${body}.${crypto.createHmac('sha256', SECRET).update(body).digest('base64url')}`;
}
function verify(token) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const [body, mac] = token.split('.');
  const good = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  if (!mac || mac.length !== good.length || !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(good))) return null;
  try { return JSON.parse(Buffer.from(body, 'base64url').toString()); } catch { return null; }
}
const googleIds = [GOOGLE_CLIENT_ID, GOOGLE_IOS_CLIENT_ID].filter(Boolean);
const google = googleIds.length ? new OAuth2Client() : null;
let apple = null;
try { apple = appleAccess({ keyId: process.env.APPLE_SIGNIN_KEY_ID, teamId: process.env.APPLE_TEAM_ID, privateKey: process.env.APPLE_SIGNIN_KEY, clientId: APPLE_APP }); }
catch (e) { console.error(e.message, 'Until then, deleting an account will not tell Apple.'); }
apple?.check().then(ok => console.log(ok ? 'Sign in with Apple key: works' : 'Apple does not accept the Sign in with Apple key. Check APPLE_SIGNIN_KEY_ID, APPLE_TEAM_ID and that the key is for this app.')).catch(() => {});
const accountKind = id => id.startsWith('g_') ? 'google' : id.startsWith('a_') ? 'apple' : 'guest';

// A first name from Google or Apple, if it passes the same rules as any other name.
const friendly = name => { const n = moderate(cut(name || '', 24), { where: 'name' }); return n.ok ? n.text : 'Friend'; };
async function userRecord(id, defaults = {}) {
  let u = await store.getUser(id);
  if (u?.banned) return u;
  if (!u || u.deleted) { u = { id, name: defaults.name || 'Friend', avatar: null, stats: emptyStats(), rooms: [], created: Date.now() }; store.putUser(u); }
  fillStats(u);
  return u;
}
const level = u => levelFromXp(u.stats.xp || 0);
const luck = () => crypto.randomInt(0, 2 ** 32) / 2 ** 32;
// Someone's stats with nothing missing, and any egg a level or milestone has earned them.
function fillStats(u) { u.stats = { ...emptyStats(), ...u.stats }; openNest(u.stats); syncEggs(u.stats, Date.now()); return u; }
const PIC_EMOJI = ['🌸', '🌱', '🍵', '🦊', '🐱', '🐻', '🐸', '🦉', '🌙', '⭐', '🔥', '🎧', '💪', '📚', '🎨', '🌈', '🍓', '☕'];
const PIC_BG = ['#ffd9cc', '#ffe8a8', '#d8f0c8', '#cfe8ff', '#e6dcff', '#ffd6e8', '#2b2440', '#f6efe4'];
const cleanPic = p => p?.kind === 'emoji' && PIC_EMOJI.includes(p.emoji) ? { kind: 'emoji', emoji: p.emoji, bg: PIC_BG.includes(p.bg) ? p.bg : PIC_BG[0] } : p?.kind === 'google' ? { kind: 'google' } : { kind: 'char' };
const cleanPrivacy = p => ({ friendReq: ['everyone', 'shared', 'nobody'].includes(p?.friendReq) ? p.friendReq : 'everyone', showOnline: p?.showOnline !== false });
// A short signed code for the add-me QR card: only the owner can hand it out.
const friendCode = id => `${id}.${crypto.createHmac('sha256', SECRET).update('friend:' + id).digest('base64url').slice(0, 14)}`;
const fromFriendCode = code => { const s = String(code || ''), i = s.lastIndexOf('.'); if (i < 1) return null; const id = s.slice(0, i); const good = friendCode(id); return good.length === s.length && crypto.timingSafeEqual(Buffer.from(good), Buffer.from(s)) ? id : null; };
const photo = u => u.pic?.kind === 'google' && /^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//i.test(u.picture || '') ? u.picture : '';
function publicUser(u) {
  return { id: u.id, name: u.name, avatar: u.avatar, stats: u.stats, picture: u.picture || '', google: u.id.startsWith('g_'), account: accountKind(u.id), blocked: (u.blocked || []).map(id => ({ id, name: u.blockedNames?.[id] || 'Someone' })), rooms: (u.rooms || []).slice(-8), roomNames: u.roomNames || {}, pic: cleanPic(u.pic), about: u.about || '', privacy: cleanPrivacy(u.privacy), friendCode: friendCode(u.id) };
}

// ---------------------------------------------------------------- http
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '20kb' }));
// Security headers: no framing (clickjacking), a strict content policy, HTTPS only.
const importMap = (await import('node:fs')).readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8').replace(/\r\n/g, '\n').match(/<script type="importmap">([\s\S]*?)<\/script>/)?.[1] || '';
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'sha256-${crypto.createHash('sha256').update(importMap).digest('base64')}' https://accounts.google.com/gsi/client`,
  "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
  "img-src 'self' data: blob: https://*.googleusercontent.com https://accounts.google.com",
  "media-src 'self' blob: data:",
  "font-src 'self'",
  "connect-src 'self' wss: ws: https://accounts.google.com/gsi/ blob: data:",
  "frame-src https://accounts.google.com/gsi/",
  "worker-src 'self'",
  "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
].join('; ');
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.set('X-Frame-Options', 'DENY');
  res.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  if (req.secure || req.get('x-forwarded-proto') === 'https') res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  if ((req.method === 'GET' || req.method === 'HEAD') && !req.path.startsWith('/api/')) res.set('Content-Security-Policy', CSP);
  next();
});

// Per-address rate limits, so nobody can flood sign-ups or the API with bots.
const hits = new Map();
function rate(key, max, windowMs) {
  const now = Date.now(), h = hits.get(key);
  if (!h || now - h.start > windowMs) { hits.set(key, { start: now, n: 1 }); return true; }
  h.n++; return h.n <= max;
}
setInterval(() => { const now = Date.now(); for (const [k, h] of hits) if (now - h.start > 3600000) hits.delete(k); }, 600000).unref();
const ipOf = req => req.ip || req.socket?.remoteAddress || '?';
const limit = (name, max, windowMs) => (req, res, next) => rate(`${name}:${ipOf(req)}`, max, windowMs) ? next() : res.status(429).json({ error: 'Too many tries from this network. Please wait a few minutes.' });
// The iPhone app's pages live inside the app, so its requests carry this one fixed
// address. No website can have it: browsers only open http and https pages.
const APP_ORIGINS = ['capacitor://localhost'];
function fromUs(origin, host) {
  if (!origin || APP_ORIGINS.includes(origin)) return true;
  try { return new URL(origin).host === host; } catch { return false; }
}
app.use('/api/', (req, res, next) => {
  const o = req.get('origin');
  res.vary('Origin');
  if (!APP_ORIGINS.includes(o)) return next();
  res.set('Access-Control-Allow-Origin', o);
  if (req.method !== 'OPTIONS') return next();
  res.set({ 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'content-type, authorization', 'Access-Control-Max-Age': '600' });
  res.sendStatus(204);
});
app.use('/api/', limit('api', 600, 60000));
// Only accept API writes from our own pages (stops other sites posting on someone's behalf).
app.use('/api/', (req, res, next) => {
  if (req.method === 'GET') return next();
  if (!fromUs(req.get('origin'), req.get('host'))) return res.status(403).json({ error: 'Not allowed.' });
  next();
});
const wrap = fn => (req, res) => fn(req, res).catch(e => { console.error(e); res.status(500).json({ error: 'Something went wrong on the server.' }); });

app.get('/api/config', (req, res) => res.json({ googleClientId: GOOGLE_CLIENT_ID, googleIosClientId: GOOGLE_IOS_CLIENT_ID, apple: true, support: SUPPORT, live: true, store: store.kind, build: VERSION }));

// Carry a guest's progress over the first time they sign in.
async function bringGuest(u, guestToken) {
  const guest = verify(guestToken);
  if (guest?.kind !== 'guest' || guest.id === u.id || u.mergedFrom) return;
  const g = await store.getUser(guest.id);
  if (!g || g.deleted || (g.stats?.xp || 0) <= (u.stats.xp || 0)) return;
  u.stats = g.stats; fillStats(u); u.avatar = g.avatar; u.rooms = [...new Set([...(g.rooms || []), ...(u.rooms || [])])]; u.mergedFrom = guest.id;
  if (g.name) u.name = g.name;
  // the worlds they planted stay theirs
  for (const id of g.rooms || []) {
    const live = rooms.get(id), d = live || await store.getRoom(id);
    if (d?.hostId !== g.id) continue;
    if (live) { live.hostId = u.id; live.allow.push(u.id); live.changed(); } else store.putRoom({ ...d, hostId: u.id, allow: [...(d.allow || []), u.id] });
  }
}
const signedIn = (res, u, kind) => res.json({ token: sign({ id: u.id, kind, iat: Date.now() }), user: publicUser(u) });
const BANNED = 'This account was closed for breaking the rules.';

app.post('/api/auth/google', limit('google', 80, 10 * 60000), wrap(async (req, res) => {
  if (!google) return res.status(400).json({ error: 'Google sign-in is not set up on this server yet.' });
  let p;
  try { p = (await google.verifyIdToken({ idToken: req.body?.credential, audience: googleIds })).getPayload(); }
  catch { return res.status(401).json({ error: 'That Google sign-in could not be verified.' }); }
  const u = await userRecord('g_' + p.sub, { name: friendly(p.given_name || p.name) });
  if (u.banned) return res.status(403).json({ error: BANNED });
  u.picture = p.picture || '';
  await bringGuest(u, req.body?.guestToken);
  store.putUser(u);
  signedIn(res, u, 'google');
}));

app.post('/api/auth/apple', limit('apple', 80, 10 * 60000), wrap(async (req, res) => {
  const b = req.body || {};
  let sub;
  try { sub = await verifyApple(b.credential, { nonce: b.nonce, audience: APPLE_APP }); }
  catch (e) { console.warn('apple sign-in', e.message); return res.status(401).json({ error: 'That Apple sign-in could not be verified.' }); }
  const u = await userRecord('a_' + sub, { name: friendly(b.name) }); // Apple only shares a name the first time
  if (u.banned) return res.status(403).json({ error: BANNED });
  if (apple && b.code) { const t = await apple.keep(String(b.code)).catch(() => ''); if (t) u.appleToken = t; }
  await bringGuest(u, b.guestToken);
  store.putUser(u);
  signedIn(res, u, 'apple');
}));

app.post('/api/auth/guest', limit('guest', 80, 10 * 60000), wrap(async (req, res) => {
  const prev = verify(req.body?.token);
  // simple bot check: a hidden field people never see, so only scripts fill it in
  if (!prev && req.body?.website) return res.status(400).json({ error: 'Please try that again.' });
  const nm = moderate(cut(req.body?.name || 'Friend', 24), { where: 'name' });
  if (!nm.ok) return res.status(400).json({ error: nm.reason || 'Please pick a name.' });
  if (!prev && !rate('newguest:' + ipOf(req), 6, 60 * 60000)) return res.status(429).json({ error: 'Too many new players from this network. Please wait a bit, or sign in with Google.' });
  const id = prev?.id || 'u_' + crypto.randomBytes(9).toString('base64url');
  const u = await userRecord(id, { name: nm.text });
  if (u.banned) return res.status(403).json({ error: BANNED });
  if (prev && u.name !== nm.text) u.name = nm.text;
  if (!u.created) u.created = Date.now();
  store.putUser(u);
  res.json({ token: prev ? req.body.token : sign({ id, kind: 'guest', iat: Date.now() }), user: publicUser(u) });
}));

// Move your account to another device or the Home Screen app (which has its own
// storage on iPhone): a short one-time code, good for 10 minutes.
const linkCodes = new Map(); // code -> { uid, exp }
const LINK_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
app.post('/api/auth/linkcode', limit('linkcode', 10, 10 * 60000), wrap(async (req, res) => {
  const u = await authUser(req); if (!u || u.deleted) return res.status(401).json({ error: 'signed out' });
  const now = Date.now();
  for (const [c, v] of linkCodes) {
    if (v.exp < now) { linkCodes.delete(c); continue; }
    // reuse a code that still has a while to go, so two screens never disagree
    if (v.uid === u.id) { if (v.exp - now > 3 * 60000) return res.json({ code: c, expires: v.exp }); linkCodes.delete(c); }
  }
  let code; do { code = Array.from(crypto.randomBytes(6), b => LINK_ABC[b % LINK_ABC.length]).join(''); } while (linkCodes.has(code));
  linkCodes.set(code, { uid: u.id, exp: Date.now() + 10 * 60000 });
  res.json({ code, expires: Date.now() + 10 * 60000 });
}));
app.post('/api/auth/redeem', limit('redeem', 10, 10 * 60000), wrap(async (req, res) => {
  const code = String(req.body?.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  const v = linkCodes.get(code);
  if (!v || v.exp < Date.now()) { if (v) linkCodes.delete(code); return res.status(400).json({ error: 'That code didn’t work. Codes last 10 minutes and work once, so make a fresh one.' }); }
  linkCodes.delete(code);
  const u = await store.getUser(v.uid); if (!u || u.deleted) return res.status(400).json({ error: 'That account is gone.' });
  res.json({ token: sign({ id: u.id, kind: accountKind(u.id), iat: Date.now() }), user: publicUser(u) });
}));

// Profile and settings.
app.post('/api/profile', limit('profile', 30, 10 * 60000), wrap(async (req, res) => {
  const u = await authUser(req); if (!u || u.deleted) return res.status(401).json({ error: 'signed out' });
  const b = req.body || {};
  if (b.name != null) { const nm = moderate(cut(b.name, 24), { where: 'name' }); if (!nm.ok) return res.status(400).json({ error: nm.reason || 'Please pick another name.' }); u.name = nm.text; }
  if (b.about != null) {
    const raw = cut(b.about, 60).trim();
    if (!raw) u.about = '';
    else { const ab = moderate(raw, { where: 'about' }); if (!ab.ok) return res.status(400).json({ error: ab.reason || 'Please keep it kind.' }); u.about = ab.text; }
  }
  if (b.pic) u.pic = cleanPic(b.pic);
  if (b.privacy) u.privacy = cleanPrivacy(b.privacy);
  fillStats(u);
  store.putUser(u);
  res.json({ user: publicUser(u) });
}));
// Delete everything we keep about you.
async function eraseUser(u) {
  if (u.appleToken && apple) await apple.remove(u.appleToken).catch(e => console.error('apple revoke', e.message));
  const ids = [u.id, u.mergedFrom].filter(Boolean), socks = [...userSockets.get(u.id) || []];
  for (const id of u.friends || []) { const f = await store.getUser(id); if (f) { f.friends = (f.friends || []).filter(x => x !== u.id); store.putUser(f); } }
  // Take their name, posts and look out of every world they were in.
  for (const id of ids) for (const saved of await store.roomsWith(id)) {
    const live = rooms.get(saved.id), next = forgetPerson(live ? live.save() : saved, id);
    // a world that only they ever used goes too
    const onlyTheirs = !next.official && !next.isPublic && saved.hostId === id && saved.allow?.includes(id) && !next.allow.length;
    if (live) { live.forget(id); if (onlyTheirs && !live.members.size) live.listeners.clear(); else live.changed(); }
    if (onlyTheirs && !live?.members.size) { rooms.delete(saved.id); await store.deleteRoom(saved.id); }
    else if (!live) store.putRoom(next);
  }
  // The records are emptied in place, because open connections still hold them and
  // would otherwise write the old details back when they close.
  for (const id of ids) {
    const r = id === u.id ? u : await store.getUser(id); if (!r) continue;
    const banned = r.banned; for (const k of Object.keys(r)) delete r[k];
    Object.assign(r, { id, deleted: true, name: 'Deleted', stats: emptyStats() }, banned ? { banned } : {});
    store.putUser(r);
  }
  for (const s of socks) s.disconnect(true);
}
app.post('/api/account/delete', limit('del', 5, 60 * 60000), wrap(async (req, res) => {
  const u = await authUser(req); if (!u || u.deleted) return res.status(401).json({ error: 'signed out' });
  await eraseUser(u);
  res.json({ ok: true });
}));

// Block or unblock someone from anywhere, not only inside a shared world.
async function setBlock(user, id, on, name = '') {
  user.blocked = [...new Set((user.blocked || []).filter(x => x !== id).concat(on ? id : []))].slice(-300);
  user.blockedNames = Object.fromEntries(Object.entries({ ...(user.blockedNames || {}), [id]: name || user.blockedNames?.[id] || 'Someone' }).filter(([k]) => user.blocked.includes(k)));
  if (on) {
    user.friends = (user.friends || []).filter(x => x !== id); user.friendReqs = (user.friendReqs || []).filter(x => x !== id);
    const f = await store.getUser(id);
    if (f && !f.deleted) { f.friends = (f.friends || []).filter(x => x !== user.id); f.friendReqs = (f.friendReqs || []).filter(x => x !== user.id); store.putUser(f); sendFriends(f.id).catch(() => {}); }
    sendFriends(user.id).catch(() => {});
  }
  store.putUser(user);
  for (const r of rooms.values()) { const m = r.members.get(user.id); if (m) m.blocked = new Set(user.blocked); }
}
app.post('/api/block', limit('block', 60, 10 * 60000), wrap(async (req, res) => {
  const u = await authUser(req); if (!u || u.deleted) return res.status(401).json({ error: 'signed out' });
  const id = String(req.body?.id || '').slice(0, 80); if (!id || id === u.id) return res.status(400).json({ error: 'Pick someone first.' });
  const other = await store.getUser(id);
  await setBlock(u, id, !!req.body?.on, other?.deleted ? '' : other?.name);
  res.json({ user: publicUser(u) });
}));

// Rounds finished with no connection, sent in once the phone is back online. The phone
// did the counting, so each one has to be a believable round that fits in real time.
const OFFLINE_DAYS = 14, TAG_IDS = TAGS.map(t => t.id);
// When someone was focusing lately, so the same time never counts twice.
function markFocused(u, start, end) { u.focused = [...(u.focused || []).filter(([, b]) => b > Date.now() - (OFFLINE_DAYS + 1) * 86400000), [start, end]].slice(-300); }
app.post('/api/offline', limit('offline', 20, 10 * 60000), wrap(async (req, res) => {
  const u = await authUser(req); if (!u || u.deleted) return res.status(401).json({ error: 'signed out' });
  const now = Date.now(), tz = Math.max(-900, Math.min(900, +req.body?.tz || 0));
  const sent = (Array.isArray(req.body?.rounds) ? req.body.rounds : []).slice(0, 100)
    .map(r => ({ broke: r?.broke === true, at: Math.round(+r?.at), minutes: Math.round(+r?.minutes), strict: !!r?.strict, tag: TAG_IDS.includes(r?.tag) ? r.tag : '', room: String(r?.room || '').toLowerCase() }))
    .filter(r => r.minutes >= 1 && r.minutes <= 180 && r.at <= now + 2 * 60000 && r.at > now - OFFLINE_DAYS * 86400000)
    .sort((a, b) => a.at - b.at);
  fillStats(u);
  let counted = 0, minutes = 0;
  const drops = [], eggs = [];
  const from = level(u), had = [...(u.stats.badges || [])];
  for (const r of sent) {
    // one round at a time, and never the same one twice
    const start = r.at - r.minutes * 60000;
    const own = async () => { const s = /^[a-z0-9]{4,12}$/.test(r.room) && (rooms.get(r.room) || await store.getRoom(r.room)); return s && !s.official && s.hostId === u.id ? getRoom(r.room) : null; };
    if (r.broke) { // a strict round that was left: nothing to count, but the plant wilted there
      const room = await own(); if (room?.wilt({ id: u.id, avatar: u.avatar }, now)) { noteWilt(u, room.id); room.changed(); }
      continue;
    }
    if ((u.focused || []).some(([a, b]) => start < b - 5000 && r.at > a + 5000)) continue;
    markFocused(u, start, r.at);
    const lt = new Date(r.at - tz * 60000);
    creditRound(u.stats, { minutes: r.minutes, groupSize: 1, day: lt.toISOString().slice(0, 10), localHour: lt.getUTCHours(), strict: r.strict, tag: r.tag, uid: u.id });
    const drop = grantDrop(u.stats, { minutes: r.minutes, groupSize: 1, strict: r.strict, theme: 'meadow' }, luck);
    if (drop) drops.push(drop);
    const egg = grantEgg(u.stats, { minutes: r.minutes }, luck, now); if (egg) eggs.push(egg);
    eggs.push(...syncEggs(u.stats, now));
    counted++; minutes += r.minutes;
    const room = await own(); if (room) { room.grow([{ id: u.id, color: u.avatar?.color }], r.minutes, r.at); room.changed(); }
    if (r.strict) await reviveAll(u);
  }
  store.putUser(u);
  res.json({ counted, minutes, drops, eggs, user: publicUser(u), progress: { fromLevel: from, toLevel: level(u), newBadges: u.stats.badges.filter(b => !had.includes(b)), unlocks: newUnlocks(from, level(u), had, u.stats.badges) } });
}));

// ---------------------------------------------------------------- eggs
app.post('/api/egg/:action', limit('egg', 60, 10 * 60000), wrap(async (req, res) => {
  const u = await authUser(req); if (!u || u.deleted) return res.status(401).json({ error: 'signed out' });
  fillStats(u);
  const id = String(req.body?.id || ''), before = level(u);
  if (req.params.action === 'next') { if (!eggNext(u.stats, id)) return res.status(400).json({ error: 'That egg isn’t waiting any more.' }); store.putUser(u); return res.json({ stats: u.stats }); }
  if (req.params.action !== 'hatch') return res.status(404).json({ error: 'Unknown action.' });
  const hatched = hatchEgg(u.stats, id, luck, Date.now());
  if (!hatched) return res.status(400).json({ error: 'That egg needs a little longer.' });
  const eggs = syncEggs(u.stats, Date.now());
  store.putUser(u);
  for (const room of rooms.values()) { const m = room.members.get(u.id); if (m) { m.owned = owned(u.stats); m.level = level(u); } }
  for (const s of userSockets.get(u.id) || []) s.emit('stats', u.stats);
  res.json({ hatched, stats: u.stats, progress: { fromLevel: before, toLevel: level(u), newBadges: [], unlocks: newUnlocks(before, level(u), u.stats.badges, u.stats.badges), eggs } });
}));

// ---------------------------------------------------------------- strict mode
// The iPhone app says so when it was left because the phone was locked. The phone isn't being used, so that's fine.
app.post('/api/locked', limit('locked', 120, 10 * 60000), wrap(async (req, res) => {
  const u = await authUser(req); if (!u || u.deleted) return res.status(401).json({ error: 'signed out' });
  rooms.get(String(req.body?.room || ''))?.phoneLocked(u.id);
  res.json({ ok: true });
}));
// Where someone's wilted plants are, so the next strict round they finish anywhere brings them back.
function noteWilt(u, roomId) { u.stats.wilts = [...new Set([...(u.stats.wilts || []), roomId])].slice(-20); store.putUser(u); }
async function brokeStrict(room, id) {
  const u = await store.getUser(id); if (!u || u.deleted) return;
  noteWilt(fillStats(u), room.id);
  for (const s of userSockets.get(id) || []) { s.emit('stats', u.stats); if (!s.rooms.has(room.id)) s.emit('strictLost', { roomName: room.name }); }
}
async function reviveAll(u) {
  const list = u.stats.wilts || []; u.stats.wilts = [];
  for (const id of list) {
    const live = rooms.get(id), d = live || await store.getRoom(id);
    if (d && reviveIn(d.garden, u.id)) { if (live) live.changed(); else store.putRoom(d); }
  }
}

// ---------------------------------------------------------------- reports
// Kept in the database with what was said, so a person can look and act on them.
async function report(kind, { by, about, name, room, why = '', text = '', post = '' }) {
  const all = (await store.getMeta('reports'))?.list || [], now = Date.now();
  all.unshift({ id: crypto.randomBytes(6).toString('hex'), kind, by, about, name, room, why, text: String(text).slice(0, 1200), post, at: now });
  await store.putMeta('reports', { list: all.filter(r => now - r.at < 90 * 86400000).slice(0, 500) });
}
let reporting = Promise.resolve();
const inTurn = fn => { const p = reporting.then(fn); reporting = p.catch(e => console.error('reports', e.message)); return p; };
const isAdmin = req => { const k = Buffer.from((req.get('authorization') || '').replace(/^Bearer /, '')), good = Buffer.from(ADMIN_KEY); return !!ADMIN_KEY && k.length === good.length && crypto.timingSafeEqual(k, good); };
app.use('/api/admin', limit('admin', 60, 10 * 60000), (req, res, next) => isAdmin(req) ? next() : res.status(403).json({ error: ADMIN_KEY ? 'That key didn’t work.' : 'Set ADMIN_KEY on the server first (16 or more characters).' }));
app.get('/api/admin/reports', wrap(async (req, res) => res.json({ reports: (await store.getMeta('reports'))?.list || [] })));
app.post('/api/admin/reports', wrap(async (req, res) => inTurn(async () => {
  const list = (await store.getMeta('reports'))?.list || [], r = list.find(x => x.id === req.body?.id);
  if (!r) return res.status(404).json({ error: 'That report is gone.' });
  const action = req.body?.action;
  if (!['dismiss', 'remove', 'ban'].includes(action)) return res.status(400).json({ error: 'Unknown action.' });
  if (r.post && action !== 'dismiss') {
    const live = rooms.get(r.room), d = live || await store.getRoom(r.room);
    if (d?.board) { d.board = d.board.filter(p => p.id !== r.post); live ? live.changed() : store.putRoom(d); }
  }
  if (action === 'ban') { const u = await store.getUser(r.about); if (u) { u.banned = Date.now(); await eraseUser(u); } }
  await store.putMeta('reports', { list: list.filter(x => action === 'ban' ? x.about !== r.about : x.id !== r.id) });
  res.json({ ok: true });
})));

app.get('/api/me', wrap(async (req, res) => {
  const t = verify((req.get('authorization') || '').replace(/^Bearer /, ''));
  const u = t && await store.getUser(t.id);
  if (!u || u.deleted) return res.status(401).json({ error: 'signed out' });
  fillStats(u);
  res.json({ user: publicUser(u) });
}));

async function authUser(req) {
  const t = verify((req.get('authorization') || '').replace(/^Bearer /, ''));
  return t ? await store.getUser(t.id) : null;
}

// A peek at the world an invite link points to, for the welcome screen.
// It shows no more than the link preview already does.
app.get('/api/peek', wrap(async (req, res) => {
  if (!rate('peek:' + ipOf(req), 60, 60000)) return res.status(429).json({ error: 'Slow down a little.' });
  if (req.query.friend) {
    const fid = fromFriendCode(String(req.query.friend).slice(0, 160)), f = fid && await store.getUser(fid);
    return res.json(f && !f.deleted ? { friend: f.name } : {});
  }
  const rid = String(req.query.room || '').toLowerCase();
  if (!/^[a-z0-9]{4,12}$/.test(rid)) return res.json({});
  const live = rooms.get(rid), r = live || await store.getRoom(rid);
  if (!r) return res.json({});
  const theme = THEMES.includes(r.theme) ? r.theme : 'meadow';
  const online = live ? [...live.members.values()].filter(m => m.online).length : 0;
  res.json({ name: r.name, theme, label: WORLD_LABELS[theme], online, focusing: !!(live && live.phase === 'focus' && !live.pausedLeft) });
}));

app.get('/api/worlds', wrap(async (req, res) => {
  const seen = new Set(), out = [];
  const add = (d, live) => {
    if (!d || seen.has(d.id)) return; seen.add(d.id);
    const members = live ? [...live.members.values()].filter(m => m.online) : [];
    out.push({ id: d.id, name: d.name, theme: d.theme, official: !!d.official, blurb: d.official?.blurb || '', by: d.official ? '' : (live?.members.get(d.hostId)?.name || ''), online: members.length, focusing: members.filter(m => m.status === 'focusing').length, totalMin: d.garden?.totalMin || 0 });
  };
  for (const o of OFFICIAL) { const r = rooms.get(o.id); add(r?.save(), r); }
  for (const r of rooms.values()) if (r.isPublic) add(r.save(), r);
  for (const d of await store.listRooms()) if (d.isPublic) add(d, rooms.get(d.id));
  res.json({ worlds: out.slice(0, 30), publicLevel: PUBLIC_WORLD_LEVEL, publicLimit: PUBLIC_WORLD_LIMIT });
}));

// Your own worlds, newest first, so you can keep growing them.
app.get('/api/myworlds', wrap(async (req, res) => {
  const u = await authUser(req); if (!u) return res.status(401).json({ error: 'signed out' });
  const out = [], keep = [];
  for (const id of (u.rooms || []).slice().reverse()) {
    const live = rooms.get(id), d = live ? live.save() : await store.getRoom(id);
    if (!d || d.official || (d.bans && d.bans[u.id] != null)) continue;
    keep.unshift(id);
    const online = live ? [...live.members.values()].filter(m => m.online).length : 0;
    out.push({ id, name: d.name, theme: d.theme, plants: d.garden?.plants?.length || 0, totalMin: Math.round(d.garden?.totalMin || 0), sessions: d.garden?.sessions || 0, mine: d.hostId === u.id, isPublic: !!d.isPublic, online, at: u.roomAt?.[id] || 0, week: d.garden ? weekOf(d.garden, Date.now()) : null });
  }
  // tidy away worlds that were deleted or that you can no longer open
  if (keep.length !== (u.rooms || []).length) { u.rooms = keep; store.putUser(u); }
  res.json({ worlds: out });
}));

// Your worlds: rename, take off your list, or delete for good (host only).
app.post('/api/myworlds/:action', limit('myworlds', 60, 10 * 60000), wrap(async (req, res) => {
  const u = await authUser(req); if (!u) return res.status(401).json({ error: 'Please sign in again.' });
  const ids = (Array.isArray(req.body?.ids) ? req.body.ids : [req.body?.id]).map(x => String(x || '').toLowerCase()).filter(x => /^[a-z0-9]{4,12}$/.test(x)).slice(0, 24);
  if (!ids.length) return res.status(400).json({ error: 'Pick a world first.' });
  const action = req.params.action;
  if (action === 'hide') {
    u.rooms = (u.rooms || []).filter(x => !ids.includes(x)); store.putUser(u);
    return res.json({ ok: true });
  }
  const id = ids[0];
  const live = rooms.get(id), d = live ? live.save() : await store.getRoom(id);
  if (!d || d.official) return res.status(404).json({ error: 'That world is already gone.' });
  if (d.hostId !== u.id) return res.status(403).json({ error: 'Only the host can do that. You can still take it off your list.' });
  if (action === 'rename') {
    const nm = moderate(cut(req.body?.name || '', 40), { where: 'world' });
    if (!nm.ok || !nm.text.trim()) return res.status(400).json({ error: nm.reason || 'Please pick a name.' });
    if (live) { live.name = nm.text; live.changed(); } else store.putRoom({ ...d, name: nm.text });
    u.roomNames = { ...(u.roomNames || {}), [id]: nm.text }; store.putUser(u);
    return res.json({ ok: true, name: nm.text });
  }
  if (action === 'delete') {
    if (live) {
      for (const m of [...live.members.values()]) live.emit('kick', { id: m.id, text: m.id === u.id ? 'You closed this world.' : `${u.name} closed this world.` });
      io.to(id).emit('fx', { kind: 'system', text: 'This world was closed by its host.', at: Date.now() });
      for (const sock of await io.in(id).fetchSockets()) sock.leave(id);
      live.listeners.clear(); rooms.delete(id);
    }
    await store.deleteRoom(id);
    u.rooms = (u.rooms || []).filter(x => x !== id); store.putUser(u);
    return res.json({ ok: true });
  }
  res.status(404).json({ error: 'Unknown action.' });
}));

app.get('/api/push/key', (req, res) => res.json({ key: vapid.publicKey }));
app.post('/api/push/subscribe', limit('push', 20, 10 * 60000), wrap(async (req, res) => {
  const u = await authUser(req); if (!u) return res.status(401).json({ error: 'signed out' });
  const sub = req.body?.subscription;
  if (!sub?.endpoint || !/^https:\/\//.test(sub.endpoint) || !sub.keys?.p256dh || !sub.keys?.auth) return res.status(400).json({ error: 'That alert setup looks incomplete.' });
  u.push = [...(u.push || []).filter(x => x.endpoint !== sub.endpoint), { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } }].slice(-5);
  store.putUser(u); res.json({ ok: true });
}));
app.post('/api/push/unsubscribe', wrap(async (req, res) => {
  const u = await authUser(req); if (!u) return res.status(401).json({ error: 'signed out' });
  u.push = (u.push || []).filter(x => x.endpoint !== req.body?.endpoint); store.putUser(u); res.json({ ok: true });
}));

// Tells iPhones that invite and friend links belong to the app. Apple reads this file itself.
app.get('/.well-known/apple-app-site-association', (req, res) => {
  const team = process.env.APPLE_TEAM_ID;
  if (!team) return res.status(404).end();
  res.json({ applinks: { details: [{ appIDs: [`${team}.${APPLE_APP}`], components: [{ '/': '/', '?': { room: '?*' } }, { '/': '/', '?': { friend: '?*' } }, { '/': '/r/*' }] }] } });
});
app.get('/healthz', (req, res) => res.send('ok'));
app.get(/^\/r\/([A-Za-z0-9]{4,12})$/, (req, res) => res.redirect(302, '/?room=' + req.params[0].toLowerCase()));
// The page names its files with this version, so a new deploy never mixes with an old cached style.
const VERSION = (process.env.RENDER_GIT_COMMIT || String(Date.now())).slice(0, 10);
const indexHtml = (await import('node:fs')).readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8').replaceAll('__V__', VERSION);
// Link previews: a shared world or friend link shows its own title and picture
// in group chats, so an invite looks like an invite and not a bare link.
const WORLD_LABELS = { meadow: 'Blossom Meadow', frost: 'Frost Hollow', dunes: 'Dune Moon', tide: 'Tide Atoll', neon: 'Neon Heights', reef: 'Coral Deep', arcane: 'Moonspell Academy', ember: 'Cinder Peaks', beat: 'Beat Block', gym: 'Iron Grove', dragon: 'Dragon’s Roost', drive: 'Turbo Bay' };
const attr = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const siteUrl = req => process.env.RENDER_EXTERNAL_URL || `${req.protocol}://${req.get('host')}`;
async function previewFor(req) {
  const p = { title: 'Bloomodoro Worlds: focus with friends', desc: 'Tiny worlds that grow when you focus together. Join friends for a round, grow a garden, and play a quick game on the break.', theme: 'meadow' };
  try {
    const rid = String(req.query.room || '').toLowerCase();
    if (/^[a-z0-9]{4,12}$/.test(rid)) {
      const r = rooms.get(rid) || await store.getRoom(rid);
      if (r && !(r.official)) { const theme = THEMES.includes(r.theme) ? r.theme : 'meadow'; Object.assign(p, { title: `Join “${r.name}” on Bloomodoro Worlds`, desc: `Focus together in ${WORLD_LABELS[theme]}. Every round you finish grows the garden. No download needed.`, theme }); }
      else if (r?.official) Object.assign(p, { title: `${r.name} · Bloomodoro Worlds`, desc: 'An open community world. Drop in and focus with people from everywhere.', theme: THEMES.includes(r.theme) ? r.theme : 'meadow' });
    } else if (req.query.friend) {
      const id = fromFriendCode(req.query.friend); const f = id && await store.getUser(id);
      if (f && !f.deleted) Object.assign(p, { title: `Focus with ${f.name} on Bloomodoro Worlds`, desc: `${f.name} wants to be focus buddies. Tap to add them and grow a tiny world together.` });
    }
  } catch {}
  const base = siteUrl(req), img = `${base}/og/${p.theme}.jpg`;
  return [
    `<meta name="description" content="${attr(p.desc)}">`,
    `<meta property="og:type" content="website">`, `<meta property="og:site_name" content="Bloomodoro Worlds">`,
    `<meta property="og:title" content="${attr(p.title)}">`, `<meta property="og:description" content="${attr(p.desc)}">`,
    `<meta property="og:image" content="${attr(img)}">`, `<meta property="og:image:width" content="1200">`, `<meta property="og:image:height" content="630">`,
    `<meta property="og:url" content="${attr(base + req.originalUrl)}">`,
    `<meta name="twitter:card" content="summary_large_image">`, `<meta name="twitter:title" content="${attr(p.title)}">`, `<meta name="twitter:description" content="${attr(p.desc)}">`, `<meta name="twitter:image" content="${attr(img)}">`,
  ].join('\n');
}
app.get(['/', '/index.html'], wrap(async (req, res) => { res.set('Cache-Control', 'no-cache'); res.type('html').send(indexHtml.replace('<!--OG-->', await previewFor(req))); }));
// The contact address lives in one setting, so it is the same everywhere.
for (const page of ['privacy', 'terms']) {
  const html = (await import('node:fs')).readFileSync(path.join(__dirname, 'public', page + '.html'), 'utf8').replaceAll('__SUPPORT__', SUPPORT ? `<a href="mailto:${attr(SUPPORT)}">${attr(SUPPORT)}</a>` : 'the support address on the app’s App Store page');
  app.get(`/${page}.html`, (req, res) => res.set('Cache-Control', 'no-cache').type('html').send(html));
}
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '1h', setHeaders(res, p) { if (/(\.html|\.js|\.css|\.webmanifest)$/.test(p)) res.set('Cache-Control', 'no-cache'); else if (/\.woff2$/.test(p)) res.set('Cache-Control', 'public, max-age=31536000, immutable'); } }));

// ---------------------------------------------------------------- rooms
const server = createServer(app);
const ipSockets = new Map();
const io = new Server(server, {
  pingInterval: 10000, pingTimeout: 20000, maxHttpBufferSize: 2e4,
  cors: { origin: APP_ORIGINS },
  // only our own pages may open a live connection, and one network can't open endless ones.
  // Phone carriers and schools put many people behind one address, so the limit is generous.
  allowRequest(req, cb) {
    if (!fromUs(req.headers.origin, req.headers.host)) return cb('origin', false);
    const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress;
    if ((ipSockets.get(ip) || 0) >= 200 || !rate('sock:' + ip, 400, 60000)) return cb('busy', false);
    cb(null, true);
  },
});
const rooms = new Map();

async function newRoomId() {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  for (;;) {
    const id = Array.from(crypto.randomBytes(8), b => abc[b % abc.length]).join('');
    if (!rooms.has(id) && !(await store.getRoom(id))) return id;
  }
}

async function getRoom(id, create = null) {
  if (rooms.has(id)) return rooms.get(id);
  const saved = await store.getRoom(id);
  if (rooms.has(id)) return rooms.get(id); // created while we waited
  if (!saved && !create) return null;
  const room = new RoomCore({ id, name: create?.name, theme: create?.theme, saved, hostId: create?.hostId, isPublic: create?.isPublic, official: create?.official });
  if (!saved && create?.settings) room.settings = { ...room.settings, ...create.settings };
  room.on((type, data) => {
    if (type === 'state') {
      io.to(id).emit('state', data); store.putRoom(room.save());
      // Friends see who is focusing, so tell them when a round starts, stops or pauses.
      const now = data.phase + !!data.pausedLeft;
      if (room.told !== now) { room.told = now; for (const m of room.members.values()) if (m.online) store.getUser(m.id).then(u => u && tellFriends(u)).catch(() => {}); }
    }
    else if (type === 'fx') {
      io.to(id).emit('fx', data);
      if (data.kind === 'paused') pushRoom(room, { title: `${data.name} paused the timer`, body: `${room.name} is on hold for everyone.` }, data.from);
      else if (data.kind === 'resumed') pushRoom(room, { title: 'Back on', body: `${data.name} resumed the timer in ${room.name}.` }, data.from);
      else if (data.chime === 'done') pushRoom(room, { title: 'Round done 🌸', body: `Break time in ${room.name}. Your garden grew.` });
      else if (data.chime === 'start') pushRoom(room, { title: 'Focus time', body: `A new round started in ${room.name}.` });
      else if (data.kind === 'nudge') pushTo(data.to, { title: `${data.name} nudged you`, body: 'Come back and focus together.', url: '/?room=' + room.id }).catch(() => {});
      else if (data.kind === 'askPause') pushTo(data.to, { title: `${data.name} asked to pause`, body: 'Open the garden to pause for everyone.', url: '/?room=' + room.id }).catch(() => {});
    }
    else if (type === 'move') io.to(id).emit('move', data);
    else if (type === 'kick') for (const s of socketsOf(id, data.id)) { s.emit('kicked', { text: data.text }); s.leave(id); s.data.kickedFrom = id; }
    else if (type === 'broke') brokeStrict(room, data.id).catch(e => console.error('strict', e));
    else if (type === 'focusDone') creditFocus(room, data).catch(e => console.error('credit', e));
    else if (type === 'arcadeDone') (async () => {
      for (const uid of data.players) {
        const u = await store.getUser(uid); if (!u || u.deleted) continue;
        fillStats(u);
        const day = localTime(room.members.get(uid)?.tz).toISOString().slice(0, 10), from = level(u);
        bumpDaily(u.stats, day, 'games');
        const q = claimQuests(u.stats, uid, day); store.putUser(fillStats(u));
        if (q.fresh.length) for (const s of socketsOf(id, uid)) { s.emit('stats', u.stats); s.emit('progress', { fromLevel: from, toLevel: level(u), newBadges: [], unlocks: [], quests: q }); }
      }
    })().catch(e => console.error('arcade', e));
  });
  if (!saved) store.putRoom(room.save());
  rooms.set(id, room);
  return room;
}

// How many worlds someone already lists for everyone (we keep it small).
async function publicCount(uid, except) {
  const ids = new Set();
  for (const r of rooms.values()) if (r.isPublic && r.hostId === uid && r.id !== except) ids.add(r.id);
  for (const d of await store.listRooms()) if (d.isPublic && d.hostId === uid && d.id !== except && !(rooms.get(d.id) && !rooms.get(d.id).isPublic)) ids.add(d.id);
  return ids.size;
}
async function canListPublic(user, except) {
  if (level(user) < PUBLIC_WORLD_LEVEL) return `Listing a world for everyone opens at level ${PUBLIC_WORLD_LEVEL}. Invite links still work for friends.`;
  if (await publicCount(user.id, except) >= PUBLIC_WORLD_LIMIT) return `You can list up to ${PUBLIC_WORLD_LIMIT} worlds for everyone. Make one private first.`;
  return '';
}

const localTime = offsetMin => new Date(Date.now() - (offsetMin || 0) * 60000);
const socketsOf = (roomId, uid) => [...(io.sockets.adapter.rooms.get(roomId) || [])].map(s => io.sockets.sockets.get(s)).filter(s => s?.data.userId === uid);

async function creditFocus(room, { minutes, members, groupSize, strict = [], tags = {} }) {
  for (const uid of members) {
    const u = await store.getUser(uid);
    if (!u || u.deleted) continue;
    fillStats(u);
    // Being in two worlds at once doesn't make the time count twice.
    const end = Date.now(), start = end - minutes * 60000;
    if ((u.focused || []).reduce((a, [x, y]) => a + Math.max(0, Math.min(y, end) - Math.max(x, start)), 0) > (end - start) / 2) continue;
    const lt = localTime(room.members.get(uid)?.tz);
    const r = creditRound(u.stats, { minutes, groupSize, day: lt.toISOString().slice(0, 10), localHour: lt.getUTCHours(), strict: strict.includes(uid), tag: tags[uid] || '', uid });
    markFocused(u, Date.now() - minutes * 60000, Date.now());
    // a collectible may drop: rarer the longer the round
    const drop = grantDrop(u.stats, { minutes, groupSize, strict: strict.includes(uid), theme: room.theme }, luck);
    if (drop) { r.drop = drop; r.toLevel = levelFromXp(u.stats.xp); }
    r.eggs = [grantEgg(u.stats, { minutes }, luck, Date.now()), ...syncEggs(u.stats, Date.now())].filter(Boolean);
    if (strict.includes(uid)) await reviveAll(u);
    store.putUser(u);
    const m = room.members.get(uid);
    if (m) { m.level = r.toLevel; m.badges = u.stats.badges; m.owned = owned(u.stats); }
    if (drop && !drop.dup && ['legendary', 'mythic'].includes(drop.rarity)) room.emit('fx', { kind: 'drop', from: uid, name: u.name, item: drop.id, rarity: drop.rarity, at: Date.now() });
    for (const s of socketsOf(room.id, uid)) { s.emit('stats', u.stats); s.emit('progress', r); }
    if (r.toLevel > r.fromLevel) room.emit('fx', { kind: 'levelup', from: uid, name: u.name, level: r.toLevel, at: Date.now() });
  }
  room.changed();
}

for (const o of OFFICIAL) {
  const r = await getRoom(o.id, { name: o.name, theme: o.theme, settings: o.settings, official: { prompt: o.prompt, blurb: o.blurb } });
  r.official = { prompt: o.prompt, blurb: o.blurb };
}

setInterval(() => { for (const r of rooms.values()) r.tick(); }, 500);
// Render's free plan puts the server to sleep after about 15 quiet minutes, which
// would freeze a round while everyone's phone is locked, and make the next person wait.
// So it knocks on its own front door every 10 minutes, except at night (see awake.js).
// A running round keeps it awake at night too.
const SELF_URL = process.env.RENDER_EXTERNAL_URL;
if (SELF_URL) setInterval(() => {
  const busy = [...rooms.values()].some(r => (r.phase === 'focus' || r.phase === 'break') && [...r.members.values()].some(m => m.online || m.inRoundSince));
  if (busy || !napTime()) fetch(SELF_URL.replace(/\/$/, '') + '/healthz').catch(() => {});
}, 10 * 60000).unref();
setInterval(() => { for (const [id, r] of rooms) if (r.members.size === 0 && !r.gone.size && !r.official) { store.putRoom(r.save()); rooms.delete(id); } }, 5 * 60000);

// who is online, and where, so friends can find each other
const userSockets = new Map(); // userId -> Set(socket)
const where = new Map();       // userId -> roomId
async function friendList(u) {
  const list = [];
  for (const id of u.friends || []) {
    const f = await store.getUser(id); if (!f || f.deleted) continue;
    const shows = cleanPrivacy(f.privacy).showOnline;
    const rid = shows ? where.get(id) : '', r = rid && rooms.get(rid);
    const days = f.stats?.days || {}, wk = Date.now() - 7 * 86400000;
    const week = Object.entries(days).filter(([k]) => new Date(k + 'T12:00:00Z').getTime() > wk).reduce((a, [, v]) => a + v, 0);
    list.push({ id, name: f.name, color: f.avatar?.color || '#f2a65a', level: levelFromXp(f.stats?.xp || 0), week: Math.round(week), streak: f.stats?.days ? streak({ days }, new Date().toISOString().slice(0, 10)) : 0, online: shows && userSockets.has(id), seen: shows ? (userSockets.has(id) ? Date.now() : f.lastSeen || 0) : 0, pinged: (u.pinged || {})[id] || 0, roomId: rid || '', roomName: r?.name || '', focusing: !!(r && r.phase === 'focus' && !r.pausedLeft && r.members.get(id)?.inRoundSince), endsAt: r?.phase === 'focus' && !r.pausedLeft ? r.endsAt : 0, avatar: f.avatar, pic: cleanPic(f.pic), picture: photo(f), about: f.about || '' });
  }
  const reqs = [];
  for (const id of u.friendReqs || []) { const f = await store.getUser(id); if (f && !f.deleted) reqs.push({ id, name: f.name }); }
  return { friends: list, requests: reqs };
}
async function sendFriends(uid) {
  const u = await store.getUser(uid); if (!u) return;
  const data = await friendList(u);
  for (const s of userSockets.get(uid) || []) s.emit('friends', data);
}
const tellFriends = async u => { for (const id of u.friends || []) if (userSockets.has(id)) await sendFriends(id); };

// Load the account before the connection opens. Doing it inside the
// connection handler meant the first events (create, join) could arrive
// before their handlers existed and were silently lost, which showed up
// as "No answer from the server" right after each deploy.
const recentCreates = new Map();
io.use(async (socket, next) => {
  try {
    const auth = verify(socket.handshake.auth?.token);
    const user = auth && await store.getUser(auth.id);
    if (!user || user.deleted) return next(Object.assign(new Error('signin'), { data: { fatal: 'Please sign in again.' } }));
    socket.data.user = user;
    next();
  } catch (e) { console.error('socket auth', e); next(new Error('busy')); }
});

io.on('connection', socket => {
  const ip = (socket.handshake.headers['x-forwarded-for'] || '').split(',')[0].trim() || socket.handshake.address;
  ipSockets.set(ip, (ipSockets.get(ip) || 0) + 1);
  socket.on('disconnect', () => { const n = (ipSockets.get(ip) || 1) - 1; n > 0 ? ipSockets.set(ip, n) : ipSockets.delete(ip); });
  const user = socket.data.user;
  fillStats(user);
  socket.data.userId = user.id;
  if ((userSockets.get(user.id)?.size || 0) >= 6) { socket.emit('fatal', 'You have Bloomodoro open in too many places. Close a tab and try again.'); socket.disconnect(true); return; }
  if (!userSockets.has(user.id)) userSockets.set(user.id, new Set());
  userSockets.get(user.id).add(socket);
  let room = null;
  let bucket = 20, last = Date.now();
  const limited = () => { const now = Date.now(); bucket = Math.min(20, bucket + (now - last) / 300); last = now; if (bucket < 1) return true; bucket -= 1; return false; };
  // Never let one bad message take the server down.
  const on = (ev, fn) => socket.on(ev, async (...args) => { try { await fn(...args); } catch (e) { console.error(ev, e); } });

  // Leaving a world, unless it's still open somewhere else, like another tab.
  const quitRoom = () => { const old = room; room = null; socket.leave(old.id); if (!socketsOf(old.id, user.id).length) old.leave(user.id); };

  socket.on('tsync', (t0, ack) => typeof ack === 'function' && ack(Date.now()));

  on('create', async (opts = {}, ack) => {
    if (typeof ack !== 'function') return;
    // a retried request (slow network) gets the same world back, not a second one
    const nonce = typeof opts.nonce === 'string' ? opts.nonce.slice(0, 24) : '';
    const seen = nonce && recentCreates.get(user.id + ':' + nonce);
    if (seen) return ack({ id: seen });
    if (limited()) return ack({ error: 'Slow down a little and try again in a moment.' });
    const wn = moderate(cut(opts.name || `${user.name}'s garden`, 40), { where: 'world' });
    if (!wn.ok) return ack({ error: wn.reason || 'Please pick another name.' });
    if (opts.isPublic) { const why = await canListPublic(user); if (why) return ack({ error: why }); }
    const id = await newRoomId();
    if (nonce) { recentCreates.set(user.id + ':' + nonce, id); setTimeout(() => recentCreates.delete(user.id + ':' + nonce), 5 * 60000).unref?.(); }
    await getRoom(id, { name: wn.text, theme: THEMES.includes(opts.theme) ? opts.theme : 'meadow', hostId: user.id, isPublic: !!opts.isPublic, settings: opts.quick ? { focusMin: 1, shortMin: 1 } : null });
    ack({ id });
  });

  let badJoins = 0;
  on('join', async (opts = {}, ack) => {
    if (typeof ack !== 'function' || limited()) return;
    const rid = String(opts.roomId || '').toLowerCase();
    const r = /^[a-z0-9]{4,12}$/.test(rid) ? await getRoom(rid) : null;
    if (!r) {
      // guessing world codes gets you cut off
      if (++badJoins > 8) { socket.emit('fatal', 'Too many wrong links. Please check the invite and reload.'); return socket.disconnect(true); }
      return ack({ error: 'That garden link has expired or never existed.' });
    }
    const why = r.canJoin(user.id);
    if (why) return ack({ error: why });
    if (room && room !== r) quitRoom();
    room = r;
    socket.join(r.id);
    if (opts.name) { const nm = moderate(cut(opts.name, 24), { where: 'name' }); if (nm.ok) user.name = nm.text; }
    const lv = level(user);
    if (opts.avatar) user.avatar = cleanAvatar(opts.avatar, lv, user.stats.badges, owned(user.stats));
    if (!r.official) user.rooms = [...(user.rooms || []).filter(x => x !== r.id), r.id].slice(-24);
    user.roomNames = { ...(user.roomNames || {}), [r.id]: r.name };
    user.roomAt = Object.fromEntries(Object.entries({ ...(user.roomAt || {}), [r.id]: Date.now() }).filter(([k]) => (user.rooms || []).includes(k) || k === r.id));
    const day = localTime(+opts.tz || 0).toISOString().slice(0, 10);
    const newbie = lv < 2 && Date.now() - (user.created || 0) < 24 * 3600000;
    const m = r.join({ id: user.id, name: user.name, avatar: user.avatar, todayMin: user.stats.days[day] || 0, level: lv, badges: user.stats.badges, owned: owned(user.stats), newbie, blocked: user.blocked, pic: cleanPic(user.pic), picture: photo(user), about: user.about || '', strict: typeof opts.strict === 'boolean' ? opts.strict : undefined, stayed: opts.stayed === true, locked: opts.locked === true });
    if (m && typeof opts.tag === 'string') r.act(user.id, { type: 'tag', tag: opts.tag });
    if (!m) { socket.leave(r.id); room = null; return ack({ error: 'You can’t join this world.' }); }
    socket.data.kickedFrom = null;
    m.tz = +opts.tz || 0;
    where.set(user.id, r.id);
    store.putUser(user);
    tellFriends(user).catch(() => {});
    ack({ state: r.snapshot(), stats: user.stats, me: user.id });
  });

  on('act', async msg => {
    if (!room || !msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;
    if (socket.data.kickedFrom === room.id || !room.members.has(user.id)) { room = null; return; }
    if (msg.type === 'block' || msg.type === 'report') {
      const id = String(msg.to || '').slice(0, 80); if (!id || id === user.id) return;
      const them = room.members.get(id);
      if (msg.type === 'report' && them && rate('report:' + user.id, 20, 3600000)) inTurn(() => report('person', { by: user.id, about: id, name: them.name, room: room.id, why: String(msg.why || '').slice(0, 40), text: [them.about && 'About: ' + them.about, them.intent && 'Working on: ' + them.intent, ...(them.said || [])].filter(Boolean).join('\n') }));
      await setBlock(user, id, msg.type === 'report' || !!msg.on, them?.name || room.board.find(p => p.uid === id)?.name);
    }
    if (msg.type === 'reportPost') {
      const p = room.board.find(x => x.id === msg.id);
      if (p && p.uid !== user.id && !p.reports?.includes(user.id) && rate('report:' + user.id, 20, 3600000)) inTurn(() => report('post', { by: user.id, about: p.uid, name: p.name, room: room.id, text: p.text, post: p.id }));
    }
    if (msg.type === 'move') { const now = Date.now(); if (now - (socket.data.lastMove || 0) < 60) return; socket.data.lastMove = now; }
    else if (limited()) return;
    if (msg.type === 'public' && msg.value && room.hostId === user.id) {
      const why = await canListPublic(user, room.id);
      if (why) return socket.emit('fx', { kind: 'denied', to: user.id, text: why, at: Date.now() });
    }
    if (msg.type === 'avatar') {
      user.avatar = cleanAvatar(msg.avatar, level(user), user.stats.badges, owned(user.stats));
      if (msg.name) { const nm = moderate(cut(msg.name, 24), { where: 'name' }); if (nm.ok) user.name = nm.text; }
      store.putUser(user);
    }
    room.act(user.id, msg);
    const m = room.members.get(user.id);
    const day = localTime(m?.tz).toISOString().slice(0, 10);
    // kind gestures count toward today's quests
    if (['highfive', 'cheerAll', 'cheerPost'].includes(msg.type) || (msg.type === 'react' && msg.emoji === '💛')) {
      bumpDaily(user.stats, day, 'social');
      const from = level(user), q = claimQuests(user.stats, user.id, day);
      store.putUser(fillStats(user));
      if (q.fresh.length) { socket.emit('stats', user.stats); socket.emit('progress', { fromLevel: from, toLevel: level(user), newBadges: [], unlocks: [], quests: q }); }
    }
    // strict mode: a gentle alert when you've left the app mid-round
    if (msg.type === 'away' && msg.away && m?.vow && !m.broke && room.phase === 'focus') {
      const r = room;
      setTimeout(() => { if (m.hidden && r.phase === 'focus' && !r.pausedLeft && m.vow && !m.broke && !m.phoneLocked) pushTo(user.id, { title: 'Your bloom is waiting 🌱', body: 'Come back in the next few seconds to keep this round.', url: '/?room=' + r.id }).catch(() => {}); }, 15000);
    }
  });

  on('goal', (min) => { if (limited()) return; const g = Math.round(+min); if (g >= 15 && g <= 600) { user.stats.goal = g; store.putUser(user); socket.emit('stats', user.stats); } });
  on('reflect', (feel) => {
    if (limited() || !['great', 'okay', 'meh'].includes(feel)) return;
    user.stats.feel = { great: 0, okay: 0, meh: 0, ...(user.stats.feel || {}) };
    user.stats.feel[feel]++; store.putUser(user);
  });

  on('friends:get', async (_, ack) => { if (typeof ack !== 'function' || limited()) return; ack(await friendList(user)); });
  on('friend:add', async to => {
    if (limited() || !rate('friend:' + user.id, 20, 3600000)) return;
    const t = await store.getUser(String(to).slice(0, 40)); if (!t || t.deleted || t.id === user.id || (t.blocked || []).includes(user.id)) return;
    const pol = cleanPrivacy(t.privacy).friendReq;
    if (pol === 'nobody' || (pol === 'shared' && !(t.rooms || []).some(r => (user.rooms || []).includes(r)))) return socket.emit('fx', { kind: 'denied', to: user.id, text: `${t.name} isn’t taking friend requests right now.`, at: Date.now() });
    user.friends ||= []; t.friendReqs ||= []; user.friendReqs ||= [];
    if (user.friends.includes(t.id)) return;
    if (user.friendReqs.includes(t.id)) { // they asked first: you're friends now
      user.friendReqs = user.friendReqs.filter(x => x !== t.id);
      user.friends.push(t.id); (t.friends ||= []).push(user.id);
    } else if (!t.friendReqs.includes(user.id)) t.friendReqs = [...t.friendReqs, user.id].slice(-30);
    store.putUser(user); store.putUser(t);
    await sendFriends(user.id); await sendFriends(t.id);
    for (const s of userSockets.get(t.id) || []) s.emit('friendRequest', { from: user.id, name: user.name });
  });
  // scanning someone's QR card: you're friends straight away
  on('friend:code', async (code, ack) => {
    if (limited()) return;
    const id = fromFriendCode(code); const f = id && await store.getUser(id);
    const reply = typeof ack === 'function' ? ack : () => {};
    if (!f || f.deleted) return reply({ error: 'That friend code has expired.' });
    if (f.id === user.id) return reply({ error: 'That’s your own code.' });
    if ((f.blocked || []).includes(user.id)) return reply({ error: 'You can’t add this person.' });
    user.friends = [...new Set([...(user.friends || []), f.id])]; f.friends = [...new Set([...(f.friends || []), user.id])];
    user.friendReqs = (user.friendReqs || []).filter(x => x !== f.id); f.friendReqs = (f.friendReqs || []).filter(x => x !== user.id);
    store.putUser(user); store.putUser(f);
    await sendFriends(user.id); await sendFriends(f.id);
    for (const s of userSockets.get(f.id) || []) s.emit('friendRequest', { from: user.id, name: user.name, added: true });
    reply({ ok: true, name: f.name });
  });
  on('friend:accept', async from => {
    if (limited()) return;
    const f = await store.getUser(String(from)); if (!f || !(user.friendReqs || []).includes(f.id)) return;
    user.friendReqs = user.friendReqs.filter(x => x !== f.id);
    user.friends = [...new Set([...(user.friends || []), f.id])]; f.friends = [...new Set([...(f.friends || []), user.id])];
    store.putUser(user); store.putUser(f);
    await sendFriends(user.id); await sendFriends(f.id);
  });
  on('friend:decline', async from => { if (limited()) return; user.friendReqs = (user.friendReqs || []).filter(x => x !== String(from)); store.putUser(user); await sendFriends(user.id); });
  on('friend:remove', async id => {
    if (limited()) return;
    const f = await store.getUser(String(id));
    user.friends = (user.friends || []).filter(x => x !== String(id)); store.putUser(user);
    if (f) { f.friends = (f.friends || []).filter(x => x !== user.id); store.putUser(f); await sendFriends(f.id); }
    await sendFriends(user.id);
  });
  // A gentle "come focus with me" for a friend who hasn't been around. One per
  // friend every 12 hours, a few a day, and never to someone who blocked you.
  on('friend:ping', async (to, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    if (limited()) return reply({ error: 'Slow down a little and try again.' });
    const f = await store.getUser(String(to || '').slice(0, 40));
    if (!f || f.deleted || !(user.friends || []).includes(f.id)) return reply({ error: 'You can only ping friends.' });
    if ((f.blocked || []).includes(user.id)) return reply({ ok: true }); // quietly drop it
    user.pinged = Object.fromEntries(Object.entries(user.pinged || {}).filter(([, at]) => Date.now() - at < 3 * 3600000));
    if (user.pinged[f.id]) return reply({ error: `You pinged ${f.name} recently. Give it a little while.` });
    if (!rate('ping:' + user.id, 12, 24 * 3600000)) return reply({ error: 'That’s plenty of pings for today.' });
    user.pinged[f.id] = Date.now(); store.putUser(user);
    const rid = where.get(user.id);
    const url = rid ? '/?room=' + rid : '/';
    await pushTo(f.id, { title: `${user.name} wants to focus with you 🌱`, body: rid ? 'Tap to join their world.' : 'Open Bloomodoro and grow something together.', url }).catch(() => {});
    for (const s of userSockets.get(f.id) || []) s.emit('friendPing', { from: user.id, name: user.name, roomId: rid || '' });
    reply({ ok: true, name: f.name });
  });

  // Invite a friend into the world you're in: a notification with a Join button.
  const invitedAt = new Map();
  on('friend:invite', async (to, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    if (limited()) return reply({ error: 'Slow down a little and try again.' });
    const rid = where.get(user.id), r = rid && rooms.get(rid);
    if (!r) return reply({ error: 'Open a world first, then invite friends into it.' });
    const f = await store.getUser(String(to || '').slice(0, 40));
    if (!f || f.deleted || !(user.friends || []).includes(f.id)) return reply({ error: 'You can only invite friends.' });
    if (r.members.get(f.id)?.online) return reply({ error: `${f.name} is already here.` });
    if ((f.blocked || []).includes(user.id)) return reply({ ok: true, name: f.name });
    if (Date.now() - (invitedAt.get(f.id + rid) || 0) < 5 * 60000) return reply({ error: `You invited ${f.name} a moment ago.` });
    if (!rate('invite:' + user.id, 30, 24 * 3600000)) return reply({ error: 'That’s plenty of invites for today.' });
    invitedAt.set(f.id + rid, Date.now());
    // a locked world still lets in someone the host invited
    if (r.locked && r.hostId === user.id && !r.allow.includes(f.id)) r.allow.push(f.id);
    await pushTo(f.id, { title: `${user.name} invited you to ${r.name} 🌱`, body: r.phase === 'focus' ? 'They’re focusing now. Tap to join them.' : 'Tap to hop in and focus together.', url: '/?room=' + rid }).catch(() => {});
    for (const s of userSockets.get(f.id) || []) s.emit('friendInvite', { from: user.id, name: user.name, roomId: rid, roomName: r.name });
    reply({ ok: true, name: f.name });
  });

  on('tutorialDone', () => {
    if (user.stats.tutorial) return;
    user.stats.tutorial = true;
    const before = levelFromXp(user.stats.xp || 0);
    user.stats.xp = (user.stats.xp || 0) + 15;
    store.putUser(fillStats(user));
    socket.emit('stats', user.stats);
    socket.emit('progress', { fromLevel: before, toLevel: levelFromXp(user.stats.xp), newBadges: [], unlocks: [], bonus: 15 });
  });

  on('leave', () => { if (room) { quitRoom(); where.delete(user.id); tellFriends(user).catch(() => {}); } });
  on('disconnect', () => {
    userSockets.get(user.id)?.delete(socket);
    if (user.deleted) { if (!userSockets.get(user.id)?.size) userSockets.delete(user.id); where.delete(user.id); return; }
    if (!userSockets.get(user.id)?.size) { userSockets.delete(user.id); where.delete(user.id); user.lastSeen = Date.now(); store.putUser(user); tellFriends(user).catch(() => {}); }
    if (!room) return;
    if (!socketsOf(room.id, user.id).length) room.drop(user.id);
  });
});

process.on('uncaughtException', e => console.error('uncaught', e));
// On shutdown (every deploy), save every live world with its running round,
// tell people we'll be right back, and write everything out.
let stopping = false;
async function shutdown() {
  if (stopping) return; stopping = true;
  for (const r of rooms.values()) { try { store.putRoom(r.save()); } catch {} }
  try { io.emit('fx', { kind: 'system', text: 'Bloomodoro is updating. Your round is saved and you’ll reconnect in a moment.', at: Date.now() }); } catch {}
  try { await store.save(); } catch (e) { console.error('final save', e); }
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
server.listen(PORT, () => console.log(`Bloomodoro Worlds on http://localhost:${PORT}`));
