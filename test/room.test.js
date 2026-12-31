// RoomCore is the heart of the app: the shared timer, garden growth, safety
// tools and the break-time arcade. These tests drive it with a fake clock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RoomCore, STRICT_GRACE, MAX_MEMBERS, streak, cut, emptyStats, addFocus, creditRound } from '../public/js/room.js';

function setup(opts = {}) {
  let t = 1_700_000_000_000;
  const clock = { now: () => t, add: ms => { t += ms; } };
  const room = new RoomCore({ id: 'abcd1234', name: 'Test garden', theme: 'meadow', now: clock.now, ...opts });
  const fx = [];
  room.on((type, data) => fx.push({ type, ...data }));
  const join = (id, extra = {}) => room.join({ id, name: id, avatar: {}, level: 5, ...extra });
  return { room, clock, fx, join };
}

test('first person to join becomes host, and only the host runs the timer', () => {
  const { room, join, fx } = setup();
  join('alice'); join('bob');
  assert.equal(room.hostId, 'alice');
  room.act('bob', { type: 'start' });
  assert.equal(room.phase, 'idle');
  assert.ok(fx.some(f => f.kind === 'denied' && f.to === 'bob'));
  room.act('alice', { type: 'start' });
  assert.equal(room.phase, 'focus');
});

test('a full focus round grows the garden and moves to a break', () => {
  const { room, clock, join, fx } = setup();
  join('alice'); join('bob');
  room.act('alice', { type: 'start' });
  const before = room.garden.plants.length;
  clock.add(room.settings.focusMin * 60000 + 10);
  room.tick();
  assert.equal(room.phase, 'break');
  assert.equal(room.garden.plants.length, before + 2);
  const done = fx.find(f => f.type === 'focusDone');
  assert.deepEqual(done.members.sort(), ['alice', 'bob']);
});

test('pause and resume keep the time that was left', () => {
  const { room, clock, join } = setup();
  join('alice');
  room.act('alice', { type: 'start' });
  clock.add(60000);
  room.act('alice', { type: 'pause' });
  const left = room.timeLeft();
  clock.add(10 * 60000);
  assert.equal(room.timeLeft(), left);
  room.act('alice', { type: 'resume' });
  assert.equal(room.timeLeft(), left);
});

test('reset clears the pause', () => {
  const { room, join } = setup();
  join('alice');
  room.act('alice', { type: 'start' });
  room.act('alice', { type: 'pause' });
  room.act('alice', { type: 'reset' });
  assert.equal(room.phase, 'idle');
  assert.equal(room.pausedLeft, 0);
  assert.equal(room.pausedBy, '');
});

test('strict mode wilts the sprout of someone away longer than the grace period', () => {
  const { room, clock, join, fx } = setup();
  join('alice'); join('bob');
  room.act('alice', { type: 'strict', on: true });
  room.act('bob', { type: 'strict', on: true });
  room.act('alice', { type: 'start' });
  // alice steps away twice for short stretches: fine
  for (let i = 0; i < 3; i++) { room.act('alice', { type: 'away', away: true }); clock.add(STRICT_GRACE - 5000); room.act('alice', { type: 'away', away: false }); clock.add(1000); }
  // bob leaves once for too long
  room.act('bob', { type: 'away', away: true }); clock.add(STRICT_GRACE + 2000); room.act('bob', { type: 'away', away: false });
  clock.add(room.settings.focusMin * 60000);
  room.tick();
  const wilted = fx.filter(f => f.kind === 'wilted').map(f => f.to);
  assert.deepEqual(wilted, ['bob']);
});

test('ban keeps someone out; kick only for a while', () => {
  const { room, clock, join, fx } = setup();
  join('host'); join('troll'); join('noisy');
  room.act('host', { type: 'ban', to: 'troll' });
  room.act('host', { type: 'kick', to: 'noisy' });
  assert.ok(fx.some(f => f.type === 'kick' && f.id === 'troll'));
  assert.equal(join('troll'), null);
  assert.equal(join('noisy'), null);
  clock.add(11 * 60000);
  assert.ok(join('noisy'));
  assert.equal(join('troll'), null);
});

test('a locked world only lets back people who were already there', () => {
  const { room, join } = setup();
  join('host'); join('friend');
  room.act('host', { type: 'lock', on: true });
  room.leave('friend');
  assert.ok(join('friend'));
  assert.equal(join('stranger'), null);
});

test('a private world fills up at the member cap', () => {
  const { room, join } = setup();
  for (let i = 0; i < MAX_MEMBERS; i++) assert.ok(join('p' + i));
  assert.equal(join('late'), null);
});

test('two reports in a private world remove someone for an hour', () => {
  const { room, join } = setup();
  join('host'); join('a'); join('b'); join('rude');
  room.act('a', { type: 'report', to: 'rude' });
  room.act('a', { type: 'report', to: 'rude' }); // the same person twice counts once
  assert.ok(room.members.has('rude'));
  room.act('b', { type: 'report', to: 'rude' });
  assert.ok(!room.members.has('rude'));
  assert.ok(room.isBanned('rude'));
});

