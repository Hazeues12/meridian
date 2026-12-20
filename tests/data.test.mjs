// Real-world assertions on the baked data. Run `npm run bake` first.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readPack } from '../src/data/pack.js';
import { Frame } from '../src/core/geo.js';

const nyc = readPack(fs.readFileSync(new URL('../data/nyc.pack', import.meta.url)));
const world = readPack(fs.readFileSync(new URL('../data/world.pack', import.meta.url)));
const frame = new Frame(nyc.header.origin.lat, nyc.header.origin.lon);
const A = nyc.arrays;

function pip(x, z, v, a, b) { // even-odd point in ring, vertices v[a..b) as x,z pairs
  let inside = false;
  for (let i = a, j = b - 1; i < b; j = i++) {
    const xi = v[2 * i], zi = v[2 * i + 1], xj = v[2 * j], zj = v[2 * j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
function inPolySet(prefix, lat, lon) {
  const p = frame.toLocal(lat, lon);
  const poly = A[prefix + '_poly'], ring = A[prefix + '_ring'], v = A[prefix + '_v'];
  for (let i = 0; i < poly.length - 1; i++) {
    let inside = false;
    for (let r = poly[i]; r < poly[i + 1]; r++) if (pip(p.x, p.z, v, ring[r], ring[r + 1])) inside = !inside;
    if (inside) return true;
  }
  return false;
}
function tallestNear(lat, lon, radius) {
  const p = frame.toLocal(lat, lon);
  let best = 0;
  for (let i = 0; i < A.b_h.length; i++) {
    const dx = A.b_anchor[2 * i] / 10 - p.x, dz = A.b_anchor[2 * i + 1] / 10 - p.z;
    if (dx * dx + dz * dz < radius * radius) best = Math.max(best, A.b_h[i] / 10);
  }
  return best;
}
function nycElev(lat, lon) {
  const e = nyc.header.elev;
  const gx = Math.round((lon - e.lon0) / e.dlon), gy = Math.round((e.lat0 - lat) / e.dlat);
  return A.elev[gy * e.w + gx] * e.step + e.min;
}
function worldGrid(lat, lon) {
  const g = world.header.grid;
  const gx = Math.floor((lon - g.lon0) / g.d), gy = Math.floor((g.lat0 - lat) / g.d);
  return world.arrays.elev[gy * g.w + gx];
}
function maxIn(lat0, lat1, lon0, lon1, fn) {
  let best = -Infinity, worst = Infinity;
  for (let la = lat0; la <= lat1; la += 0.1) for (let lo = lon0; lo <= lon1; lo += 0.1) { const h = fn(la, lo); best = Math.max(best, h); worst = Math.min(worst, h); }
  return { best, worst };
}

test('NYC has a realistic number of real buildings', () => {
  assert.ok(A.b_h.length > 100000, `buildings: ${A.b_h.length}`);
  assert.equal(A.b_n.length, A.b_h.length);
  let sum = 0; for (let i = 0; i < A.b_n.length; i++) sum += A.b_n[i];
  assert.equal(sum, A.b_v.length / 2);
});
test('Empire State Building area has a ≥380 m building', () => assert.ok(tallestNear(40.74844, -73.98566, 60) >= 380));
test('One World Trade area has a ≥400 m building', () => assert.ok(tallestNear(40.71297, -74.01339, 80) >= 400));
test('Hudson River is water', () => assert.ok(inPolySet('w', 40.76, -74.01)));
test('Midtown street block is not water', () => assert.ok(!inPolySet('w', 40.7549, -73.984)));
test('Central Park Great Lawn is a park', () => assert.ok(inPolySet('p', 40.7812, -73.9665)));
test('roads exist with classes and real length', () => {
  assert.ok(A.r_class.length > 3000);
  assert.ok(new Set(A.r_class).size >= 5);
});
test('landmarks include the Empire State Building and districts include Midtown', () => {
  assert.ok(nyc.header.landmarks.some((l) => /Empire State/i.test(l.name)));
  assert.ok(nyc.header.districts.some((d) => /Midtown/i.test(d.name)));
});
test('NYC elevation: Washington Heights is high, Hudson is below sea level', () => {
  assert.ok(nycElev(40.85, -73.9366) > 30, String(nycElev(40.85, -73.9366)));
  assert.ok(nycElev(40.76, -74.01) < 0);
});
test('world land mask and elevation', () => {
  const g = world.header.land;
  const land = (lat, lon) => world.arrays.land[Math.floor((90 - lat) / g.d) * g.w + Math.floor((lon + 180) / g.d)];
  assert.equal(land(0, -30), 0, 'mid-Atlantic is ocean');
  assert.equal(land(48.8, 2.3), 1, 'Paris is land');
  assert.equal(land(-77, 0), 1, 'Antarctica is land');
  const himalaya = maxIn(27, 29, 86, 88, worldGrid);
  assert.ok(himalaya.best > 5500, String(himalaya.best));
  const mariana = maxIn(10.5, 12.5, 141.5, 143.5, worldGrid);
  assert.ok(mariana.worst < -5000, String(mariana.worst));
});
test('world has 150+ cities, real countries and NaN-separated border lines', () => {
  assert.ok(world.header.cities.length >= 150);
  assert.ok(world.header.cities.some((c) => c.name === 'Paris'));
  assert.ok(world.header.countries.length > 150);
  const b = world.arrays.borders;
  assert.ok(b.length > 10000 && b.some((x) => Number.isNaN(x)));
});
