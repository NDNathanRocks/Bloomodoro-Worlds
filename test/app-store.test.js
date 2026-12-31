import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readKey } from '../scripts/app-store.mjs';

const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });

test('the Apple key is read however it was pasted', () => {
  const lines = pem.trim().split('\n'), body = lines.slice(1, -1).join('\n');
  const ways = { whole: pem, windows: pem.replace(/\n/g, '\r\n'), oneLine: pem.replace(/\n/g, ' '), joined: pem.replace(/\n/g, ''), escaped: pem.replace(/\n/g, '\\n'), quoted: `"${pem}"`, noEnds: body, noFirst: lines.slice(1).join('\n'), encoded: Buffer.from(pem).toString('base64') };
  for (const [name, text] of Object.entries(ways)) assert.ok(readKey(text).equals(privateKey), name);
});

test('a bad Apple key is described without showing it', () => {
  assert.throws(() => readKey('SECRETTEXT123'), e => /too short/.test(e.message) && !e.message.includes('SECRETTEXT123'));
});
