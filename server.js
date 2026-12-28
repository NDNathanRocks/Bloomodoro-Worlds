// Focus Garden server: serves the web app, runs shared rooms over Socket.IO,
// verifies Google sign-in, and keeps stats, levels and gardens in the store.
import express from 'express';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { OAuth2Client } from 'google-auth-library';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RoomCore, THEMES, emptyStats, cleanAvatar, creditRound } from './public/js/room.js';
import { levelFromXp, PUBLIC_WORLD_LEVEL, PUBLIC_WORLD_LIMIT } from './public/js/progression.js';
import { moderate } from './public/js/moderation.js';
import { openStore } from './store.js';
import webpush from 'web-push';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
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
const google = GOOGLE_CLIENT_ID ? new OAuth2Client(GOOGLE_CLIENT_ID) : null;

async function userRecord(id, defaults = {}) {
  let u = await store.getUser(id);
  if (!u) { u = { id, name: defaults.name || 'Friend', avatar: null, stats: emptyStats(), rooms: [], created: Date.now() }; store.putUser(u); }
  u.stats = { ...emptyStats(), ...u.stats };
  return u;
}
const level = u => levelFromXp(u.stats.xp || 0);
function publicUser(u) {
  return { id: u.id, name: u.name, avatar: u.avatar, stats: u.stats, picture: u.picture || '', google: u.id.startsWith('g_'), rooms: (u.rooms || []).slice(-8), roomNames: u.roomNames || {} };
}

// ---------------------------------------------------------------- http
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '20kb' }));
app.use((req, res, next) => { res.set('X-Content-Type-Options', 'nosniff'); res.set('Referrer-Policy', 'strict-origin-when-cross-origin'); next(); });
const wrap = fn => (req, res) => fn(req, res).catch(e => { console.error(e); res.status(500).json({ error: 'Something went wrong on the server.' }); });

app.get('/api/config', (req, res) => res.json({ googleClientId: GOOGLE_CLIENT_ID, live: true, store: store.kind }));

app.post('/api/auth/google', wrap(async (req, res) => {
  if (!google) return res.status(400).json({ error: 'Google sign-in is not set up on this server yet.' });
  let p;
  try { p = (await google.verifyIdToken({ idToken: req.body?.credential, audience: GOOGLE_CLIENT_ID })).getPayload(); }
  catch { return res.status(401).json({ error: 'That Google sign-in could not be verified.' }); }
  const u = await userRecord('g_' + p.sub, { name: (p.given_name || p.name || 'Friend').slice(0, 24) });
  u.picture = p.picture || '';
  // Carry a guest's progress over the first time they sign in with Google.
  const guest = verify(req.body?.guestToken);
  if (guest?.kind === 'guest' && guest.id !== u.id && !u.mergedFrom) {
    const g = await store.getUser(guest.id);
    if (g && (g.stats?.xp || 0) > (u.stats.xp || 0)) { u.stats = g.stats; u.avatar = g.avatar; u.rooms = [...new Set([...(g.rooms || []), ...(u.rooms || [])])]; u.mergedFrom = guest.id; }
  }
  store.putUser(u);
  res.json({ token: sign({ id: u.id, kind: 'google', iat: Date.now() }), user: publicUser(u) });
}));

app.post('/api/auth/guest', wrap(async (req, res) => {
  const prev = verify(req.body?.token);
  const id = prev?.id || 'u_' + crypto.randomBytes(9).toString('base64url');
  const nm = moderate(String(req.body?.name || 'Friend').slice(0, 24), { where: 'name' });
  if (!nm.ok) return res.status(400).json({ error: nm.reason || 'Please pick a name.' });
  const u = await userRecord(id, { name: nm.text });
  if (prev && u.name !== nm.text) u.name = nm.text;
  store.putUser(u);
  res.json({ token: prev ? req.body.token : sign({ id, kind: 'guest', iat: Date.now() }), user: publicUser(u) });
}));

app.get('/api/me', wrap(async (req, res) => {
  const t = verify((req.get('authorization') || '').replace(/^Bearer /, ''));
  const u = t && await store.getUser(t.id);
  if (!u) return res.status(401).json({ error: 'signed out' });
  u.stats = { ...emptyStats(), ...u.stats };
  res.json({ user: publicUser(u) });
}));

async function authUser(req) {
  const t = verify((req.get('authorization') || '').replace(/^Bearer /, ''));
  return t ? await store.getUser(t.id) : null;
}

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

