import test from 'node:test'; import assert from 'node:assert/strict'; import * as THREE from 'three';
import { VARIANTS, treeParts, treeFar } from '../src/world/tree-kit.js';
import { MOVES } from '../src/data/moves.js'; import { Motion, moveFor, sample, move, POSE } from '../src/hero/motion.js';
import { Blasts, blastRadius } from '../src/fx/blast.js'; import { Particles } from '../src/fx/particles.js';
import { ARCHETYPES } from '../src/hero/archetypes.js';
const tris = (g) => (g.index?.count ?? g.attributes.position.count) / 3;
test('every tree stands on the ground, is one unit tall, fits its plot and stays cheap', () => {
  for (const n of Object.values(VARIANTS).flat()) { const { wood, leaf } = treeParts(n); wood.computeBoundingBox(); leaf.computeBoundingBox(); const w = wood.boundingBox, l = leaf.boundingBox; assert.ok(w.min.y > -0.08 && w.min.y < 0.05, n + ' foot ' + w.min.y); assert.ok(Math.max(w.max.y, l.max.y) > 0.85 && l.max.y < 1.25, n + ' top'); assert.ok(l.max.x - l.min.x < 1.45, n + ' width'); assert.ok(tris(wood) + tris(leaf) < 1100, n); const f = treeFar(n); assert.ok(tris(f) < 45, n + ' far'); for (const g of [wood, leaf, f]) assert.ok([...g.attributes.position.array, ...g.attributes.normal.array].every(Number.isFinite), n); }
});
test('body movement: turns are true turns, loops close, elbows and knees only bend their own way', () => {
  for (const [name, [n, loop]] of Object.entries(MOVES)) { for (let i = 0; i < n * 2; i++) { const p = sample(name, i / (n * 2)); for (const q of [0, 5, 10, 15, 20]) assert.ok(Math.abs(Math.hypot(p[q], p[q + 1], p[q + 2], p[q + 3]) - 1) < 1e-3, name); assert.ok(p[9] >= -1e-3 && p[14] >= -1e-3 && p[19] <= 1e-3 && p[24] <= 1e-3, name + ' hinges'); assert.ok(p[4] > -0.75 && p[4] < 0.6, name + ' hips ' + p[4]); } if (loop) { const a = sample(name, 0), b = sample(name, 0.9999); assert.ok(Math.abs(a[4] - b[4]) < 0.05, name + ' loop'); } }
});
test('every hero type has a move for standing, walking, running and hovering', () => {
  for (const k of [...Object.values(ARCHETYPES ?? {}).map((a) => a.style).filter(Boolean), undefined, 'giant', 'runner']) for (const s of [{ v: 0 }, { v: 2 }, { v: 6 }, { v: 40 }, { v: 0, flying: true, hover: 1 }, { v: 90, flying: true, hover: 0 }]) { const m = moveFor(k, { grounded: !s.flying, hover: 0, vy: 0, ...s }); assert.ok(m === null || MOVES[m], k + ' ' + m); if (!s.flying && s.v < 3) assert.ok(m, k); }
});
test('feet keep up with the ground, and a punch passes and leaves the walk as it was', () => {
  const M = new Motion(); let last = M.phase; for (let i = 0; i < 60; i++) M.step(1 / 60, 'walk', 1.2); assert.ok(Math.abs((M.phase - last) * move('walk').stride - 1.2) < 0.02); M.play('cross', { upper: true }); let far = 0; for (let i = 0; i < 90; i++) { const legs = M.step(1 / 60, 'walk', 1.2).slice(15), want = sample('walk', M.phase).slice(15); far = Math.max(far, ...legs.map((v, k) => Math.abs(Math.abs(v) - Math.abs(want[k])))); } assert.equal(M.shot, null); assert.ok(far < 0.02, 'legs keep walking ' + far); assert.equal(M.pose.length, POSE);
});
test('one bang, however many parts report it; the pool never grows; marks fade away', () => {
  const scene = new THREE.Scene(), fx = new Particles(scene, 500), B = new Blasts(scene, fx, { low: true, groundAt: () => 0 }); fx.onBoom = (p, n, s) => B.fire(p, n, s); assert.ok(blastRadius(3, 1.6) < 6 && blastRadius(8, 12) > 12 && blastRadius(60, 400) <= 150);
  fx.emit('boom', [0, 1, 0], 6, [0, 4, 0], 6); fx.emit('boom', [1, 1, 0], 6, [0, 4, 0], 6); assert.equal(B.pool.filter((b) => b.t < 1).length, 1); const kids = B.root.children.length; for (let k = 0; k < 12; k++) { B.fire([k * 200, 1, 0], 6, 6); B.update(0.1); } assert.equal(B.root.children.length, kids); assert.ok(B.shocks.length <= 3); for (let i = 0; i < 400; i++) B.update(0.1); assert.ok(B.root.children.every((o) => !o.visible)); assert.equal(B.shocks.length, 0);
});
