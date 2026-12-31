// The evening note about a streak: once, at seven, and only when it helps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { streakAlert, StreakReminder } from '../public/js/native.js';

const at = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime();
const when = (a, now) => { const d = new Date(now + a.in * 1000); return [d.getDate(), d.getHours(), d.getMinutes()]; };

test('comes this evening when nothing was focused today', () => assert.deepEqual(when(streakAlert({ days: {} }, 3, at(10, 9), '2026-12-10'), at(10, 9)), [10, 19, 0]));
test('waits for tomorrow once today is done, or when seven has passed', () => {
  assert.deepEqual(when(streakAlert({ days: { '2026-12-10': 25 } }, 3, at(10, 9), '2026-12-10'), at(10, 9)), [11, 19, 0]);
  assert.deepEqual(when(streakAlert({ days: {} }, 3, at(10, 21), '2026-12-10'), at(10, 21)), [11, 19, 0]);
});
test('says nothing without a streak, and is taken back when switched off', () => {
  assert.equal(streakAlert({ days: {} }, 1, at(10, 9), '2026-12-10'), null);
  const sent = [], r = new StreakReminder(d => { sent.push(d); });
  r.update({ days: {} }, 3, at(10, 9), '2026-12-10'); r.update({ days: {} }, 3, at(10, 9, 5), '2026-12-10');
  assert.equal(sent.length, 1, 'not set again every second');
  r.update({ days: {} }, 3, at(10, 10), '2026-12-10', false);
  assert.deepEqual(sent[1], { owns: ['streak'], alerts: [] });
});
