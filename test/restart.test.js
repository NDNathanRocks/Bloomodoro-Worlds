// Pulls the plug on the real server in the middle of a round and brings it back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { io } from 'socket.io-client';

const PORT = 5600 + Math.floor(Math.random() * 380), BASE = `http://127.0.0.1:${PORT}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const call = (s, ev, arg) => new Promise(r => s.emit(ev, arg, r));
const wait = (s, ev, pred = () => true, ms = 8000) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('timeout ' + ev)), ms); const h = d => { if (pred(d)) { clearTimeout(t); s.off(ev, h); res(d); } }; s.on(ev, h); });

async function boot(dir) {
  const srv = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, DATABASE_URL: '', SESSION_SECRET: 'test-secret' }, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(BASE + '/healthz')).ok) return srv; } catch {} await sleep(100); }
  srv.kill('SIGKILL'); throw new Error('server did not start');
}
const stop = async (srv, signal) => { if (srv.exitCode == null && srv.signalCode == null) { const gone = once(srv, 'exit'); srv.kill(signal); await gone; } };

// SIGKILL is a crash: no goodbye, no last save. SIGTERM is what a deploy sends
// (Windows has no such thing, and stops the program the hard way for both).
for (const [name, signal, settle] of [['a crash', 'SIGKILL', 2500], ['a deploy', 'SIGTERM', process.platform === 'win32' ? 2500 : 200]]) {
  test(`a round in progress comes back after ${name}, and still counts`, async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'bloom-restart-'));
    let srv = await boot(dir), ana, ben;
    try {
      const guest = async n => (await (await fetch(BASE + '/api/auth/guest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: n }) })).json());
      const a = await guest('Ana'), b = await guest('Ben');
      // these reconnect by themselves, like the real app
      const open = token => io(BASE, { auth: { token }, transports: ['websocket'], reconnectionDelay: 100, reconnectionDelayMax: 300, forceNew: true });
      ana = open(a.token); ben = open(b.token);
      const { id } = await call(ana, 'create', { name: 'Night shift', theme: 'frost', quick: true });
      await call(ana, 'join', { roomId: id, tz: 0 }); await call(ben, 'join', { roomId: id, tz: 0 });
      const started = wait(ana, 'state', s => s.phase === 'focus');
      ana.emit('act', { type: 'start' });
      const before = await started;
      await sleep(settle);

      const dropped = once(ana, 'disconnect');
      await stop(srv, signal); await dropped;
      // hurry the round along so the test doesn't take a minute
      const file = path.join(dir, 'store.json'), data = JSON.parse(readFileSync(file, 'utf8'));
      assert.equal(data.rooms[id].timer.endsAt, before.endsAt, 'the end time was saved exactly');
      const soon = Date.now() + 4000;
      data.rooms[id].timer.endsAt = soon;
      writeFileSync(file, JSON.stringify(data));

      const back = [once(ana, 'connect'), once(ben, 'connect')];
      srv = await boot(dir); await Promise.all(back);
      const again = await call(ana, 'join', { roomId: id, tz: 0 }); await call(ben, 'join', { roomId: id, tz: 0 });
      assert.equal(again.state.phase, 'focus');
      assert.equal(again.state.endsAt, soon, 'the timer carries on to the same moment');
      assert.equal(again.state.hostId, a.user.id, 'the host is still the host');
      assert.equal(again.state.round, before.round);

      const [sa, sb, done] = await Promise.all([wait(ana, 'stats', s => s.sessions > 0), wait(ben, 'stats', s => s.sessions > 0), wait(ana, 'state', s => s.phase === 'break')]);
      assert.equal(sa.sessions, 1); assert.equal(sb.sessions, 1);
      assert.ok(sa.xp > 0 && done.garden.sessions === 1);
    } finally { ana?.close(); ben?.close(); await stop(srv, 'SIGKILL'); rmSync(dir, { recursive: true, force: true }); }
  });
}
