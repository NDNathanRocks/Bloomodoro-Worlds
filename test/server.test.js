// Boots the real server on a spare port with a throwaway data folder and
// walks through sign-up, world creation, joining, chat and safety checks.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { io } from 'socket.io-client';

const PORT = 4100 + Math.floor(Math.random() * 800);
const BASE = `http://127.0.0.1:${PORT}`;
const dir = mkdtempSync(path.join(tmpdir(), 'bloom-test-'));
let srv;

before(async () => {
  srv = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, DATABASE_URL: '', SESSION_SECRET: 'test-secret' }, stdio: 'pipe' });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(BASE + '/healthz')).ok) return; } catch {} await new Promise(r => setTimeout(r, 100)); }
  throw new Error('server did not start');
});
after(() => { srv?.kill(); rmSync(dir, { recursive: true, force: true }); });

const post = (p, body) => fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE }, body: JSON.stringify(body) });
const guest = async name => (await (await post('/api/auth/guest', { name })).json());
const connect = token => new Promise((res, rej) => { const s = io(BASE, { auth: { token }, transports: ['websocket'], extraHeaders: { origin: BASE } }); s.once('connect', () => res(s)); s.once('connect_error', rej); });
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

test('two friends can share a world, chat, and the filter holds', async () => {
  const a = await guest('Ana'), b = await guest('Ben');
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
  const g = await guest('Guess');
  const s = await connect(g.token);
  try {
    const fatal = wait(s, 'fatal');
    for (let i = 0; i < 10; i++) await Promise.race([call(s, 'join', { roomId: 'zz' + i + 'xxyy' }), new Promise(r => setTimeout(r, 300))]);
    assert.match(await fatal, /wrong links/);
  } finally { s.close(); }
});

test('sockets from another site are refused', async () => {
  const g = await guest('Evil');
  await assert.rejects(new Promise((res, rej) => { const s = io(BASE, { auth: { token: g.token }, transports: ['websocket'], extraHeaders: { origin: 'https://evil.example' }, reconnection: false }); s.once('connect', () => { s.close(); res(); }); s.once('connect_error', e => { s.close(); rej(e); }); }));
});
