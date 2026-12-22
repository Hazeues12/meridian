import test from 'node:test';
import assert from 'node:assert/strict';
import { ARCS, clueSpots, stepText, kmBetween } from '../src/sim/arcs.js';
import { VILLAINS } from '../src/data/villains.js';
test('every villain has a story mission in its own city', () => {
  assert.equal(VILLAINS.length, 10); assert.equal(ARCS.length, VILLAINS.length);
  for (const v of VILLAINS) { const a = ARCS.find((x) => x.villain === v.id); assert.ok(a, v.id); assert.ok(kmBetween(a.lat, a.lon, v.lat, v.lon) < 25, `${v.id} mission is in ${v.city}`); }
});
test('clues sit 250–650 m from the landmark and stay put', () => {
  for (const a of ARCS) { const s = clueSpots(a); assert.equal(s.length, 3); for (const p of s) { const m = kmBetween(a.lat, a.lon, p.lat, p.lon) * 1000; assert.ok(m > 240 && m < 660, `${a.villain} ${m}`); } assert.deepEqual(s, clueSpots(a)); }
});
test('each step says what to do', () => { const a = ARCS[0]; assert.match(stepText(a, { step: 0, found: [] }), /Meet/); assert.match(stepText(a, { step: 1, found: [0] }), /1 of 3/); assert.match(stepText(a, { step: 2, found: [] }), /stop/); });
test('new villains are original and say how their fights change', () => {
  const BANNED = /superman|joker|lex|doom|magneto|thanos|venom|bane|sinestro|darkseid|ultron/i;
  for (const v of VILLAINS) assert.ok(!BANNED.test(JSON.stringify(v)), v.id);
  for (const id of ['mire', 'halcyon', 'basalt', 'vesper']) { const v = VILLAINS.find((x) => x.id === id); assert.ok(v.phase2 && v.phase3 && v.tactic, id); }
});
