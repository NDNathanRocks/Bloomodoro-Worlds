// Focusing without a connection, and what the phone is asked to remind you about.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { OfflineConnection, waiting, sendRounds, recallMe, rememberRoom, rememberMe } from '../public/js/offline.js';
import { remindersFor, Reminders, EggReminder } from '../public/js/native.js';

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

test('strict works offline: leaving wilts a plant and is sent in, a locked phone does not', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: new Date('2026-05-05T10:00:00') });
  const start = async native => { const store = box(), c = new OfflineConnection(Emitter, store); c.inApp = native; await c.signInGuest('Stern Sten'); const id = await c.create({ name: 'Den' }); await c.join(id, { strict: true }); c.act({ type: 'start' }); t.mock.timers.tick(MIN); return { store, c, id, m: c.room.members.get(c.user.id) }; };

  // On the web the page keeps counting while it's hidden.
  let { store, c, id, m } = await start(false);
  assert.ok(m.vow, 'strict from the first round on');
  c.act({ type: 'away', away: true }); t.mock.timers.tick(32000);
  assert.equal(m.broke, true);
  assert.equal(c.room.garden.plants.filter(p => p.wilted).length, 1);
  c.act({ type: 'away', away: false }); t.mock.timers.tick(25 * MIN);
  const list = waiting(store); assert.deepEqual(list.map(r => [r.broke, r.room]), [[true, id]], 'the round is not sent as a finished one');
  c.leave();

  // The app can't tell a locked phone from another app until it's open again, so it waits for the phone's word.
  ({ store, c, m } = await start(true));
  c.act({ type: 'away', away: true }); t.mock.timers.tick(10 * MIN);
  assert.equal(m.broke, false, 'no verdict yet');
  c.act({ type: 'away', away: false, locked: true }); t.mock.timers.tick(15 * MIN);
  assert.deepEqual(waiting(store).map(r => [r.strict, r.broke]), [[true, undefined]]);
  c.leave();
  ({ store, c, m } = await start(true));
  c.act({ type: 'away', away: true }); t.mock.timers.tick(10 * MIN);
  c.act({ type: 'away', away: false }); assert.equal(m.broke, true);
  c.leave();
});

test('your character and strict choice survive a reconnect', async () => {
  const { keepProfile } = await import('../public/js/offline.js');
  let p = { name: 'A', avatar: { hat: 'leaf' }, strict: false };
  p = keepProfile(p, { type: 'avatar', name: 'B', avatar: { hat: 'crown' } }); p = keepProfile(p, { type: 'strict', on: true }); p = keepProfile(p, { type: 'tag', tag: 'study' }); p = keepProfile(p, { type: 'move' });
  assert.deepEqual(p, { name: 'B', avatar: { hat: 'crown' }, strict: true, tag: 'study' });
});

test('an egg alert is set on its own, so round reminders never wipe it', () => {
  const calls = [], r = new EggReminder(d => { calls.push(d); });
  const egg = { id: 'e1', rarity: 'mythic', start: 1000 };
  r.update(egg, 1000 + 72 * 3600000, 1000); r.update(egg, 1000 + 72 * 3600000, 60000);
  assert.equal(calls.length, 1, 'told once'); assert.deepEqual(calls[0].owns, ['egg']); assert.equal(calls[0].alerts[0].in, 72 * 3600);
  r.update(null, 0, 60000); assert.deepEqual(calls[1], { owns: ['egg'], alerts: [] });
  const round = []; const rr = new Reminders(d => { round.push(d); });
  rr.update({ id: 'a', phase: 'focus', endsAt: 5, name: 'N', round: 1, settings: { roundsBeforeLong: 4, longMin: 15, shortMin: 5 } }, 60000);
  assert.deepEqual(round[0].owns, ['focus', 'break']);
});
