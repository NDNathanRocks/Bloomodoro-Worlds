// Eggs and strict mode through the real server: real accounts, saved data and restarts.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { io } from 'socket.io-client';
import { xpForLevel } from '../public/js/progression.js';

const PORT = 7000 + Math.floor(Math.random() * 800), BASE = `http://127.0.0.1:${PORT}`, H = 3600000;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const dir = mkdtempSync(path.join(tmpdir(), 'bloom-nest-')), file = path.join(dir, 'store.json');
let srv; const socks = [];
async function boot() {
  srv = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, DATABASE_URL: '', SESSION_SECRET: 'test-secret', APPLE_TEAM_ID: 'TEAM123456' }, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(BASE + '/healthz')).ok) return; } catch {} await sleep(100); }
  throw new Error('server did not start');
}
const stop = async () => { if (srv && srv.exitCode == null && srv.signalCode == null) { const gone = once(srv, 'exit'); srv.kill('SIGKILL'); await gone; } };
// Stop the server, change what it saved, and start it again.
const edit = async fn => { await sleep(1600); await stop(); const d = JSON.parse(readFileSync(file, 'utf8')); fn(d); writeFileSync(file, JSON.stringify(d)); await boot(); };
before(boot);
after(async () => { socks.forEach(s => s.close()); await stop(); rmSync(dir, { recursive: true, force: true }); });

const post = async (p, body, token) => { const r = await fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) }); return { status: r.status, ...(await r.json()) }; };
const me = async token => (await (await fetch(BASE + '/api/me', { headers: { authorization: 'Bearer ' + token } })).json()).user;
const guest = name => post('/api/auth/guest', { name });
const connect = async token => { const s = io(BASE, { auth: { token }, transports: ['websocket'], forceNew: true, reconnection: false }); socks.push(s); await once(s, 'connect'); return s; };
const call = (s, ev, arg) => new Promise(r => s.emit(ev, arg, r));
const wait = (s, ev, pred = () => true, ms = 9000) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('timeout ' + ev)), ms); const h = d => { if (pred(d)) { clearTimeout(t); s.off(ev, h); res(d); } }; s.on(ev, h); });
const MIN = 60000, sent = (o = {}) => ({ at: Date.now() - 1000, minutes: 25, strict: false, tag: '', room: '', ...o });

test('an egg is found, waits its real hours on the server, and hatches into a pet you can wear', async () => {
  const a = await guest('Ana'), uid = a.user.id;
  assert.deepEqual(a.user.stats.nest.pets, ['chick']);
  const r = await post('/api/offline', { rounds: [sent()], tz: 0 }, a.token);
  assert.equal(r.eggs.length, 1); const egg = r.eggs[0];
  assert.ok(Math.abs(egg.start - Date.now()) < 5000);
  assert.equal((await post('/api/egg/hatch', { id: egg.id }, a.token)).status, 400, 'not yet');
  assert.equal((await post('/api/egg/hatch', { id: egg.id })).status, 401);
  await edit(d => { d.users[uid].stats.nest.eggs[0].start -= 4 * H; });
  const two = await Promise.all([post('/api/egg/hatch', { id: egg.id }, a.token), post('/api/egg/hatch', { id: egg.id }, a.token)]);
  assert.deepEqual(two.map(x => x.status).sort(), [200, 400], 'tapping twice hatches it once');
  const { pet } = two.find(x => x.hatched).hatched;
  assert.ok((await me(a.token)).stats.nest.pets.includes(pet));
  const s = await connect(a.token), id = (await call(s, 'create', { name: 'Nest', theme: 'meadow' })).id;
  const j = await call(s, 'join', { roomId: id, avatar: { pet } }); assert.equal(j.state.members[0].avatar.pet, pet);
  const k = await call(s, 'join', { roomId: id, avatar: { pet: 'moonwhale' } }); assert.equal(k.state.members[0].avatar.pet, 'none');
});

test('someone from before eggs keeps their pets', async () => {
  const a = await guest('Old Ollie');
  await edit(d => { const u = d.users[a.user.id]; u.stats.xp = xpForLevel(8); u.stats.badges = ['nightowl']; delete u.stats.nest; });
  const u = await me(a.token);
  assert.deepEqual([...u.stats.nest.pets].sort(), ['bunny', 'cat', 'chick', 'fox', 'owl']); assert.equal(u.stats.nest.eggs.length, 0);
});