app.get('/api/push/key', (req, res) => res.json({ key: vapid.publicKey }));
app.post('/api/push/subscribe', wrap(async (req, res) => {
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

app.get('/healthz', (req, res) => res.send('ok'));
app.get(/^\/r\/([A-Za-z0-9]{4,12})$/, (req, res) => res.redirect(302, '/?room=' + req.params[0].toLowerCase()));
// The page names its files with this version, so a new deploy never mixes with an old cached style.
const VERSION = (process.env.RENDER_GIT_COMMIT || String(Date.now())).slice(0, 10);
const indexHtml = (await import('node:fs')).readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8').replaceAll('__V__', VERSION);
app.get(['/', '/index.html'], (req, res) => { res.set('Cache-Control', 'no-cache'); res.type('html').send(indexHtml); });
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '1h', setHeaders(res, p) { if (/(\.html|\.js|\.css|\.webmanifest)$/.test(p)) res.set('Cache-Control', 'no-cache'); else if (/\.woff2$/.test(p)) res.set('Cache-Control', 'public, max-age=31536000, immutable'); } }));

// ---------------------------------------------------------------- rooms
const server = createServer(app);
const io = new Server(server, { pingInterval: 10000, pingTimeout: 20000, maxHttpBufferSize: 1e5 });
const rooms = new Map();

