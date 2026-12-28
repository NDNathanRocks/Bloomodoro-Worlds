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
import { levelFromXp } from './public/js/progression.js';
import { openStore } from './store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
if (!process.env.SESSION_SECRET) console.warn('SESSION_SECRET not set: sign-ins reset when the server restarts.');

const store = await openStore({ databaseUrl: process.env.DATABASE_URL, dataDir: process.env.DATA_DIR || path.join(__dirname, 'data') });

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
  const u = await userRecord(id, { name: String(req.body?.name || 'Friend').slice(0, 24) });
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

app.get('/healthz', (req, res) => res.send('ok'));
app.get(/^\/r\/([A-Za-z0-9]{4,12})$/, (req, res) => res.redirect(302, '/?room=' + req.params[0].toLowerCase()));
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '1h', setHeaders(res, p) { if (/(\.html|\.js|\.css|\.webmanifest)$/.test(p)) res.set('Cache-Control', 'no-cache'); } }));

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
  const room = new RoomCore({ id, name: create?.name, theme: create?.theme, saved });
  room.on((type, data) => {
    if (type === 'state') { io.to(id).emit('state', data); store.putRoom(room.save()); }
    else if (type === 'fx') io.to(id).emit('fx', data);
    else if (type === 'move') io.to(id).emit('move', data);
    else if (type === 'focusDone') creditFocus(room, data).catch(e => console.error('credit', e));
  });
  if (!saved) store.putRoom(room.save());
  rooms.set(id, room);
  return room;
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

setInterval(() => { for (const r of rooms.values()) r.tick(); }, 500);
setInterval(() => { for (const [id, r] of rooms) if (r.members.size === 0) { store.putRoom(r.save()); rooms.delete(id); } }, 5 * 60000);

io.on('connection', async socket => {
  const auth = verify(socket.handshake.auth?.token);
  const user = auth && await store.getUser(auth.id);
  if (!user) { socket.emit('fatal', 'Please sign in again.'); socket.disconnect(true); return; }
  user.stats = { ...emptyStats(), ...user.stats };
  socket.data.userId = user.id;
  let room = null;
  let bucket = 20, last = Date.now();
  const limited = () => { const now = Date.now(); bucket = Math.min(20, bucket + (now - last) / 300); last = now; if (bucket < 1) return true; bucket -= 1; return false; };
  // Never let one bad message take the server down.
  const on = (ev, fn) => socket.on(ev, async (...args) => { try { await fn(...args); } catch (e) { console.error(ev, e); } });

  socket.on('tsync', (t0, ack) => typeof ack === 'function' && ack(Date.now()));

  on('create', async (opts = {}, ack) => {
    if (limited() || typeof ack !== 'function') return;
    const id = await newRoomId();
    await getRoom(id, { name: String(opts.name || `${user.name}'s garden`).slice(0, 40), theme: THEMES.includes(opts.theme) ? opts.theme : 'meadow' });
    ack({ id });
  });

  on('join', async (opts = {}, ack) => {
    if (typeof ack !== 'function') return;
    const r = await getRoom(String(opts.roomId || '').toLowerCase());
    if (!r) return ack({ error: 'That garden link has expired or never existed.' });
    if (room && room !== r) { socket.leave(room.id); room.drop(user.id); }
    room = r;
    socket.join(r.id);
    if (opts.name) user.name = String(opts.name).slice(0, 24);
    const lv = level(user);
    if (opts.avatar) user.avatar = cleanAvatar(opts.avatar, lv, user.stats.badges);
    user.rooms = [...(user.rooms || []).filter(x => x !== r.id), r.id].slice(-8);
    user.roomNames = { ...(user.roomNames || {}), [r.id]: r.name };
    const day = localTime(+opts.tz || 0).toISOString().slice(0, 10);
    const m = r.join({ id: user.id, name: user.name, avatar: user.avatar, todayMin: user.stats.days[day] || 0, level: lv, badges: user.stats.badges });
    m.tz = +opts.tz || 0;
    store.putUser(user);
    ack({ state: r.snapshot(), stats: user.stats, me: user.id });
  });

  on('act', msg => {
    if (!room || !msg || typeof msg !== 'object') return;
    if (msg.type !== 'move' && limited()) return;
    if (msg.type === 'avatar') { user.avatar = cleanAvatar(msg.avatar, level(user), user.stats.badges); if (msg.name) user.name = String(msg.name).slice(0, 24); store.putUser(user); }
    room.act(user.id, msg);
  });

  on('goal', (min) => { const g = Math.round(+min); if (g >= 15 && g <= 600) { user.stats.goal = g; store.putUser(user); socket.emit('stats', user.stats); } });
  on('reflect', (feel) => {
    if (!['great', 'okay', 'meh'].includes(feel)) return;
    user.stats.feel = { great: 0, okay: 0, meh: 0, ...(user.stats.feel || {}) };
    user.stats.feel[feel]++; store.putUser(user);
  });

  on('leave', () => { if (room) { socket.leave(room.id); room.leave(user.id); room = null; } });
  on('disconnect', () => {
    if (!room) return;
    if (!socketsOf(room.id, user.id).length) room.drop(user.id);
  });
});

process.on('uncaughtException', e => console.error('uncaught', e));
process.on('SIGTERM', async () => { try { await store.flush(); } catch {} process.exit(0); });
server.listen(PORT, () => console.log(`Bloomodoro Worlds on http://localhost:${PORT}`));
