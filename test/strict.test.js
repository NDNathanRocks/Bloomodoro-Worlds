// Strict mode: leaving for more than 30 seconds costs you the round, and there is no way around it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RoomCore, STRICT_GRACE, forgetPerson, reviveIn } from '../public/js/room.js';

const MIN = 60000, S = 1000;
function setup(opts = {}) {
  let t = Date.UTC(2026, 5, 3, 10); const now = () => t;
  const room = new RoomCore({ id: 'room1', name: 'Nook', now, ...opts });
  const fx = [], done = [], broke = [];
  room.on((type, d) => { if (type === 'fx') fx.push(d); if (type === 'focusDone') done.push(d); if (type === 'broke') broke.push(d.id); });
  // Time passes the way it does on the server, half a second at a time.
  const pass = ms => { for (const end = t + ms; t < end;) { t = Math.min(end, t + 500); room.tick(); } };
  const jump = ms => { t += ms; };
  const join = (id, o = {}) => room.join({ id, name: id, ...o });
  const away = (id, on = true, o = {}) => room.act(id, { type: 'away', away: on, ...o });
  return { room, fx, done, broke, pass, jump, join, away, now, m: id => room.members.get(id), wilted: id => room.garden.plants.filter(p => p.wilted && p.owner === id).length };
}
const strictRound = (o = {}) => { const s = setup(); s.join('ana', { strict: true, ...o }); s.room.act('ana', { type: 'start' }); return s; };
const finish = s => s.pass(s.room.timeLeft() + S);

test('leaving for more than 30 seconds costs the round right away, and a wilted plant stays', () => {
  const s = strictRound(); s.pass(5 * MIN);
  s.away('ana'); s.pass(29 * S); assert.deepEqual(s.broke, []);
  s.pass(3 * S);
  assert.deepEqual(s.broke, ['ana'], 'told at 30 seconds, not at the end of the round');
  assert.equal(s.fx.filter(f => f.kind === 'wilted' && f.to === 'ana').length, 1);
  assert.equal(s.wilted('ana'), 1);
  s.away('ana', false); finish(s);
  assert.equal(s.done.length, 0); assert.equal(s.broke.length, 1, 'only punished once');
  // it stays through a gentle round, and comes back with a strict one
  s.room.act('ana', { type: 'skip' }); s.room.act('ana', { type: 'strict', on: false }); s.pass(2 * MIN);
  if (s.room.phase === 'idle') s.room.act('ana', { type: 'start' });
  finish(s); assert.equal(s.wilted('ana'), 1);
});

test('a strict round brings the wilted plant back', () => {
  const s = strictRound(); s.away('ana'); s.pass(40 * S); s.away('ana', false);
  assert.equal(s.wilted('ana'), 1); finish(s);
  s.room.act('ana', { type: 'skip' }); assert.equal(s.room.phase, 'focus'); finish(s);
  assert.deepEqual(s.done.at(-1).strict, ['ana']); assert.equal(s.wilted('ana'), 0);
});

test('short trips are fine, however many there are', () => {
  const s = strictRound();
  for (let i = 0; i < 6; i++) { s.away('ana'); s.pass(STRICT_GRACE - 2 * S); s.away('ana', false); s.pass(5 * S); }
  finish(s); assert.deepEqual(s.done[0].strict, ['ana']); assert.equal(s.wilted('ana'), 0);
});

test('switching strict off or on in the middle of a round changes nothing until the next one', () => {
  const s = strictRound(); s.pass(5 * MIN);
  s.room.act('ana', { type: 'strict', on: false }); s.away('ana'); s.pass(40 * S);
  assert.deepEqual(s.broke, ['ana'], 'no switching it off to slip out');
  const late = setup(); late.join('bo'); late.room.act('bo', { type: 'start' }); late.pass(24 * MIN);
  late.room.act('bo', { type: 'strict', on: true }); finish(late);
  assert.deepEqual(late.done[0].members, ['bo']); assert.deepEqual(late.done[0].strict, [], 'no switching it on at the end for the bonus');
  const quick = strictRound(); quick.pass(20 * S); quick.room.act('ana', { type: 'strict', on: false }); quick.away('ana'); quick.pass(2 * MIN);
  assert.deepEqual(quick.broke, [], 'the first minute is for changing your mind');
});

test('leaving the world, or going to another one, is leaving', () => {
  const s = strictRound(); s.pass(5 * MIN); s.room.leave('ana'); s.pass(2 * MIN);
  assert.deepEqual(s.broke, ['ana']); s.join('ana', { strict: true }); finish(s);
  assert.equal(s.done.length, 0, 'coming back does not start the promise over');
  const ok = strictRound(); ok.pass(5 * MIN); ok.room.leave('ana'); ok.pass(10 * S); ok.join('ana', { strict: true }); finish(ok);
  assert.deepEqual(ok.done[0].strict, ['ana'], 'a slip of the finger is fine');
  const gentle = setup(); gentle.join('bo'); gentle.room.act('bo', { type: 'start' }); gentle.pass(20 * MIN);
  gentle.room.leave('bo'); gentle.pass(20 * S); gentle.join('bo'); finish(gentle);
  assert.deepEqual(gentle.done[0].members, ['bo'], 'and costs nobody their progress');
});