test('blocked people cannot nudge or high-five you', () => {
  const { room, join, fx } = setup();
  join('a', { blocked: ['b'] }); join('b');
  room.act('b', { type: 'nudge', to: 'a' });
  room.act('b', { type: 'highfive', to: 'a' });
  assert.equal(fx.filter(f => f.kind === 'nudge' || f.kind === 'highfive').length, 0);
});

test('nudges have a cooldown per person', () => {
  const { room, clock, join, fx } = setup();
  join('a'); join('b');
  for (let i = 0; i < 5; i++) { room.act('a', { type: 'nudge', to: 'b' }); clock.add(1000); }
  assert.equal(fx.filter(f => f.kind === 'nudge').length, 1);
});

test('cheers and emotes cannot be spammed', () => {
  const { room, join, fx } = setup();
  join('a'); join('b');
  for (let i = 0; i < 30; i++) { room.act('a', { type: 'cheerAll' }); room.act('a', { type: 'emote', emote: 'wave' }); }
  assert.ok(fx.filter(f => f.kind === 'cheerAll').length <= 2);
  assert.ok(fx.filter(f => f.kind === 'emote').length <= 12);
});

test('chat filter blocks hate and floods', () => {
  const { room, join, fx } = setup();
  join('a'); join('b');
  room.act('a', { type: 'chat', text: 'kys' });
  assert.equal(fx.filter(f => f.kind === 'chat').length, 0);
  for (let i = 0; i < 10; i++) room.act('b', { type: 'chat', text: 'hello ' + i });
  assert.equal(fx.filter(f => f.kind === 'chat').length, 6);
});

test('public worlds need level 12', () => {
  const { room, join } = setup();
  join('low', { level: 3 });
  room.act('low', { type: 'public', value: true });
  assert.equal(room.isPublic, false);
});

test('break arcade picks a game, clamps scores and clears after the break', () => {
  const { room, clock, join, fx } = setup();
  join('a'); join('b');
  room.act('a', { type: 'settings', settings: { focusMin: 1, shortMin: 5 } });
  room.act('a', { type: 'arcade', on: true });
  room.act('b', { type: 'arcade', on: true });
  room.act('a', { type: 'start' });
  clock.add(61000); room.tick();
  assert.equal(room.phase, 'break');
  const g = room.arcade;
  assert.ok(g && g.players.length >= 1);
  clock.add(5100);
  if (g.kind === 'four') {
    room.act(g.turn, { type: 'g4', gid: g.id, col: 0 });
    assert.equal(g.board.filter(Boolean).length, 1);
  } else {
    room.act('a', { type: 'gscore', gid: g.id, score: 1e9, final: true });
    assert.ok(g.scores.a <= 1500);
  }
  clock.add(5 * 60000); room.tick(); room.tick();
  assert.notEqual(room.phase, 'break');
  assert.equal(room.arcade, null);
});

test('four in a row detects a win and names the winner', () => {
  const { room, clock, join } = setup();
  join('a'); join('b');
  room.phase = 'break'; room.endsAt = clock.now() + 10 * 60000;
  room.arcade = { id: 'g1', kind: 'four', players: ['a', 'b'], names: { a: 'a', b: 'b' }, startsAt: clock.now(), endsAt: clock.now() + 90000, scores: {}, final: {}, board: Array(42).fill(0), turn: 'a', turnEnds: clock.now() + 15000 };
  for (let i = 0; i < 3; i++) { room.act('a', { type: 'g4', gid: 'g1', col: 0 }); room.act('b', { type: 'g4', gid: 'g1', col: 1 }); }
  room.act('a', { type: 'g4', gid: 'g1', col: 0 });
  assert.equal(room.arcade.results.winner, 'a');
});

test('people who drop off are cleared and the host passes on', () => {
  const { room, clock, join } = setup();
  join('a'); join('b');
  room.drop('a');
  clock.add(61000); room.tick();
  assert.equal(room.hostId, 'b');
  clock.add(180000); room.tick();
  assert.ok(!room.members.has('a'));
});

test('streaks count back from today and tolerate today not started', () => {
  const s = emptyStats();
  addFocus(s, 25, '2026-12-25'); addFocus(s, 25, '2026-12-26'); addFocus(s, 25, '2026-12-27');
  assert.equal(streak(s, '2026-12-27'), 3);
  assert.equal(streak(s, '2026-12-28'), 3);
  assert.equal(streak(s, '2026-12-30'), 0);
});

test('a credited round adds XP and can level up', () => {
  const s = emptyStats();
  const r = creditRound(s, { minutes: 50, groupSize: 3, day: '2026-12-28', localHour: 9, uid: 'u1' });
  assert.ok(s.xp > 0);
  assert.ok(r.toLevel >= r.fromLevel);
});

