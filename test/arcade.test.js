import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAMES, pickGame, mulberry32, dropFour, fourWinner, MAX_SCORE } from '../public/js/arcade.js';

test('picks only games that fit the time left', () => {
  for (let s = 1; s < 200; s++) {
    const k = pickGame(mulberry32(s), { theme: 'meadow', players: 1, msLeft: 60000 });
    assert.ok(k && GAMES[k].dur + 14000 <= 60000, k);
    assert.ok(!GAMES[k].duel && !GAMES[k].worlds);
  }
  assert.equal(pickGame(mulberry32(1), { theme: 'meadow', players: 4, msLeft: 20000 }), null);
});
test('world games only come up in their worlds', () => {
  const seen = new Set();
  for (let s = 1; s < 400; s++) seen.add(pickGame(mulberry32(s), { theme: 'reef', players: 2, msLeft: 10 * 60000 }));
  assert.ok(seen.has('fish'));
  assert.ok(!seen.has('wire') && !seen.has('rhythm') && !seen.has('reps'));
});
test('every scored game has a score cap', () => {
  for (const k of Object.keys(GAMES)) if (k !== 'four') assert.ok(MAX_SCORE[k] > 0, k);
});
test('four in a row: drops stack and diagonals win', () => {
  const b = Array(42).fill(0);
  assert.equal(dropFour(b, 3, 1), 38);
  assert.equal(dropFour(b, 3, 2), 31);
  const d = Array(42).fill(0);
  for (const [c, n] of [[0, 1], [1, 2], [2, 3], [3, 4]]) { for (let i = 0; i < n - 1; i++) dropFour(d, c, 2); dropFour(d, c, 1); }
  assert.equal(fourWinner(d).who, 1);
  const full = Array(42).fill(0);
  for (let c = 0; c < 7; c++) for (let r = 0; r < 6; r++) dropFour(full, c, ((r >> 1) + c) % 2 + 1);
  for (let c = 0; c < 7; c++) assert.equal(dropFour(full, c, 1), -1);
});
