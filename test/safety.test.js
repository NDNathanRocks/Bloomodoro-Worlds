// Signing in with Apple, rounds done offline, blocking, reports and deleting an account,
// against the real server with a throwaway data folder.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { io } from 'socket.io-client';
import { verifyApple, sha256 } from '../signin.js';

const PORT = 5000 + Math.floor(Math.random() * 800), BASE = `http://127.0.0.1:${PORT}`, ADMIN = 'a-long-test-admin-key';
const dir = mkdtempSync(path.join(tmpdir(), 'bloom-safe-'));
let srv, staying; // one address may only make a few new players an hour, so one is used twice
before(async () => {
  srv = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, DATABASE_URL: '', SESSION_SECRET: 'test-secret', ADMIN_KEY: ADMIN, SUPPORT_EMAIL: 'help@example.com' }, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(BASE + '/healthz')).ok) return; } catch {} await new Promise(r => setTimeout(r, 100)); }
  throw new Error('server did not start');
});
after(async () => { if (srv) { const gone = new Promise(r => srv.once('exit', r)); srv.kill(); await gone; } rmSync(dir, { recursive: true, force: true }); });

const post = async (p, body, token) => { const r = await fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) }); return { status: r.status, ...(await r.json()) }; };
const guest = name => post('/api/auth/guest', { name });
const connect = token => new Promise((ok, no) => { const s = io(BASE, { auth: { token }, transports: ['websocket'], extraHeaders: { origin: BASE }, reconnection: false }); s.once('connect', () => ok(s)); s.once('connect_error', no); });
const call = (s, ev, arg) => new Promise(r => s.emit(ev, arg, r));
const nap = ms => new Promise(r => setTimeout(r, ms));
const reports = async () => (await (await fetch(BASE + '/api/admin/reports', { headers: { authorization: 'Bearer ' + ADMIN } })).json()).reports;

test('only a fresh Apple token made for this app and this sign-in is accepted', async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const enc = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const make = (body = {}, head = {}) => { const t = `${enc({ alg: 'RS256', kid: 'k1', ...head })}.${enc({ iss: 'https://appleid.apple.com', aud: 'app', sub: 'person', exp: Date.now() / 1000 + 60, nonce: sha256('n1'), ...body })}`; return `${t}.${crypto.sign('RSA-SHA256', Buffer.from(t), privateKey).toString('base64url')}`; };
  const opts = { nonce: 'n1', audience: 'app', getKeys: async () => [{ ...publicKey.export({ format: 'jwk' }), kid: 'k1' }] };
  assert.equal(await verifyApple(make(), opts), 'person');
  for (const [why, token] of Object.entries({ app: make({ aud: 'other' }), sender: make({ iss: 'https://evil.example' }), old: make({ exp: 1 }), nonce: make({ nonce: 'x' }), alg: make({}, { alg: 'none' }), key: make({}, { kid: 'zz' }), changed: make().replace(/\.[^.]+\./, '.' + enc({ sub: 'someone-else' }) + '.'), junk: 'abc', empty: '' })) await assert.rejects(verifyApple(token, opts), undefined, why);
  await assert.rejects(verifyApple(make(), { ...opts, nonce: '' }));
  assert.equal((await post('/api/auth/apple', { credential: 'a.b.c', nonce: 'x' })).status, 401);
});

