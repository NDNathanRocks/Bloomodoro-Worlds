// The iPhone's lock screen round: it should hear about changes, and only changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LiveRound, liveRound } from '../public/js/live.js';

const state = (over = {}) => ({ id: 'abcd1234', name: 'Study club', theme: 'reef', phase: 'focus', pausedLeft: 0, endsAt: 5000, members: [{ online: true }, { online: true }, { online: false }], ...over });
const len = 25 * 60000;

test('describes a round in seconds, counting only people who are here', () => {
  assert.deepEqual(liveRound(state(), { left: 60000, len }), { roomId: 'abcd1234', phase: 'focus', paused: false, left: 60, length: 1500, worldName: 'Study club', theme: 'reef', style: 'garden', stage: 11, people: 2 });
  assert.equal(liveRound(state({ phase: 'idle' }), { left: len, len }), null);
  assert.equal(liveRound(state(), { left: len + 900, len }).left, 1500, 'a small clock gap never makes the round longer than it is');
});

test('the picture moves on twelve times a round, and changes with the style you picked', () => {
  const calls = [], live = new LiveRound((m, d) => { calls.push(d); });
  for (let left = len; left > 0; left -= 1000) live.update(state(), { left, len });
  assert.deepEqual(calls.map(c => c.stage), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  live.style = 'walk'; live.update(state(), { left: 1000, len });
  assert.equal(calls.at(-1).style, 'walk');
});

test('tells the phone once per change, not every tick', () => {
  const calls = [], live = new LiveRound((m, d) => { calls.push([m, d]); });
  live.update(state({ phase: 'idle' }), { left: len, len });
  assert.equal(calls.length, 0, 'nothing to end before a round');
  for (let i = 0; i < 20; i++) live.update(state(), { left: len - i * 250, len });
  assert.equal(calls.length, 1);
  live.update(state({ pausedLeft: 9000 }), { left: 9000, len });
  live.update(state({ endsAt: 9999 }), { left: 9000, len });
  live.update(state({ endsAt: 9999 }), { left: 0, len });
  live.update(state({ phase: 'break', endsAt: 12000 }), { left: 300000, len: 300000 });
  live.update(null, {}); live.update(null, {});
  assert.deepEqual(calls.map(c => c[0]), ['show', 'show', 'show', 'show', 'end']);
  assert.equal(calls[1][1].paused, true);
  assert.equal(calls[3][1].phase, 'rest');
});
