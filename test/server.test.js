// Boots the real server on a spare port with a throwaway data folder and
// walks through sign-up, world creation, joining, chat and safety checks.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { io } from 'socket.io-client';

const PORT = 4100 + Math.floor(Math.random() * 800);
const BASE = `http://127.0.0.1:${PORT}`;
const dir = mkdtempSync(path.join(tmpdir(), 'bloom-test-'));
let srv;
const people = {};

before(async () => {
  srv = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, DATABASE_URL: '', SESSION_SECRET: 'test-secret' }, stdio: 'pipe' });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(BASE + '/healthz')).ok) return; } catch {} await new Promise(r => setTimeout(r, 100)); }
  throw new Error('server did not start');
});
after(async () => { if (srv) { const gone = new Promise(r => srv.once('exit', r)); srv.kill(); await gone; } rmSync(dir, { recursive: true, force: true }); });

const post = (p, body) => fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE }, body: JSON.stringify(body) });
const guest = async name => { const r = await post('/api/auth/guest', { name }); const j = await r.json(); if (!j.token) throw new Error('sign-up failed: ' + JSON.stringify(j)); return j; };
const connect = token => new Promise((res, rej) => { const s = io(BASE, { auth: { token }, transports: ['websocket'], extraHeaders: { origin: BASE }, reconnection: false }); const t = setTimeout(() => { s.close(); rej(new Error('connect timeout')); }, 4000); s.once('connect', () => { clearTimeout(t); res(s); }); s.once('connect_error', e => { clearTimeout(t); rej(e); }); });
const call = (s, ev, arg) => new Promise(r => s.emit(ev, arg, r));
const wait = (s, ev, pred = () => true, ms = 3000) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('timeout ' + ev)), ms); const h = d => { if (pred(d)) { clearTimeout(t); s.off(ev, h); res(d); } }; s.on(ev, h); });

test('serves the app with security headers', async () => {
  const r = await fetch(BASE + '/');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal(r.headers.get('x-frame-options'), 'DENY');
  assert.match(await r.text(), /Bloomodoro Worlds/);
});

test('guest sign-up works and the bot trap and reserved names are refused', async () => {
  const g = await guest('Priya');
  assert.ok(g.token && g.user.name === 'Priya');
  assert.equal((await post('/api/auth/guest', { name: 'Bot', website: 'x' })).status, 400);
  assert.equal((await post('/api/auth/guest', { name: 'Admin' })).status, 400);
});