test('leaving in strict mode wilts a plant, offline too, and the next strict round anywhere brings it back', async () => {
  const a = await guest('Stella'), s = await connect(a.token);
  const one = (await call(s, 'create', { name: 'One', theme: 'meadow' })).id, two = (await call(s, 'create', { name: 'Two', theme: 'frost' })).id;
  const wilted = async id => (await call(s, 'join', { roomId: id })).state.garden.plants.filter(p => p.wilted).length;
  assert.equal(await wilted(one), 0);
  await post('/api/offline', { rounds: [sent({ at: Date.now() - 40 * MIN, broke: true, strict: true, room: one })], tz: 0 }, a.token);
  assert.equal(await wilted(one), 1); assert.equal((await me(a.token)).stats.sessions, 0, 'and it does not count');
  await post('/api/offline', { rounds: [sent({ room: two })], tz: 0 }, a.token);
  assert.equal(await wilted(one), 1, 'a gentle round does not');
  await post('/api/offline', { rounds: [sent({ at: Date.now() - 80 * MIN, strict: true, room: two })], tz: 0 }, a.token);
  assert.equal(await wilted(one), 0);
});

test('the phone can say it was locked, and strict survives a reconnect', async () => {
  const a = await guest('Lock'), s = await connect(a.token), id = (await call(s, 'create', { name: 'Lock', theme: 'meadow' })).id;
  await call(s, 'join', { roomId: id, strict: true }); s.emit('act', { type: 'start' }); await wait(s, 'state', x => x.phase === 'focus');
  s.emit('act', { type: 'away', away: true }); await wait(s, 'state', x => x.members[0].status === 'away');
  const locked = wait(s, 'state', x => x.members[0].phoneLocked);
  assert.equal((await post('/api/locked', { room: id }, a.token)).status, 200); await locked;
  assert.equal((await post('/api/locked', { room: id })).status, 401);
  s.close(); await sleep(300);
  const t = await connect(a.token), j = await call(t, 'join', { roomId: id, strict: true, stayed: true });
  const m = j.state.members[0]; assert.ok(m.strict && m.vow && !m.broke);
});

test('going to another world leaves the first one, so a round is never counted twice', async () => {
  const a = await guest('Hopper'), s = await connect(a.token);
  const one = (await call(s, 'create', { name: 'One', theme: 'meadow', quick: true })).id, two = (await call(s, 'create', { name: 'Two', theme: 'frost' })).id;
  await call(s, 'join', { roomId: one }); await call(s, 'join', { roomId: two });
  const b = await connect((await guest('Watcher')).token);
  assert.deepEqual((await call(b, 'join', { roomId: one })).state.members.map(m => m.name), ['Watcher']);
});

test('iPhones are told which links open the app', async () => {
  const r = await fetch(BASE + '/.well-known/apple-app-site-association');
  assert.match(r.headers.get('content-type'), /json/);
  assert.deepEqual((await r.json()).applinks.details[0].appIDs, ['TEAM123456.com.bloomodoro.worlds']);
});

test('friends hear when you start focusing, and your worlds show this week’s goal', async () => {
  const [a, b] = await Promise.all([guest('Fern'), guest('Moss')]);
  await edit(d => { d.users[a.user.id].friends = [b.user.id]; d.users[b.user.id].friends = [a.user.id]; });
  const [sa, sb] = await Promise.all([connect(a.token), connect(b.token)]);
  const { id } = await call(sa, 'create', { name: 'Together', theme: 'meadow' }); await call(sa, 'join', { roomId: id });
  const heard = wait(sb, 'friends', f => f.friends[0]?.focusing);
  sa.emit('act', { type: 'weekGoal', min: 600 }); sa.emit('act', { type: 'start' });
  const f = (await heard).friends[0]; assert.ok(f.endsAt > Date.now() + 20 * MIN);
  const list = await (await fetch(BASE + '/api/myworlds', { headers: { authorization: 'Bearer ' + a.token } })).json();
  assert.equal(list.worlds[0].week.goal, 600); assert.equal(list.worlds[0].week.min, 0);
});
