import test from 'node:test';
import assert from 'node:assert/strict';
import { Physics } from '../src/sim/physics.js';

const flat = (gy = 0) => ({ groundAt: () => gy, buildings: null, buildingsActive: false });

test('a sphere dropped on flat ground settles and sleeps', () => {
  const p = new Physics(flat());
  const b = p.add({ pos: [0, 30, 0], radius: 1 });
  for (let i = 0; i < 600; i++) p.step(1 / 60);
  assert.ok(b.asleep, 'should be asleep');
  assert.ok(Math.abs(b.y - 1) < 0.06, `rests on the ground, y=${b.y}`);
});
test('an impulse moves a body and wakes it', () => {
  const p = new Physics(flat());
  const b = p.add({ pos: [0, 1, 0], radius: 1, mass: 2 });
  for (let i = 0; i < 200; i++) p.step(1 / 60);
  assert.ok(b.asleep);
  p.impulse(b, [40, 0, 0]);
  assert.ok(!b.asleep && b.vx === 20);
  for (let i = 0; i < 30; i++) p.step(1 / 60);
  assert.ok(b.x > 3);
});
test('the body cap holds at 400', () => {
  const p = new Physics(flat());
  for (let i = 0; i < 700; i++) p.add({ pos: [i, 5, 0], radius: 0.5 });
  assert.equal(p.bodies.length, 400);
});
test('a fast sphere cannot tunnel through a wall', () => {
  // a wall plane at x = 50, 100 m tall, via a fake BuildingIndex
  const buildings = {
    raycast(ax, ay, az, bx, by, bz) { if ((ax - 50) * (bx - 50) <= 0 && ax !== bx) { const t = (50 - ax) / (bx - ax); return { i: 0, t, x: 50, y: ay + (by - ay) * t, z: az + (bz - az) * t, nx: -1, ny: 0, nz: 0 }; } return null; },
    containsAt: () => -1, topAt: () => -Infinity,
  };
  const p = new Physics({ groundAt: () => 0, buildings, buildingsActive: true });
  const b = p.add({ pos: [0, 40, 0], vel: [900, 0, 0], radius: 1 });
  for (let i = 0; i < 20; i++) p.step(1 / 60);
  assert.ok(b.x < 50, `stayed on the near side, x=${b.x}`);
});
test('NaN dt and huge dt are harmless', () => {
  const p = new Physics(flat()); const b = p.add({ pos: [0, 5, 0] });
  p.step(NaN); p.step(99); p.step(-1);
  assert.ok(Number.isFinite(b.x + b.y + b.z));
});
test('impacts report energy and are delivered to the callback', () => {
  const seen = []; const p = new Physics(flat(), (e) => seen.push(e));
  p.add({ pos: [0, 20, 0], mass: 10 });
  // The sphere drops about 19 m at 9.81 m/s² (~1.97 s), then reports normal impact energy.
  for (let i = 0; i < 110; i++) p.step(1 / 60);
  assert.equal(seen.length,0);
  for (let i = 0; i < 20; i++) p.step(1 / 60);
  const hit=seen.find(e=>e.kind==='ground');
  assert.ok(hit&&hit.speed>18&&hit.speed<21&&hit.energy>1600);
});
