import test from 'node:test';
import assert from 'node:assert/strict';
import { sculpt, torso, arm, leg } from '../src/hero/body-shape.js';
for (const name of ['torso', 'arm', 'leg', 'face', 'hair', 'torsoB', 'faceB', 'crop', 'long', 'spiky']) test(`${name} is one closed surface facing outward`, () => {
  const t0 = performance.now(), { pos, nor, idx } = sculpt(name), ms = performance.now() - t0; console.log(name, pos.length / 3, 'verts', idx.length / 3, 'tris', ms.toFixed(0) + ' ms');
  assert.ok(pos.length / 3 < 60000 && idx.length > 3000);
  const edges = new Map(); let vol = 0, agree = 0;
  for (let i = 0; i < idx.length; i += 3) { const t = [idx[i], idx[i + 1], idx[i + 2]], [a, b, c] = t.map((k) => [pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]]);
    const n = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
    vol += (a[0] * n[0] + a[1] * n[1] + a[2] * n[2]) / 6; if (n[0] * nor[t[0] * 3] + n[1] * nor[t[0] * 3 + 1] + n[2] * nor[t[0] * 3 + 2] > 0) agree++;
    for (let k = 0; k < 3; k++) { const e = t[k] + '_' + t[(k + 1) % 3]; edges.set(e, (edges.get(e) || 0) + 1); } }
  let open = 0; for (const e of edges.keys()) { const [a, b] = e.split('_'); if (!edges.has(b + '_' + a)) open++; }
  assert.equal(open, 0, 'open edges'); assert.ok(vol > 0, 'inside out'); assert.ok(agree / (idx.length / 3) > 0.97, 'normals ' + agree / (idx.length / 3));
});
test('the body keeps the old joints and room for the cape', () => {
  assert.ok(torso(0.2, 0.42, 0.19) > 0 && torso(0, 0.42, 0.175) > -0.02, 'back'); assert.ok(arm(0, -0.32, 0) < 0 && leg(0, -0.42, 0) < 0); assert.ok(leg(0, -0.93, -0.05) > 0, 'sole at -1.0 m');
});