test('closing the app counts, but a lost connection does not when you stayed', () => {
  const closed = strictRound(); closed.pass(5 * MIN); closed.room.drop('ana'); closed.pass(3 * MIN); closed.join('ana', { strict: true });
  assert.deepEqual(closed.broke, ['ana']);
  const tunnel = strictRound(); tunnel.pass(5 * MIN); tunnel.room.drop('ana'); tunnel.pass(3 * MIN); tunnel.join('ana', { strict: true, stayed: true }); finish(tunnel);
  assert.deepEqual(tunnel.broke, []); assert.deepEqual(tunnel.done[0].strict, ['ana']);
  const both = strictRound(); both.away('ana'); both.pass(5 * S); both.room.drop('ana'); both.pass(MIN); 
  assert.deepEqual(both.broke, ['ana'], 'the app was already left when the line went');
  const never = strictRound(); never.pass(5 * MIN); never.room.drop('ana'); finish(never);
  assert.deepEqual(never.broke, ['ana']); assert.equal(never.done.length, 0);
});

test('a locked phone keeps the promise, even until the end of the round', () => {
  const s = strictRound(); s.pass(MIN); s.away('ana'); s.pass(11 * S); s.room.phoneLocked('ana'); s.pass(20 * S); s.room.drop('ana'); finish(s);
  assert.deepEqual(s.broke, []); assert.deepEqual(s.done[0].strict, ['ana']);
  const back = strictRound(); back.away('ana'); back.pass(12 * S); back.room.phoneLocked('ana'); back.pass(10 * MIN); back.away('ana', false); back.pass(MIN);
  back.away('ana'); back.pass(40 * S);
  assert.deepEqual(back.broke, ['ana'], 'one lock does not excuse leaving later');
  const late = strictRound(); late.away('ana'); late.pass(40 * S); late.room.phoneLocked('ana');
  assert.deepEqual(late.broke, ['ana'], 'locking it afterwards is too late');
});

test('a pause stops the clock for being away too', () => {
  const s = strictRound(); s.pass(5 * MIN); s.room.act('ana', { type: 'pause' }); s.away('ana'); s.pass(20 * MIN); s.away('ana', false);
  s.room.act('ana', { type: 'resume' }); finish(s);
  assert.deepEqual(s.done[0].strict, ['ana']);
});

test('only time before the end counts, even when the phone slept past it', () => {
  const s = strictRound(); s.pass(24 * MIN + 50 * S); s.away('ana'); s.jump(20 * MIN); s.room.tick();
  assert.deepEqual(s.broke, []); assert.deepEqual(s.done[0].strict, ['ana']);
});

test('nobody is punished for a round that began without them', () => {
  const s = strictRound(); finish(s); assert.equal(s.room.phase, 'break');
  s.away('ana'); finish(s); assert.equal(s.room.phase, 'focus'); s.pass(3 * MIN);
  assert.deepEqual(s.broke, []);
  s.away('ana', false); s.pass(MIN); s.away('ana'); s.pass(40 * S);
  assert.deepEqual(s.broke, ['ana'], 'once back, the promise holds');
});

test('a restart keeps the promise, and does not blame anyone for the restart', () => {
  const s = strictRound(); s.pass(5 * MIN); s.away('ana'); s.pass(5 * S);
  const r = new RoomCore({ id: 'room1', now: s.now, saved: JSON.parse(JSON.stringify(s.room.save())) }), broke = [];
  r.on((k, d) => k === 'broke' && broke.push(d.id));
  s.jump(40 * S); r.tick(); assert.deepEqual(broke, ['ana']);
  const w = strictRound(); w.pass(5 * MIN);
  const saved = JSON.parse(JSON.stringify(w.room.save())); w.jump(2 * MIN);
  const r2 = new RoomCore({ id: 'room1', now: w.now, saved }), got = []; r2.on((k, d) => { if (k === 'broke') got.push('broke'); if (k === 'focusDone') got.push(...d.strict); });
  r2.join({ id: 'ana', name: 'ana', strict: true, stayed: true }); w.jump(r2.timeLeft() + S); r2.tick();
  assert.deepEqual(got, ['ana']);
});

test('one wilted plant at a time, gone with a deleted account, and it can be revived in a saved world', () => {
  const s = strictRound(); s.away('ana'); s.pass(MIN); s.away('ana', false); s.room.act('ana', { type: 'reset' }); s.room.act('ana', { type: 'start' }); s.away('ana'); s.pass(MIN);
  assert.equal(s.wilted('ana'), 1);
  const saved = s.room.save();
  assert.equal(forgetPerson(saved, 'ana').garden.plants.some(p => p.wilted), false);
  assert.equal(reviveIn(saved.garden, 'ana'), 1); assert.equal(saved.garden.plants.some(p => p.wilted), false);
});

test('changing the timer during a round does not change what that round is worth', () => {
  const s = setup(); s.join('ana'); s.room.act('ana', { type: 'start' }); s.pass(24 * MIN);
  s.room.act('ana', { type: 'settings', settings: { focusMin: 120 } });
  assert.equal(s.room.snapshot().roundMin, 25); finish(s);
  assert.equal(s.done[0].minutes, 25);
});

test('the weekly goal adds up everyone, starts over on Monday, and only the host sets it', () => {
  const s = setup(); s.join('ana'); s.join('bo');
  s.room.act('bo', { type: 'weekGoal', min: 60 }); assert.equal(s.room.snapshot().garden.week.goal, 300);
  s.room.act('ana', { type: 'weekGoal', min: 60 }); assert.equal(s.room.snapshot().garden.week.goal, 60);
  s.room.act('ana', { type: 'start' }); finish(s);
  assert.equal(s.room.snapshot().garden.week.min, 50);
  s.room.act('ana', { type: 'skip' }); if (s.room.phase === 'idle') s.room.act('ana', { type: 'start' }); finish(s);
  assert.equal(s.fx.filter(f => f.kind === 'weekGoal').length, 1);
  s.jump(7 * 24 * 60 * MIN);
  const w = s.room.snapshot().garden.week; assert.equal(w.min, 0); assert.equal(w.goal, 60); assert.equal(w.won, 1);
});
