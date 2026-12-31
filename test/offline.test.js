// Focusing without a connection, and what the phone is asked to remind you about.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { OfflineConnection, waiting, sendRounds, recallMe, rememberRoom, rememberMe } from '../public/js/offline.js';
import { remindersFor, Reminders } from '../public/js/native.js';

class Emitter { constructor() { this.h = {}; } on(e, f) { (this.h[e] ||= []).push(f); } fire(e, d) { for (const f of this.h[e] || []) f(d); } }
const box = () => { const m = new Map(); return { get: k => m.get(k) ?? null, set: (k, v) => m.set(k, v), del: k => m.delete(k) }; };
const MIN = 60000;

test('a whole round works offline, counts once, and waits to be sent', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: new Date('2026-05-05T10:00:00') });
  const store = box(), c = new OfflineConnection(Emitter, store), got = [];
  c.on('progress', p => got.push(p));
  await c.signInGuest('Train Tess');
  const id = await c.create({ name: 'Window seat', theme: 'frost' });
  const { state } = await c.join(id, {});
  assert.equal(state.name, 'Window seat'); assert.equal(state.settings.focusMin, 25); assert.equal(state.members.length, 1);
  c.act({ type: 'start' });
  t.mock.timers.tick(25 * MIN + 1000);
  assert.equal(c.room.phase, 'break');
  assert.equal(got.length, 1);
  assert.equal(recallMe(store).stats.totalMin, 25);
  assert.deepEqual(waiting(store).map(r => [r.minutes, r.room]), [[25, id]]);
  assert.equal((await c.myWorlds())[0].totalMin, 25);

  // Back online: the world is planted there first, and the round follows it.
  const sent = [], live = { create: async o => { sent.push(o); return 'realroom'; }, api: async (p, b) => { sent.push(b); return { counted: 1 }; } };
  await sendRounds(store, live);
  assert.deepEqual(sent[0], { name: 'Window seat', theme: 'frost' });
  assert.equal(sent[1].rounds[0].room, 'realroom');
  assert.equal(waiting(store).length, 0);
  assert.equal(await sendRounds(store, live), null);
});

test('a round survives the app being closed, and still counts when it ended meanwhile', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: new Date('2026-05-05T10:00:00') });
  const store = box(), a = new OfflineConnection(Emitter, store);
  await a.signInGuest('Sam'); const id = await a.create({ name: 'Nook' }); await a.join(id, {}); a.act({ type: 'start' });
  t.mock.timers.tick(15 * MIN); a.stop();         // the phone closes the app
  t.mock.timers.setTime(Date.now() + 60 * MIN);   // and it's opened an hour later
  const b = new OfflineConnection(Emitter, store); await b.restore();
  assert.equal(b.running(), id);
  await b.join(id, {}); t.mock.timers.tick(1000);
  const [r] = waiting(store);
  assert.equal(r.minutes, 25);
  assert.equal(r.at, new Date('2026-05-05T10:25:00').getTime(), 'it finished when it really finished');
  b.leave(); assert.equal(b.running(), null);
});

test('a failed send keeps every round, and your own online world comes along', async () => {
  const store = box(), me = { id: 'u_1', name: 'Ana', stats: { xp: 5, days: {} } };
  rememberMe(store, me);
  rememberRoom(store, { id: 'myroom', name: 'Mine', theme: 'tide', settings: { focusMin: 50 }, garden: { plants: [], totalMin: 70, sessions: 2 }, hostId: 'u_1', phase: 'focus', members: [] }, 'u_1');
  rememberRoom(store, { id: 'theirs', name: 'Not mine', hostId: 'u_2' }, 'u_1');
  const c = new OfflineConnection(Emitter, store); await c.restore();
  assert.deepEqual((await c.myWorlds()).map(w => [w.name, w.totalMin]), [['Mine', 70]]);
  const { state } = await c.join('myroom', {}); c.stop();
  assert.equal(state.phase, 'idle', 'a round on the server is counted there, not twice'); assert.equal(state.settings.focusMin, 50);
  store.set('fg.offQueue', JSON.stringify([{ at: 1, minutes: 25, room: 'myroom' }]));
  await assert.rejects(sendRounds(store, { api: async () => { throw new Error('no line'); } }));
  assert.equal(waiting(store).length, 1);
  await assert.rejects(c.deleteAccount(), /needs a connection/);
  await assert.rejects(c.join('theirs', {}), /needs a connection/);
});

test('reminders follow the round and never outlive it', () => {
  const s = { id: 'r', name: 'Nook', phase: 'focus', endsAt: 5, round: 1, settings: { focusMin: 25, shortMin: 5, longMin: 15, roundsBeforeLong: 4 } };
  assert.deepEqual(remindersFor(s, 25 * MIN).map(r => [r.id, r.in]), [['focus', 1500], ['break', 1800]]);
  assert.equal(remindersFor({ ...s, round: 4 }, 25 * MIN)[1].in, 2400);
  assert.deepEqual(remindersFor({ ...s, phase: 'break' }, 5 * MIN).map(r => r.id), ['break']);
  for (const x of [null, { ...s, pausedLeft: 9 }, { ...s, phase: 'idle' }]) assert.deepEqual(remindersFor(x, MIN), []);
  const sent = [], r = new Reminders(d => { sent.push(d.alerts.length); });
  r.update(s, 25 * MIN); r.update(s, 24 * MIN); r.update({ ...s, pausedLeft: 9 }, MIN); r.update(null, 0); r.update({ ...s, endsAt: 9 }, MIN, false);
  assert.deepEqual(sent, [2, 0]);
});
