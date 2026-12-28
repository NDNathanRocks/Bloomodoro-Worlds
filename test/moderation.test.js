import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moderate } from '../public/js/moderation.js';

const blocked = (t, o) => assert.equal(moderate(t, o).ok, false, `should block: ${t}`);
const allowed = (t, o) => assert.equal(moderate(t, o).ok, true, `should allow: ${t}`);

test('blocks slurs and threats, including disguised spellings', () => {
  for (const t of ['kys', 'k y s', 'go kill yourself', 'i will find you', 'n1gg3r', 'f a g g o t', 'kіll yourself']) blocked(t);
});
test('allows ordinary words that contain blocked strings', () => {
  for (const t of ['raccoon', 'grape juice', 'Scunthorpe', 'class assignment', 'therapist appointment', 'skyscraper', 'shut up, that is amazing']) allowed(t);
});
test('softens everyday swearing', () => {
  const r = moderate('this is fucking hard');
  assert.equal(r.ok, true);
  assert.ok(!/fucking/i.test(r.text));
});
test('turns away put-downs', () => { blocked('you are a loser'); blocked('nobody likes you'); });
test('blocks links and handles in community worlds only', () => {
  blocked('join www.example.com', { open: true });
  blocked('add me on snap coolkid99', { open: true });
  allowed('the essay is due friday');
});
test('reserved names cannot be taken', () => { blocked('Admin', { where: 'name' }); blocked('m0derator', { where: 'name' }); allowed('Priya', { where: 'name' }); });
test('strips invisible characters', () => {
  const r = moderate('hi\u200b\u200bthere');
  assert.equal(r.ok, true);
  assert.ok(!/\u200b/.test(r.text));
});
