// The work done to make the game run smoothly must not change what it makes: every shortcut is checked here against the plain way.
import '../src/core/fast-math.js';
import test from 'node:test'; import assert from 'node:assert/strict';
import * as THREE from 'three';
import { pointInRing } from '../src/core/map-rings.js';
import { tessellate, tessellateSteps } from '../src/world/citygeo.js';
import { surfaceTriangles } from '../src/world/surface-mesh.js';
import { nearerGLSL, behind, reversedDepth } from '../src/core/depth.js';
import { makeAirliner } from '../src/world/aviation.js';
import { Rail } from '../src/sim/rail.js';
import { carGeometry, CAR_MODELS } from '../src/world/cars.js';
const area = (l) => { let a = 0; for (const [p, q, r] of l) a += Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) / 2; return a; };
let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);

test('the quick distance is the same distance', () => {
  for (let i = 0; i < 2000; i++) { const a = (rnd() - 0.5) * 1e6, b = (rnd() - 0.5) * 1e6, c = (rnd() - 0.5) * 1e6, r = Math.sqrt(a * a + b * b + c * c); assert.ok(Math.abs(Math.hypot(a, b, c) - r) <= r * 1e-14); assert.ok(Math.abs(Math.hypot(a, b) - Math.sqrt(a * a + b * b)) < 1e-6); }
  assert.equal(Math.hypot(), 0); assert.equal(Math.hypot(-3), 3); assert.equal(Math.hypot(1, 2, 2, 4, 0), 5);
});
test('looking a point up in a country outline by latitude band gives the plain answer', () => {
  const ring = []; for (let i = 0; i < 900; i++) { const a = i / 900 * Math.PI * 2, r = 20 + 6 * Math.sin(a * 17) + 3 * rnd(); ring.push([Math.cos(a) * r, Math.sin(a) * r]); } ring.push([...ring[0]]);
  const plain = (x, y) => { let on = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) on = !on; } return on; };
  let inside = 0; for (let i = 0; i < 6000; i++) { const x = (rnd() - 0.5) * 64, y = (rnd() - 0.5) * 64, w = plain(x, y); inside += w; assert.equal(!!pointInRing(x, y, ring), w, `${x},${y}`); } assert.ok(inside > 500);
});
test('ground pieces cut along the terrain grid cover exactly the same area', () => {
  for (let i = 0; i < 60; i++) { const t = [0, 1, 2].map(() => [rnd() * 90, rnd() * 90]), out = []; surfaceTriangles(t, 25 / 4, (...q) => out.push(q)); assert.ok(Math.abs(area(out) - area([t])) < 0.02 * Math.max(1, area([t]) / 50), 'area'); }
});
test('a lake split in steps is the lake split at once, and it does pause', () => {
  const t = new Float32Array([0, 0, 4000, 0, 0, 4000]), whole = tessellate(t, 40); let n = 0, r; const g = tessellateSteps(t, 40); while (!(r = g.next()).done) n++;
  assert.deepEqual(r.value, whole); assert.ok(n > 2); let a = 0; for (let i = 0; i < whole.length; i += 6) { const q = whole.subarray(i, i + 6); a += Math.abs((q[2] - q[0]) * (q[5] - q[1]) - (q[3] - q[1]) * (q[4] - q[0])) / 2; assert.ok(Math.hypot(q[0] - q[2], q[1] - q[3]) <= 40.01); } assert.ok(Math.abs(a - 8e6) < 2000);
});
test('a jet is a few pieces and still the whole jet', () => {
  const count = (j) => { let n = 0, t = 0; j.root.traverse((o) => { if (o.isMesh) { n++; t += (o.geometry.index?.count ?? o.geometry.attributes.position.count) * (o.isInstancedMesh ? o.count : 1); } }); return [n, t]; };
  const [a, ta] = count(makeAirliner(undefined, { fused: false })), j = makeAirliner(), [b, tb] = count(j); assert.equal(ta, tb); assert.ok(b < a * 0.8, `${b} of ${a}`); assert.equal(j.wheels.length, 6); assert.ok(j.gateDoor.parent && j.fuselage.parent);
});
test('new rails laid in steps are the rails laid at once', () => {
  const tracks = [0, 5].map((z) => ({ code: 1, x: Array.from({ length: 90 }, (_, i) => i * 30), y: Array(90).fill(2), z: Array(90).fill(z) })), st = [{ x: 900, z: 0, name: 'Mill Lane' }];
  const A = new Rail({ rng: () => 0.4 }), B = new Rail({ rng: () => 0.4 }); A.set(tracks, st); let n = 0; for (const _ of B.setSteps(tracks, st)) { n++; assert.equal(B.lines.length, 0); }
  assert.ok(n > 1); assert.equal(A.lines.length, 2); assert.deepEqual(A.lines.map((l) => [l.dir, l.L, l.stops.map((q) => q.s)]), B.lines.map((l) => [l.dir, l.L, l.stops.map((q) => q.s)]));
});
test('car shapes are made once', () => assert.equal(carGeometry(CAR_MODELS[0]), carGeometry(CAR_MODELS[0])));
test('labels know what is behind you with either way of counting depth', () => {
  for (const rev of [false, true]) { const c = new THREE.PerspectiveCamera(70, 1.6, 1, 6e6); c._reversedDepth = rev; c.updateProjectionMatrix(); c.updateMatrixWorld(); for (const d of [5, 900, 40000]) { assert.equal(behind(c, new THREE.Vector3(1, 1, -d).project(c)), false); assert.equal(behind(c, new THREE.Vector3(1, 1, d).project(c)), true); } }
  assert.equal(reversedDepth(), false); assert.match(nearerGLSL('.99'), /vFragDepth \*= \.99[\s\S]*gl_Position\.z \/= \.99/);
});
test('a false needle in the heights goes, real rocks stay', async () => {
  const { pullNeedles } = await import('../src/world/elevation.js'), n = 64, flat = () => Float32Array.from({ length: n * n }, (_, i) => 6 + (i % 5) * 0.3), at = (x, y) => y * n + x;
  const a = flat(); a[at(30, 30)] = 137; a[at(31, 30)] = 90; const q = pullNeedles(a, n); assert.equal(q.found, 1); assert.ok(Math.max(...q.out) < 9);
  const hill = Float32Array.from({ length: n * n }, (_, i) => Math.max(5, 390 - Math.hypot(i % n - 30, Math.floor(i / n) - 30) * 45)); assert.equal(pullNeedles(hill, n).out, hill);
  const stack = new Float32Array(n * n); stack[at(20, 20)] = 60; assert.equal(pullNeedles(stack, n).out, stack); // a rock in the sea
});
test('fire hydrants are the kind the country has', async () => { const { hydrantKind } = await import('../src/world/civic-view.js'); assert.equal(hydrantKind(840), 'pillar'); assert.equal(hydrantKind(276), 'lid'); assert.equal(hydrantKind(392), 'lid'); });
test('a track of an unknown kind is left alone', () => { const R = new Rail({ rng: () => 0.4 }); R.set([{ code: 0, x: [0, 900], y: [0, 0], z: [0, 0] }]); assert.equal(R.lines.length, 0); });
