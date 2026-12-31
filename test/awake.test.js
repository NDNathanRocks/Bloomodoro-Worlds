import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { napTime, NAP } from '../awake.js';

const at = h => new Date(Date.UTC(2027, 0, 5, h, 59));
test('the server naps only at night, and stays inside the free hours', () => {
  const awake = [...Array(24).keys()].filter(h => !napTime(at(h)));
  assert.equal(napTime(at(NAP.from)), true); assert.equal(napTime(at(NAP.to)), false); assert.equal(napTime(at(NAP.from - 1)), false);
  assert.ok(awake.length * 31 <= 600, 'leaves at least 150 hours a month for other free services');
  // The outside knock keeps the same hours.
  const [, hours] = readFileSync(new URL('../.github/workflows/awake.yml', import.meta.url), 'utf8').match(/cron: '\S+ (\S+) /);
  const knocks = hours.split(',').flatMap(x => { const [a, b = a] = x.split('-').map(Number); return Array.from({ length: b - a + 1 }, (_, i) => a + i); });
  assert.deepEqual(knocks, awake);
});