async function newRoomId() {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  for (;;) {
    const id = Array.from(crypto.randomBytes(6), b => abc[b % abc.length]).join('');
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
    if (type === 'state') { io.to(id).emit('state', data); store.putRoom(room.save()); }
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
    else if (type === 'focusDone') creditFocus(room, data).catch(e => console.error('credit', e));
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

async function creditFocus(room, { minutes, members, groupSize }) {
  for (const uid of members) {
    const u = await store.getUser(uid);
    if (!u) continue;
    u.stats = { ...emptyStats(), ...u.stats };
    const lt = localTime(room.members.get(uid)?.tz);
    const r = creditRound(u.stats, { minutes, groupSize, day: lt.toISOString().slice(0, 10), localHour: lt.getUTCHours() });
    store.putUser(u);
    const m = room.members.get(uid);
    if (m) { m.level = r.toLevel; m.badges = u.stats.badges; }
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
setInterval(() => { for (const [id, r] of rooms) if (r.members.size === 0 && !r.official) { store.putRoom(r.save()); rooms.delete(id); } }, 5 * 60000);

// who is online, and where, so friends can find each other
const userSockets = new Map(); // userId -> Set(socket)
const where = new Map();       // userId -> roomId
async function friendList(u) {
  const list = [];
  for (const id of u.friends || []) {
    const f = await store.getUser(id); if (!f) continue;
    const rid = where.get(id), r = rid && rooms.get(rid);
    list.push({ id, name: f.name, color: f.avatar?.color || '#f2a65a', level: levelFromXp(f.stats?.xp || 0), online: userSockets.has(id), roomId: rid || '', roomName: r?.name || '' });
  }
  const reqs = [];
  for (const id of u.friendReqs || []) { const f = await store.getUser(id); if (f) reqs.push({ id, name: f.name }); }
  return { friends: list, requests: reqs };
}
async function sendFriends(uid) {
  const u = await store.getUser(uid); if (!u) return;
  const data = await friendList(u);
  for (const s of userSockets.get(uid) || []) s.emit('friends', data);
}
const tellFriends = async u => { for (const id of u.friends || []) if (userSockets.has(id)) await sendFriends(id); };

io.on('connection', async socket => {
  const auth = verify(socket.handshake.auth?.token);
  const user = auth && await store.getUser(auth.id);
  if (!user) { socket.emit('fatal', 'Please sign in again.'); socket.disconnect(true); return; }
  user.stats = { ...emptyStats(), ...user.stats };
  socket.data.userId = user.id;
  if (!userSockets.has(user.id)) userSockets.set(user.id, new Set());
  userSockets.get(user.id).add(socket);
  let room = null;
  let bucket = 20, last = Date.now();
  const limited = () => { const now = Date.now(); bucket = Math.min(20, bucket + (now - last) / 300); last = now; if (bucket < 1) return true; bucket -= 1; return false; };
  // Never let one bad message take the server down.
  const on = (ev, fn) => socket.on(ev, async (...args) => { try { await fn(...args); } catch (e) { console.error(ev, e); } });

  socket.on('tsync', (t0, ack) => typeof ack === 'function' && ack(Date.now()));

  on('create', async (opts = {}, ack) => {
    if (limited() || typeof ack !== 'function') return;
    const wn = moderate(String(opts.name || `${user.name}'s garden`).slice(0, 40), { where: 'world' });
    if (!wn.ok) return ack({ error: wn.reason || 'Please pick another name.' });
    if (opts.isPublic) { const why = await canListPublic(user); if (why) return ack({ error: why }); }
    const id = await newRoomId();
    await getRoom(id, { name: wn.text, theme: THEMES.includes(opts.theme) ? opts.theme : 'meadow', hostId: user.id, isPublic: !!opts.isPublic, settings: opts.quick ? { focusMin: 1, shortMin: 1 } : null });
    ack({ id });
  });

  on('join', async (opts = {}, ack) => {
    if (typeof ack !== 'function') return;
    const r = await getRoom(String(opts.roomId || '').toLowerCase());
    if (!r) return ack({ error: 'That garden link has expired or never existed.' });
    if (room && room !== r) { socket.leave(room.id); room.drop(user.id); }
    room = r;
    socket.join(r.id);
    if (opts.name) { const nm = moderate(String(opts.name).slice(0, 24), { where: 'name' }); if (nm.ok) user.name = nm.text; }
    const lv = level(user);
    if (opts.avatar) user.avatar = cleanAvatar(opts.avatar, lv, user.stats.badges);
    user.rooms = [...(user.rooms || []).filter(x => x !== r.id), r.id].slice(-8);
    user.roomNames = { ...(user.roomNames || {}), [r.id]: r.name };
    const day = localTime(+opts.tz || 0).toISOString().slice(0, 10);
    const m = r.join({ id: user.id, name: user.name, avatar: user.avatar, todayMin: user.stats.days[day] || 0, level: lv, badges: user.stats.badges });
    m.tz = +opts.tz || 0;
    where.set(user.id, r.id);
    store.putUser(user);
    tellFriends(user).catch(() => {});
    ack({ state: r.snapshot(), stats: user.stats, me: user.id });
  });

  on('act', async msg => {
    if (!room || !msg || typeof msg !== 'object') return;
    if (msg.type !== 'move' && limited()) return;
    if (msg.type === 'public' && msg.value && room.hostId === user.id) {
      const why = await canListPublic(user, room.id);
      if (why) return socket.emit('fx', { kind: 'denied', to: user.id, text: why, at: Date.now() });
    }
    if (msg.type === 'avatar') {
      user.avatar = cleanAvatar(msg.avatar, level(user), user.stats.badges);
      if (msg.name) { const nm = moderate(String(msg.name).slice(0, 24), { where: 'name' }); if (nm.ok) user.name = nm.text; }
      store.putUser(user);
    }
    room.act(user.id, msg);
  });

  on('goal', (min) => { const g = Math.round(+min); if (g >= 15 && g <= 600) { user.stats.goal = g; store.putUser(user); socket.emit('stats', user.stats); } });
  on('reflect', (feel) => {
    if (!['great', 'okay', 'meh'].includes(feel)) return;
    user.stats.feel = { great: 0, okay: 0, meh: 0, ...(user.stats.feel || {}) };
    user.stats.feel[feel]++; store.putUser(user);
  });

  on('friends:get', async (_, ack) => typeof ack === 'function' && ack(await friendList(user)));
  on('friend:add', async to => {
    const t = await store.getUser(String(to)); if (!t || t.id === user.id) return;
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
  on('friend:accept', async from => {
    const f = await store.getUser(String(from)); if (!f || !(user.friendReqs || []).includes(f.id)) return;
    user.friendReqs = user.friendReqs.filter(x => x !== f.id);
    user.friends = [...new Set([...(user.friends || []), f.id])]; f.friends = [...new Set([...(f.friends || []), user.id])];
    store.putUser(user); store.putUser(f);
    await sendFriends(user.id); await sendFriends(f.id);
  });
  on('friend:decline', async from => { user.friendReqs = (user.friendReqs || []).filter(x => x !== String(from)); store.putUser(user); await sendFriends(user.id); });
  on('friend:remove', async id => {
    const f = await store.getUser(String(id));
    user.friends = (user.friends || []).filter(x => x !== String(id)); store.putUser(user);
    if (f) { f.friends = (f.friends || []).filter(x => x !== user.id); store.putUser(f); await sendFriends(f.id); }
    await sendFriends(user.id);
  });
  on('tutorialDone', () => {
    if (user.stats.tutorial) return;
    user.stats.tutorial = true;
    const before = levelFromXp(user.stats.xp || 0);
    user.stats.xp = (user.stats.xp || 0) + 15;
    store.putUser(user);
    socket.emit('stats', user.stats);
    socket.emit('progress', { fromLevel: before, toLevel: levelFromXp(user.stats.xp), newBadges: [], unlocks: [], bonus: 15 });
  });

  on('leave', () => { if (room) { socket.leave(room.id); room.leave(user.id); room = null; where.delete(user.id); tellFriends(user).catch(() => {}); } });
  on('disconnect', () => {
    userSockets.get(user.id)?.delete(socket);
    if (!userSockets.get(user.id)?.size) { userSockets.delete(user.id); where.delete(user.id); tellFriends(user).catch(() => {}); }
    if (!room) return;
    if (!socketsOf(room.id, user.id).length) room.drop(user.id);
  });
});

process.on('uncaughtException', e => console.error('uncaught', e));
process.on('SIGTERM', async () => { try { await store.flush(); } catch {} process.exit(0); });
server.listen(PORT, () => console.log(`Bloomodoro Worlds on http://localhost:${PORT}`));