test('offline rounds count once, grow your own world, and made-up ones do not', async () => {
  const g = await guest('Offline Olive'), s = await connect(g.token), now = Date.now(), min = 60000;
  const { id } = await call(s, 'create', { name: 'Train garden', theme: 'meadow' });
  await call(s, 'join', { roomId: id });
  const rounds = [
    { at: now - 60 * min, minutes: 25, tag: 'study', room: id }, { at: now - 30 * min, minutes: 25, room: id },
    { at: now - 29 * min, minutes: 25 },         // overlaps the one before
    { at: now + 60 * min, minutes: 25 },         // in the future
    { at: now - 40 * 86400000, minutes: 25 },    // far too old
    { at: now, minutes: 9000 }, { at: 'x', minutes: 'y' }, null,
  ];
  const r = await post('/api/offline', { rounds, tz: 0 }, g.token);
  assert.deepEqual([r.counted, r.minutes, r.user.stats.totalMin, r.user.stats.sessions], [2, 50, 50, 2]);
  assert.equal((await post('/api/offline', { rounds, tz: 0 }, g.token)).counted, 0, 'sending again adds nothing');
  const j = await call(s, 'join', { roomId: id });
  assert.equal(j.state.garden.totalMin, 50);
  assert.equal(j.state.garden.sessions, 2);
  assert.equal((await post('/api/offline', { rounds })).status, 401);
  s.close();
});

test('blocking works from anywhere, ends the friendship, and shows in your list', async () => {
  const a = staying = await guest('Blocky'), b = await guest('Pest'), s = await connect(a.token);
  assert.ok((await call(s, 'friend:code', b.user.friendCode)).ok);
  const r = await post('/api/block', { id: b.user.id, on: true }, a.token);
  assert.deepEqual(r.user.blocked, [{ id: b.user.id, name: 'Pest' }]);
  assert.equal((await call(s, 'friends:get', null)).friends.length, 0);
  assert.equal((await post('/api/block', { id: b.user.id, on: false }, a.token)).user.blocked.length, 0);
  s.close();
});

test('reports reach the owner with what was said, and a ban closes the account', async () => {
  const a = await guest('Reporter'), b = await guest('Rude Rick'), sa = await connect(a.token), sb = await connect(b.token);
  const { id } = await call(sa, 'create', { name: 'Shared', theme: 'meadow' });
  await call(sa, 'join', { roomId: id }); await call(sb, 'join', { roomId: id });
  sb.emit('act', { type: 'chat', text: 'something unkind' }); await nap(150);
  sa.emit('act', { type: 'report', to: b.user.id, why: 'mean' }); await nap(250);
  assert.equal((await fetch(BASE + '/api/admin/reports')).status, 403);
  const [r] = await reports();
  assert.equal(r.about, b.user.id); assert.match(r.text, /something unkind/);
  assert.equal((await post('/api/admin/reports', { id: r.id, action: 'ban' }, ADMIN)).ok, true);
  assert.equal((await reports()).length, 0);
  assert.equal((await post('/api/auth/guest', { name: 'Back again', token: b.token })).status, 403);
  await assert.rejects(connect(b.token));
  sa.close(); sb.close();
});

test('deleting an account leaves no name or posts behind, and nothing writes it back', async () => {
  const a = await guest('Vanishing Vera'), b = staying, sa = await connect(a.token), sb = await connect(b.token);
  const { id } = await call(sa, 'create', { name: 'Both of us', theme: 'meadow' }), { id: alone } = await call(sa, 'create', { name: 'Just me', theme: 'meadow' });
  await call(sa, 'join', { roomId: alone });
  await call(sa, 'join', { roomId: id, name: 'Vanishing Vera' }); await call(sb, 'join', { roomId: id });
  assert.equal((await post('/api/account/delete', {}, a.token)).ok, true); // sa is still connected, like a second phone
  await nap(1700); // long enough for the save to reach the file
  const file = readFileSync(path.join(dir, 'store.json'), 'utf8'), saved = JSON.parse(file);
  assert.doesNotMatch(file, /Vanishing Vera/);
  assert.equal(saved.users[a.user.id].deleted, true);
  assert.ok(saved.rooms[id], 'the shared world stays'); assert.ok(!saved.rooms[alone], 'a world only they used goes');
  assert.equal((await post('/api/profile', { name: 'Ghost' }, a.token)).status, 401);
  sb.close();
});

test('the support address is on the policy pages', async () => {
  for (const p of ['privacy', 'terms']) { const t = await (await fetch(`${BASE}/${p}.html`)).text(); assert.doesNotMatch(t, /__SUPPORT__/); assert.match(t, /mailto:help@example\.com/); }
});
