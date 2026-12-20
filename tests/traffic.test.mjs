import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readPack } from '../src/data/pack.js';
import { Traffic } from '../src/sim/traffic.js';
import { mulberry32 } from '../src/core/rng.js';

const nyc = readPack(fs.readFileSync(new URL('../data/nyc.pack', import.meta.url)));
const A = nyc.arrays;

// Brute-force nearest distance to any drivable segment (the sim's grid keys segments by midpoint, so long bridges would fool a grid lookup).
function distToRoads(t, x, z) {
  let best = Infinity; const rv = A.r_v, vs = A.r_vstart, cls = A.r_class;
  for (let p = 0; p < cls.length; p++) {
    if (cls[p] < 1 || cls[p] > 5) continue;
    for (let v = vs[p]; v + 1 < vs[p + 1]; v++) {
      const ax = rv[2 * v], az = rv[2 * v + 1], bx = rv[2 * v + 2], bz = rv[2 * v + 3];
      if (x < Math.min(ax, bx) - 30 || x > Math.max(ax, bx) + 30 || z < Math.min(az, bz) - 30 || z > Math.max(az, bz) + 30) continue;
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-9, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      best = Math.min(best, Math.hypot(x - (ax + dx * u), z - (az + dz * u)));
    }
  }
  return best;
}

const hero = { x: 0, y: 0, z: 0 };
test('agents spawn near the hero, stay bounded, and stay on the street grid', () => {
  const t = new Traffic(A, { rng: mulberry32(7), maxCars: 120, maxPeds: 150 });
  for (let i = 0; i < 400; i++) t.update(1 / 30, hero);
  assert.ok(t.cars.length > 40 && t.cars.length <= 120, `cars=${t.cars.length}`);
  assert.ok(t.peds.length > 40 && t.peds.length <= 150, `peds=${t.peds.length}`);
  let worst = 0;
  for (const a of [...t.cars, ...t.peds]) { assert.ok(Number.isFinite(a.x + a.y + a.z)); worst = Math.max(worst, distToRoads(t, a.x, a.z)); }
  assert.ok(worst <= 14, `agents drift off the street grid by ${worst.toFixed(1)} m (lane + sidewalk offsets allowed)`); // pedestrians walk on sidewalks beside the centreline
  for (const a of t.cars) assert.ok(distToRoads(t, a.x, a.z) <= 3.2, 'cars stay within a lane of the centreline');
});
test('cars actually drive and cover ground without teleporting', () => {
  const t = new Traffic(A, { rng: mulberry32(3), maxCars: 60, maxPeds: 0 });
  for (let i = 0; i < 120; i++) t.update(1 / 30, hero);
  const before = new Map(t.cars.map((a) => [a.id, [a.x, a.z]]));
  let moved = 0, jumped = 0;
  for (let i = 0; i < 30; i++) {
    t.update(1 / 30, hero);
    for (const a of t.cars) { const p = before.get(a.id); if (!p) continue; const d = Math.hypot(a.x - p[0], a.z - p[1]); before.set(a.id, [a.x, a.z]); moved += d; if (d > 3) jumped++; }
  }
  assert.ok(moved > 100, `moved ${moved}`);
  assert.ok(jumped <= 2, `${jumped} large jumps`); // a junction hop may offset by one lane width
});
test('panic makes nearby pedestrians run and stops nearby cars', () => {
  const t = new Traffic(A, { rng: mulberry32(11), maxCars: 80, maxPeds: 80 });
  for (let i = 0; i < 300; i++) t.update(1 / 30, hero);
  const p = t.peds[0], c = t.cars.find((a) => !a.dead);
  const pos = [p.x + 6, 0, p.z];
  const before = p.base;
  t.panic(pos, 40);
  for (let i = 0; i < 20; i++) t.update(1 / 30, hero);
  assert.ok(p.speed > before * 1.8, `ped speed ${p.speed} vs walking ${before}`);
  t.panic([c.x, 0, c.z], 30);
  for (let i = 0; i < 40; i++) t.update(1 / 30, hero);
  assert.ok(c.speed < 1.5, `car speed ${c.speed}`);
});
test('agents far from the hero are despawned when the hero moves away', () => {
  const t = new Traffic(A, { rng: mulberry32(5), maxCars: 80, maxPeds: 80 });
  for (let i = 0; i < 200; i++) t.update(1 / 30, hero);
  const first = new Set(t.cars.map((a) => a.id));
  const far = { x: 5000, y: 0, z: 5000 };
  for (let i = 0; i < 60; i++) t.update(1 / 30, far);
  assert.ok(t.cars.every((a) => !first.has(a.id)), 'old cars are gone');
});
test('NaN and huge dt never poison positions', () => {
  const t = new Traffic(A, { rng: mulberry32(1), maxCars: 30, maxPeds: 30 });
  t.update(NaN, hero); t.update(50, hero); for (let i = 0; i < 50; i++) t.update(1 / 30, hero);
  for (const a of [...t.cars, ...t.peds]) assert.ok(Number.isFinite(a.x + a.z));
});
