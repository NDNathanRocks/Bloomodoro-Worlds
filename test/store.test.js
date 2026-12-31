// Saving: a busy world must still be written to disk, and never half-written.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { openStore } from '../store.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));

test('constant changes do not hold up saving', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bloom-store-'));
  try {
    const store = await openStore({ dataDir: dir });
    for (let i = 0; i < 20; i++) { store.putRoom({ id: 'busy', n: i }); await sleep(100); }
    const saved = JSON.parse(readFileSync(path.join(dir, 'store.json'), 'utf8'));
    assert.equal(saved.rooms.busy.id, 'busy');
    store.putRoom({ id: 'busy', n: 99 });
    await Promise.all([store.save(), store.save(), store.save()]);
    assert.equal(JSON.parse(readFileSync(path.join(dir, 'store.json'), 'utf8')).rooms.busy.n, 99);
    await sleep(1300); // let the last timer finish before the folder goes
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