test('API writes from another site are refused', async () => {
  const r = await fetch(BASE + '/api/auth/guest', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://evil.example' }, body: '{"name":"x"}' });
  assert.equal(r.status, 403);
});

test('the iPhone app may use the API, and nobody else gets the same pass', async () => {
  const app = 'capacitor://localhost';
  const ask = origin => fetch(BASE + '/api/auth/guest', { method: 'OPTIONS', headers: { origin, 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type,authorization' } });
  const pre = await ask(app);
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get('access-control-allow-origin'), app);
  assert.match(pre.headers.get('access-control-allow-headers'), /authorization/);
  const r = await fetch(BASE + '/api/auth/guest', { method: 'POST', headers: { 'content-type': 'application/json', origin: app }, body: '{"name":"Mika"}' });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('access-control-allow-origin'), app);
  const { token } = await r.json();
  const join = (origin, transports) => new Promise(res => { const s = io(BASE, { auth: { token }, transports, extraHeaders: { origin }, reconnection: false, forceNew: true }); s.once('connect', () => { s.close(); res(true); }); s.once('connect_error', () => { s.close(); res(false); }); });
  assert.equal(await join(app, ['websocket']), true);
  assert.equal(await join(app, ['polling']), true);
  for (const bad of ['https://evil.example', 'http://localhost', 'https://localhost', 'capacitor://evil', 'capacitor://localhost.evil.example', 'ionic://localhost', 'null']) {
    assert.equal((await ask(bad)).headers.get('access-control-allow-origin'), null, bad);
    const post = await fetch(BASE + '/api/auth/guest', { method: 'POST', headers: { 'content-type': 'application/json', origin: bad }, body: '{"name":"Mika"}' });
    assert.equal(post.status, 403, bad);
    assert.equal(await join(bad, ['websocket']), false, bad);
  }
});

test('the page only allows its own code, and its security stamp matches', async () => {
  const r = await fetch(BASE + '/'), csp = r.headers.get('content-security-policy'), html = await r.text();
  assert.doesNotMatch(csp + html, /jsdelivr/);
  const inline = html.replace(/\r\n/g, '\n').match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]; // browsers read line endings this way
  assert.ok(csp.includes(`'sha256-${createHash('sha256').update(inline).digest('base64')}'`));
});

test('two friends can share a world, chat, and the filter holds', async () => {
  const a = await guest('Ana'), b = await guest('Ben'); people.a = a; people.b = b;
  const sa = await connect(a.token), sb = await connect(b.token);
  try {
    const { id } = await call(sa, 'create', { name: 'Study club', theme: 'reef' });
    assert.match(id, /^[a-z0-9]{8}$/);
    const ja = await call(sa, 'join', { roomId: id, tz: 0 });
    assert.equal(ja.state.hostId, a.user.id);
    const jb = await call(sb, 'join', { roomId: id, tz: 0 });
    assert.equal(jb.state.members.length, 2);
    const got = wait(sb, 'fx', f => f.kind === 'chat');
    sa.emit('act', { type: 'chat', text: 'hi Ben' });
    assert.equal((await got).text, 'hi Ben');
    const denied = wait(sa, 'fx', f => f.kind === 'denied');
    sa.emit('act', { type: 'chat', text: 'kys' });
    await denied;
    // the guest can't control the host's timer
    const no = wait(sb, 'fx', f => f.kind === 'denied');
    sb.emit('act', { type: 'start' });
    await no;
  } finally { sa.close(); sb.close(); }
});

test('guessing world codes gets cut off', async () => {
  const g = people.a;
  const s = await connect(g.token);
  try {
    const fatal = wait(s, 'fatal');
    for (let i = 0; i < 10; i++) await Promise.race([call(s, 'join', { roomId: 'zz' + i + 'xxyy' }), new Promise(r => setTimeout(r, 300))]);
    assert.match(await fatal, /wrong links/);
  } finally { s.close(); }
});

test('sockets from another site are refused', async () => {
  const g = people.b;
  await assert.rejects(new Promise((res, rej) => { const s = io(BASE, { auth: { token: g.token }, transports: ['websocket'], extraHeaders: { origin: 'https://evil.example' }, reconnection: false }); s.once('connect', () => { s.close(); res(); }); s.once('connect_error', e => { s.close(); rej(e); }); }));
});

test('shared world links show the world name and picture in previews', async () => {
  const a = people.a;
  const s = await connect(a.token);
  try {
    const { id } = await call(s, 'create', { name: 'Late night <b>study</b>', theme: 'neon' });
    await call(s, 'join', { roomId: id, tz: 0 });
    const html = await (await fetch(`${BASE}/?room=${id}`)).text();
    assert.match(html, /og:title" content="Join “Late night &lt;b&gt;study&lt;\/b&gt;” on Bloomodoro Worlds"/);
    assert.match(html, /og:image" content="[^"]+\/og\/neon\.jpg"/);
    assert.equal((await fetch(`${BASE}/og/neon.jpg`)).status, 200);
    const plain = await (await fetch(BASE + '/')).text();
    assert.match(plain, /og:image" content="[^"]+\/og\/meadow\.jpg"/);
    // the welcome screen can peek at the invited world
    const peek = await (await fetch(`${BASE}/api/peek?room=${id}`)).json();
    assert.deepEqual([peek.name, peek.theme, peek.label, peek.online], ['Late night <b>study</b>', 'neon', 'Neon Heights', 1]);
    assert.deepEqual(await (await fetch(`${BASE}/api/peek?room=nope!`)).json(), {});
    const me = await (await fetch(BASE + '/api/me', { headers: { authorization: 'Bearer ' + a.token } })).json();
    assert.equal((await (await fetch(`${BASE}/api/peek?friend=${encodeURIComponent(me.user.friendCode)}`)).json()).friend, me.user.name);
    assert.deepEqual(await (await fetch(`${BASE}/api/peek?friend=fake.code`)).json(), {});
  } finally { s.close(); }
});

test('your worlds can be renamed, hidden and deleted by the host only', async () => {
  const a = people.a, b = people.b;
  const sa = await connect(a.token), sb = await connect(b.token);
  const auth = t => ({ 'content-type': 'application/json', origin: BASE, authorization: 'Bearer ' + t });
  const manage = (t, action, body) => fetch(`${BASE}/api/myworlds/${action}`, { method: 'POST', headers: auth(t), body: JSON.stringify(body) });
  const mine = async t => (await (await fetch(BASE + '/api/myworlds', { headers: auth(t) })).json()).worlds.map(w => w.id);
  try {
    const { id } = await call(sa, 'create', { name: 'Temp', theme: 'gym', nonce: 'n1' });
    assert.equal((await call(sa, 'create', { name: 'Temp', theme: 'gym', nonce: 'n1' })).id, id, 'a retried create returns the same world');
    await call(sa, 'join', { roomId: id, tz: 0 });
    await call(sb, 'join', { roomId: id, tz: 0 });
    assert.equal((await manage(b.token, 'rename', { id, name: 'Mine now' })).status, 403);
    const r = await manage(a.token, 'rename', { id, name: 'Leg day crew' });
    assert.equal((await r.json()).name, 'Leg day crew');
    assert.equal((await manage(a.token, 'rename', { id, name: 'kys' })).status, 400);
    assert.equal((await manage(b.token, 'hide', { id })).status, 200);
    assert.ok(!(await mine(b.token)).includes(id));
    const kicked = wait(sb, 'kicked');
    assert.equal((await manage(a.token, 'delete', { id })).status, 200);
    await kicked;
    assert.ok(!(await mine(a.token)).includes(id));
    assert.match((await call(sa, 'join', { roomId: id })).error, /expired|never existed/);
  } finally { sa.close(); sb.close(); }
});

test('the live connection also works over long polling, for networks that block websockets', async () => {
  const s = await new Promise((res, rej) => { const c = io(BASE, { auth: { token: people.a.token }, transports: ['polling'], extraHeaders: { origin: BASE }, reconnection: false }); const t = setTimeout(() => rej(new Error('timeout')), 5000); c.once('connect', () => { clearTimeout(t); res(c); }); c.once('connect_error', e => { clearTimeout(t); rej(e); }); });
  try { const { id } = await call(s, 'create', { name: 'Polling test', theme: 'drive' }); assert.match(id, /^[a-z0-9]{8}$/); } finally { s.close(); }
});

test('a one-time code moves your account to another device', async () => {
  const a = people.a;
  const h = { 'content-type': 'application/json', origin: BASE, authorization: 'Bearer ' + a.token };
  assert.equal((await fetch(BASE + '/api/auth/linkcode', { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE }, body: '{}' })).status, 401);
  const { code } = await (await fetch(BASE + '/api/auth/linkcode', { method: 'POST', headers: h, body: '{}' })).json();
  assert.match(code, /^[A-Z2-9]{6}$/);
  const r = await post('/api/auth/redeem', { code: code.slice(0, 3).toLowerCase() + ' ' + code.slice(3) });
  assert.equal(r.status, 200);
  const d = await r.json();
  const me = await (await fetch(BASE + '/api/me', { headers: { authorization: 'Bearer ' + d.token } })).json();
  assert.equal(me.user.id, d.user.id);
  const mine = await (await fetch(BASE + '/api/me', { headers: { authorization: 'Bearer ' + a.token } })).json();
  assert.equal(me.user.id, mine.user.id);
  // it only works once
  assert.equal((await post('/api/auth/redeem', { code })).status, 400);
});

test('friends can invite each other into a world, and strangers cannot', async () => {
  const a = people.a, b = people.b;
  const sa = await connect(a.token), sb = await connect(b.token);
  try {
    const me = async t => (await (await fetch(BASE + '/api/me', { headers: { authorization: 'Bearer ' + t } })).json()).user;
    const bUser = await me(b.token);
    assert.equal((await call(sa, 'friend:invite', bUser.id)).error, 'Open a world first, then invite friends into it.');
    const { id } = await call(sa, 'create', { name: 'Invite test', theme: 'drive' });
    await call(sa, 'join', { roomId: id, tz: 0 });
    // not friends yet
    assert.match((await call(sa, 'friend:invite', bUser.id)).error, /only invite friends/);
    const added = await call(sa, 'friend:code', bUser.friendCode);
    assert.ok(added?.ok, JSON.stringify(added));
    const got = wait(sb, 'friendInvite', () => true);
    const r = await call(sa, 'friend:invite', bUser.id);
    assert.ok(r.ok, JSON.stringify(r));
    const ev = await got;
    assert.equal(ev.roomId, id); assert.equal(ev.roomName, 'Invite test');
    // no spamming the same friend
    assert.match((await call(sa, 'friend:invite', bUser.id)).error, /a moment ago/);
  } finally { sa.close(); sb.close(); }
});