test('a running round survives a server restart and still counts', () => {
  const { room, clock, join } = setup();
  join('alice'); join('bob');
  room.act('alice', { type: 'start' });
  clock.add(10 * 60000);
  const saved = JSON.parse(JSON.stringify(room.save()));
  // the server comes back a minute later with the saved world
  clock.add(60000);
  const back = new RoomCore({ id: room.id, now: clock.now, saved });
  const fx = []; back.on((type, d) => fx.push({ type, ...d }));
  assert.equal(back.phase, 'focus');
  assert.equal(back.hostId, 'alice');
  assert.ok(Math.abs(back.timeLeft() - (room.settings.focusMin - 11) * 60000) < 2000);
  back.join({ id: 'alice', name: 'alice', avatar: {}, level: 5 });
  clock.add((room.settings.focusMin - 11) * 60000 + 1000); back.tick();
  assert.equal(back.phase, 'break');
  // bob's app hadn't reconnected yet, but he was part of the round, so it still counts for him
  assert.deepEqual(fx.find(f => f.type === 'focusDone').members.sort(), ['alice', 'bob']);
});

test('a round saved long ago does not restart, and an empty round grows nothing', () => {
  const { room, clock, join } = setup();
  join('alice');
  room.act('alice', { type: 'start' });
  const saved = JSON.parse(JSON.stringify(room.save()));
  clock.add(3 * 3600000);
  const back = new RoomCore({ id: room.id, now: clock.now, saved });
  assert.equal(back.phase, 'idle');
  const { room: r2, clock: c2, join: j2 } = setup();
  j2('solo'); r2.act('solo', { type: 'start' }); r2.leave('solo');
  const before = r2.garden.totalMin;
  c2.add(r2.settings.focusMin * 60000 + 1000); r2.tick();
  assert.equal(r2.garden.totalMin, before);
});

test('a round that ran out while the server slept still counts when the world wakes up', () => {
  const { room, clock, join } = setup();
  join('alice'); join('bob');
  room.act('alice', { type: 'start' });
  clock.add(16 * 60000); // the free server goes to sleep 16 minutes in
  const saved = JSON.parse(JSON.stringify(room.save()));
  clock.add(2 * 3600000); // alice opens the app two hours later
  const back = new RoomCore({ id: room.id, now: clock.now, saved });
  const fx = []; back.on((type, d) => fx.push({ type, ...d }));
  const before = back.garden.sessions;
  back.join({ id: 'alice', name: 'alice', avatar: {}, level: 5 });
  back.tick();
  assert.deepEqual(fx.find(f => f.type === 'focusDone').members.sort(), ['alice', 'bob']);
  assert.equal(back.garden.sessions, before + 1);
  assert.equal(back.phase, 'idle'); // no stale break left running
  assert.ok(fx.some(f => f.kind === 'system' && /while everyone was away/.test(f.text)));
});

test('a locked phone still counts in gentle focus, but not in strict, and late joiners do not count', () => {
  const { room, clock, join, fx } = setup();
  join('host'); join('locked'); join('strictone');
  room.act('strictone', { type: 'strict', on: true });
  room.act('host', { type: 'start' });
  clock.add(60000); room.drop('locked'); room.drop('strictone');
  clock.add((room.settings.focusMin - 3) * 60000); room.tick();
  join('late');
  clock.add(2 * 60000 + 1000); room.tick();
  const done = fx.find(f => f.type === 'focusDone');
  assert.deepEqual(done.members.sort(), ['host', 'locked']);
  assert.ok(fx.some(f => f.kind === 'wilted' && f.to === 'strictone'));
});

test('a streak forgives one day off a week, but not two in a row', () => {
  const days = (...list) => ({ days: Object.fromEntries(list.map(d => ['2026-12-' + String(d).padStart(2, '0'), 25])) });
  assert.equal(streak(days(20, 21, 23, 24), '2026-12-24'), 4, 'the 22nd was a day off');
  assert.equal(streak(days(20, 21, 24, 25), '2026-12-25'), 2, 'two in a row end it');
  assert.equal(streak(days(18, 20, 21, 23, 24), '2026-12-24'), 4, 'only one in a week');
  assert.equal(streak(days(10, 12, 13, 14, 15, 16, 17, 19, 20), '2026-12-20'), 9, 'a new one after six more days');
  assert.equal(streak(days(24), '2026-12-26'), 1, 'yesterday off, today still open');
  assert.equal(streak({ days: {} }, '2026-12-26'), 0);
});

test('a name is never cut through the middle of an emoji', () => {
  assert.equal(cut('a'.repeat(23) + '🌸', 24), 'a'.repeat(23));
  assert.equal(cut('Bo 🌸', 24), 'Bo 🌸'); assert.equal(cut(null, 5), '');
});
