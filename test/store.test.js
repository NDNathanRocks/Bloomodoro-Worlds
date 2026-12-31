// Saving to Postgres, with a pretend database that refuses what the real one refuses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PgStore } from '../store.js';

function db() {
  const saved = new Map();
  return { saved, pool: { async query(sql, [id, data] = []) {
    if (!/^insert/.test(sql)) return { rows: [] };
    const text = typeof data === 'string' ? data : JSON.stringify(data);
    if (/\\u0000|\\ud[89a-f]/i.test(text)) throw new Error('unsupported Unicode escape sequence');
    if (id === 'broken') throw Object.assign(new Error('invalid input syntax for type json'), { code: '22P02' });
    saved.set(id, JSON.parse(text)); return { rows: [] };
  } } };
}
// The next try is far enough away to be left out of the test.
const quiet = s => { clearTimeout(s.timer); s.timer = null; };
const open = () => { const s = new PgStore('postgres://x'), d = db(); s.pool = d.pool; clearTimeout(s.timer); return { s, saved: d.saved }; };

test('half an emoji or a stray character never stops a save', async () => {
  const { s, saved } = open();
  s.putUser({ id: 'a', name: 'Rose \ud83c', about: 'hi\u0000there' }); s.putUser({ id: 'b', name: 'Bo 🌸' });
  await s.save(); clearTimeout(s.timer);
  assert.equal(saved.get('b').name, 'Bo 🌸'); assert.ok(saved.get('a').name.startsWith('Rose'));
});

test('one record the database refuses does not hold up everyone else', async () => {
  const { s, saved } = open();
  s.putUser({ id: 'broken' }); s.putUser({ id: 'b', name: 'Bo' }); s.putRoom({ id: 'r', name: 'R' });
  await s.save().catch(() => {}); clearTimeout(s.timer);
  assert.ok(saved.has('b')); assert.ok(saved.has('r'));
});

test('when the database is away, everything waits and is saved later', async () => {
  const { s, saved } = open(), real = s.pool; let tries = 0;
  s.pool = { query: async () => { tries++; throw Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }); } };
  for (let i = 0; i < 50; i++) s.putUser({ id: 'u' + i });
  await s.save().catch(() => {}); clearTimeout(s.timer); s.timer = null;
  assert.ok(tries < 10, 'it does not try all 50 against a database that is away');
  s.pool = real; await s.save(); clearTimeout(s.timer); assert.equal(saved.size, 50);
});
