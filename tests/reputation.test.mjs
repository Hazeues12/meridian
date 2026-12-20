import test from 'node:test';
import assert from 'node:assert/strict';
import { Reputation, districtOf } from '../src/sim/reputation.js';
import { makeHeadline } from '../src/sim/news.js';
import { defaultState } from '../src/core/save.js';
import { mulberry32 } from '../src/core/rng.js';

const fresh = () => new Reputation(defaultState().rep);

test('rescues raise trust, collateral lowers it and raises fear', () => {
  const r = fresh(), d = districtOf(100, -200);
  r.record({ kind: 'rescue', district: d, weight: 5 });
  const up = r.trust(d); assert.ok(up > 0);
  r.record({ kind: 'collateral', district: d, weight: 10 });
  assert.ok(r.trust(d) < up);
  assert.ok(r.fear(d) > 0);
});
test('trust and fear stay within -100..100 and bad input is harmless', () => {
  const r = fresh();
  for (let i = 0; i < 500; i++) r.record({ kind: 'kill', district: 'a', weight: 50 });
  assert.ok(r.trust('a') >= -100 && r.fear('a') <= 100 && r.rep.trust >= -100);
  r.record({ kind: 'nonsense', district: 'a', weight: 1 }); r.record({ kind: 'rescue', district: 'a', weight: NaN }); r.record({ kind: 'rescue', weight: -5 });
  assert.ok(Number.isFinite(r.trust('a')));
});
test('district memory survives a JSON save/load round trip', () => {
  const r = fresh(); r.record({ kind: 'rescue', district: '0,0', weight: 8 }); r.record({ kind: 'collateral', district: '1,0', weight: 8 });
  const copy = new Reputation(JSON.parse(JSON.stringify(r.rep)));
  assert.equal(copy.trust('0,0'), r.trust('0,0')); assert.equal(copy.trust('1,0'), r.trust('1,0'));
  assert.equal(copy.topRumor(), r.topRumor());
});
test('memory is capped at 200 entries', () => {
  const r = fresh(); for (let i = 0; i < 1000; i++) r.record({ kind: 'miss', district: String(i % 7), weight: 1 });
  assert.equal(r.rep.memory.length, 200);
  const big = fresh(); big.rep.memory = Array.from({ length: 999 }, () => ({})); big._clean(); assert.equal(big.rep.memory.length, 200);
});
test('rumours spread to neighbours, fade, and stay bounded', () => {
  const r = fresh(); for (let i = 0; i < 30; i++) r.record({ kind: 'rescue', district: '0,0', weight: 20 });
  for (let i = 0; i < 4000; i++) r.tick(20);
  assert.ok(r.rep.rumors.length <= 24);
  r.rep.rumors = [{ text: 'x', district: '0,0', kind: 'rescue', strength: 0.06 }]; for (let i = 0; i < 100; i++) r.tick(60);
  assert.equal(r.rep.rumors.length, 0, 'weak rumours die');
});
test('a corrupt rep object is repaired, not thrown on', () => {
  const r = new Reputation({ trust: 'x', districts: 5, rumors: null, memory: 3 });
  r.record({ kind: 'rescue', district: 'z', weight: 3 }); assert.ok(r.trust('z') > 0);
});
test('headlines are authored, seeded and survive a failing AI hook', () => {
  const e = { outcome: 'success', type: 'fire', saved: 7, lost: 0, place: 'Midtown' };
  const a = makeHeadline(e, mulberry32(4)), b = makeHeadline(e, mulberry32(4));
  assert.equal(a, b); assert.ok(a.includes('Midtown') || a.includes('7'));
  assert.equal(makeHeadline(e, mulberry32(4), () => { throw new Error('offline'); }), a);
  assert.equal(makeHeadline(e, mulberry32(4), () => 'AI line ok'), 'AI line ok');
  for (const o of ['partial', 'failed', 'collateral', 'flee']) assert.ok(makeHeadline({ ...e, outcome: o }, mulberry32(1)).length > 10);
});

test('a stopped threat with nobody to carry out does not claim "0 saved"', () => {
  const t = makeHeadline({ outcome: 'success', type: 'armored', saved: 0, lost: 0, place: 'Midtown' }, () => 0.1);
  assert.ok(!/\b0\b/.test(t), t);
  const f = makeHeadline({ outcome: 'failed', type: 'armored', saved: 0, lost: 0, place: 'Midtown' }, () => 0.9);
  assert.ok(!/: 0 lost/.test(f), f);
});
