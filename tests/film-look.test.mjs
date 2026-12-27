import test from 'node:test'; import assert from 'node:assert/strict'; import * as THREE from 'three';
import { gradeFor, LOOKS } from '../src/world/film.js'; import { mirrorView } from '../src/world/planar.js'; import { Cloth, FLAGS, NX, NY, paintFlag } from '../src/world/cloth.js';
import { frameShot } from '../src/hero/cine.js'; import { Headroom } from '../src/ui/detail-offer.js'; import { sandRings, SandMap, SAND_BOX } from '../src/world/sand.js';

test('the grade follows the hour and the weather, and every look is usable', () => {
  const noon = gradeFor({ elev: 0.9 }), dusk = gradeFor({ elev: 0.09 }), rain = gradeFor({ elev: 0.9, wet: 1, grey: 1 });
  assert.ok(dusk.gain[0] > noon.gain[0] && dusk.gain[2] < noon.gain[2], 'low sun is warmer'); assert.ok(rain.sat < noon.sat - 0.1, 'rain is greyer');
  for (const look of Object.keys(LOOKS)) for (const elev of [-0.5, 0, 0.1, 1]) { const g = gradeFor({ elev, look }); for (const v of [...g.gain, ...g.lift, g.sat, g.con, g.edge]) assert.ok(Number.isFinite(v) && v >= 0 && v < 1.6, `${look} ${elev} ${v}`); }
  assert.equal(gradeFor({ look: 'noir' }).sat, 0);
});
test('the mirror camera sits as far under the water as the eye is above it, looking up as steeply as the eye looks down', () => {
  const c = new THREE.PerspectiveCamera(60, 1.6, 0.1, 100); c.position.set(3, 12, -4); c.lookAt(20, 2, 9); c.updateMatrixWorld(); const m = mirrorView(c, 5, new THREE.PerspectiveCamera());
  assert.ok(Math.abs(m.position.y + 2) < 1e-9); const a = c.getWorldDirection(new THREE.Vector3()), b = m.getWorldDirection(new THREE.Vector3()); assert.ok(Math.abs(a.x - b.x) + Math.abs(a.y + b.y) + Math.abs(a.z - b.z) < 1e-6);
});
test('cloth hangs in still air, streams in wind, keeps its size and never blows up', () => {
  const run = (w) => { const c = new Cloth(); c.rest(1, 0); for (let i = 0; i < 600; i++) c.step(1 / 60, w, 0); return c; }, tip = (c) => c.p[(NX - 1) * 3], still = run(0), gale = run(28);
  assert.ok(tip(gale) > 1.7, `gale ${tip(gale)}`); assert.ok(tip(still) < tip(gale) - 0.4, `still ${tip(still)}`);
  for (const c of [still, gale]) for (const [a, b, r] of c.L) { assert.ok(Number.isFinite(c.p[a * 3])); assert.ok(c._len(a, b) < r * 1.35, `${c._len(a, b)} of ${r}`); }
  assert.equal(still.p.length, NX * NY * 3);
});
test('every flag in the table can be painted', () => { const ctx = new Proxy({}, { get: (t, k) => t[k] ?? (() => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) }); for (const q of Object.values(FLAGS)) paintFlag(ctx, q, 256, 160); assert.ok(Object.keys(FLAGS).length > 35); });
test('each film shot keeps a sane lens and distance', () => {
  const h = { x: 10, y: 50, z: -4, vx: 40, vy: 3, vz: 0, yaw: 1, scale: 1 };
  for (const kind of ['orbit', 'push', 'crane', 'track', 'wide', 'flyby']) for (const k of [0, 0.5, 1]) { const [x, y, z, fov] = frameShot({ kind, a: 0.4, turn: 0.6, side: 1, px: 60, py: 55, pz: 20 }, h, k), d = Math.hypot(x - h.x, y - h.y, z - h.z); assert.ok(fov >= 7 && fov <= 62 && d > 2 && d < 110, `${kind} ${k} ${fov} ${d}`); }
});
test('beaches come from the map: only sand polygons, only the ones in reach', () => {
  const sq = (x, z, s) => [x, z, x + s, z, x + s, z + s, x, z + s], a = { p_poly: [0, 1, 3, 4], p_ring: [0, 4, 8, 12, 16], p_v: Float32Array.from([...sq(0, 0, 50), ...sq(10, 10, 80), ...sq(20, 20, 10), ...sq(5000, 0, 50)]), p_cls: [1, 3, 3] };
  const r = sandRings(a, -100, -100, 200, 200); assert.equal(r.length, 1); assert.equal(r[0].length, 2, 'the hole stays a hole'); assert.deepEqual(sandRings(undefined, 0, 0, 1, 1), []);
  const m = new SandMap(); m.update(1, 0, 0, () => []); assert.equal(SAND_BOX.value.z, 0);
});
test('full detail is offered once, only after a steady quick minute', () => {
  const run = (f, n) => { const h = new Headroom(); let k = 0; for (let i = 0; i < n; i++) if (h.frame(f(i), true)) k++; return k; };
  assert.equal(run(() => 16.7, 3000), 0); assert.equal(run(() => 16.7, 9000), 1); assert.equal(run(() => 28, 9000), 0); assert.equal(run((i) => (i % 8 ? 16.7 : 40), 20000), 0); assert.equal(run((i) => (i % 200 ? 16.7 : 60), 9000), 1);
});
