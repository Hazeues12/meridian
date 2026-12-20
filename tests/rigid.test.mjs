import test from 'node:test';
import assert from 'node:assert/strict';
import { RigidWorld, Box, qrot, qaxis, pointInBox, G } from '../src/sim/rigid.js';

const flat = { groundAt: () => 0 };
const run = (w, s) => { for (let i = 0; i < s * 60; i++) w.step(1 / 60); };
const upOf = (b) => qrot(b.q, [0, 1, 0])[1];

test('free fall follows g = 9.81', () => {
  const w = new RigidWorld({ groundAt: () => -1e6 }), b = w.add({ p: [0, 100, 0], half: [2, 1.7, 2] });
  run(w, 1);
  assert.ok(Math.abs(b.v[1] + G) < 0.15, `v after 1 s ${b.v[1]}`);
  assert.ok(Math.abs(b.p[1] - (100 - G / 2)) < 0.3);
});

test('a dropped storey lands, stops and sleeps flat on the ground', () => {
  const w = new RigidWorld(flat), b = w.add({ p: [0, 20, 0], half: [10, 1.7, 8], q: qaxis([1, 0, 0.3], 0.25) });
  run(w, 8);
  assert.ok(b.asleep, 'comes to rest');
  assert.ok(Math.abs(b.p[1] - 1.7) < 0.15 || Math.abs(b.p[1] - 8) < 0.2 || Math.abs(b.p[1] - 10) < 0.2, `rests on a face, y=${b.p[1].toFixed(2)}`);
  for (const c of b.corners()) assert.ok(c[1] > -0.15, 'nothing sinks into the ground');
});

test('a stack of storeys stands on its own (no jitter explosion)', () => {
  const w = new RigidWorld(flat), boxes = [];
  for (let k = 0; k < 6; k++) boxes.push(w.add({ p: [0, 1.7 + k * 3.4, 0], half: [9, 1.7, 7] }));
  run(w, 4);
  for (const [k, b] of boxes.entries()) { assert.ok(Math.abs(b.p[0]) < 0.3 && Math.abs(b.p[2]) < 0.3, `storey ${k} stays put`); assert.ok(upOf(b) > 0.99); }
  assert.ok(Math.abs(boxes[5].p[1] - (1.7 + 5 * 3.4)) < 0.3);
});

test('a tall slab pushed at the top topples over', () => {
  const w = new RigidWorld(flat), b = w.add({ p: [0, 30, 0], half: [5, 30, 5], w: [0, 0, -0.35] });
  run(w, 10);
  assert.ok(upOf(b) < 0.3, `ended on its side (up=${upOf(b).toFixed(2)})`);
  assert.ok(b.p[0] > 10, 'fell in the push direction');
});

test('a falling block hitting a standing building reports the blow with its energy', () => {
  const hits = [];
  const bs = { containsAt: (x, y, z) => (x > 20 && x < 40 && z > -10 && z < 10 && y < 50 ? 7 : -1), top: { 7: 50 }, bb: { 28: 20, 29: -10, 30: 40, 31: 10 }, raycast: (ax, ay, az, bx) => (bx > 20 ? { i: 7, x: 20, y: ay, z: az, nx: -1, ny: 0, nz: 0 } : null) };
  bs.bb = [];  bs.bb[28] = 20; bs.bb[29] = -10; bs.bb[30] = 40; bs.bb[31] = 10;
  const w = new RigidWorld({ groundAt: () => 0, buildings: bs, onBuilding: (i, E) => hits.push({ i, E }) });
  w.add({ p: [10, 30, 0], half: [5, 3, 5], v: [25, 0, 0] });
  run(w, 2);
  assert.ok(hits.length > 0 && hits[0].i === 7);
  assert.ok(hits.reduce((s, h) => s + h.E, 0) > 1e6, 'a 150-tonne block at 25 m/s carries tens of megajoules');
});

test('pointInBox gives the face to push out of', () => {
  const b = new Box({ p: [0, 0, 0], half: [2, 1, 2] });
  assert.equal(pointInBox(b, [3, 0, 0]), null);
  const h = pointInBox(b, [1.9, 0, 0]); assert.ok(h.n[0] > 0.99 && h.depth < 0.11);
});
