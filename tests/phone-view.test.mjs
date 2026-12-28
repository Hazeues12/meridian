import test from 'node:test';
import assert from 'node:assert/strict';
import { StabilityBudget, phonePixelRatio } from '../src/core/stability.js';
import { CrowdBudget } from '../src/data/crowd-budget.js';
import { needsLight } from '../src/core/crashwatch.js';
import { poolFor, whoIs } from '../src/world/avatars.js';
import { capeGrid } from '../src/hero/avatar.js';
import { sandRings } from '../src/world/sand.js';

test('a phone never draws a blocky picture, whatever the slowdown', () => {
  for (const tier of [0, 1, 2]) for (const gov of [1, 0.85, 0.7, 0.5]) for (const [w, h] of [[390, 743], [844, 390], [1024, 768]]) {
    const r = phonePixelRatio(w, h, 3, gov, tier); assert.ok(r >= 1.1 && r <= 1.75, `${r}`);
  }
  assert.equal(phonePixelRatio(390, 743, 1, 1, 2), 1);
});
test('a phone ignores loading stutter, eases off in real lag, and comes back by itself', () => {
  const b = new StabilityBudget({ low: true, phone: true }), start = b.tier;
  for (let i = 0; i < 80; i++) b.frame(300, true, false); assert.equal(b.tier, start, 'first half minute');
  for (let i = 0; i < 100; i++) b.frame(120, true, false); assert.equal(b.tier, 2);
  for (let i = 0; i < 700; i++) b.frame(16, true, false); assert.equal(b.tier, 1, 'back without waiting for the map to settle');
});
test('slowed-down phones still get a street full of people and cars', () => {
  const b = new CrowdBudget({ mobile: true }); b.setStability(2); for (let i = 0; i < 400; i++) b.update(1);
  assert.ok(b.target >= 40 && b.carTarget >= 18); b.setStability(1); assert.ok(b.limit >= 120);
});
test('one swipe-away is not a crash; a real failure or two in a row is', () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage'), d = new Map(); Object.defineProperty(globalThis, 'localStorage', { value: { getItem: (k) => d.get(k) ?? null, setItem: (k, v) => d.set(k, String(v)) }, configurable: true });
  try { const t = Date.now(), put = (o) => d.set('meridian.session', JSON.stringify({ t, start: t - 60000, alive: 60, clean: false, ...o }));
    put({}); assert.equal(needsLight(t + 1000), false); put({ streak: 1 }); assert.equal(needsLight(t + 1000), true); put({ failure: 'webgl-context-lost' }); assert.equal(needsLight(t + 1000), true); put({ clean: true }); assert.equal(needsLight(t + 1000), false);
  } finally { if (had) Object.defineProperty(globalThis, 'localStorage', had); else delete globalThis.localStorage; }
});
test('the same person always looks the same, from the right pool', () => {
  const p = poolFor(840); for (let i = 0; i < 200; i++) { const look = { her: i % 2 === 0, kid: i % 9 === 0 }, a = whoIs(i, look, p); assert.equal(a, whoIs(i, look, p)); assert.ok((look.kid ? (look.her ? p.girl : p.boy) : look.her ? p.f : p.m).includes(a)); }
});
test('the cape sheet passes through its coarse net at the edges and has no holes in its numbers', () => {
  const R = 5, C = 4, g = capeGrid(R, C, 2, 3), p = new Float32Array(R * C * 3), n = new Float32Array(R * C * 3); for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const i = (r * C + c) * 3; p[i] = c; p[i + 1] = -r; n[i + 2] = 1; }
  g.fit(p, n); const a = g.geo.attributes.position.array; assert.ok([...a].every(Number.isFinite)); assert.ok(Math.abs(a[0]) < 1e-5 && Math.abs(a[(g.n - 1) * 3] - 3) < 1e-5);
});
test('parks and sand are told apart on the ground map', () => {
  const sq = (x) => [x, 0, x + 10, 0, x + 10, 10, x, 10], a = { p_poly: [0, 1, 2], p_ring: [0, 4, 8], p_v: Float32Array.from([...sq(0), ...sq(50)]), p_cls: [3, 0] };
  assert.equal(sandRings(a, -5, -5, 90, 90).length, 1); assert.equal(sandRings(a, -5, -5, 90, 90, true)[0][0][0], 50);
});
test('repeated severe phone freezes enter recovery even in initial loading grace period', () => {
  const b=new StabilityBudget({phone:true,low:true});
  for(let i=0;i<3;i++)b.frame(2500,false,false);assert.equal(b.tier,1);
  b.frame(2000,true,false);b.frame(16,true,false);assert.equal(b.tier,1,'one slow load is not enough');
  b.frame(1000,true,false);b.frame(1200,true,false);assert.equal(b.tier,1);
  assert.ok(b.frame(1200,true,false));assert.equal(b.tier,2);assert.ok(b.age<30000);
  for(let i=0;i<700;i++)b.frame(16,true,false);assert.equal(b.tier,1);
});
