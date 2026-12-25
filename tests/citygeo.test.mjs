import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readPack } from '../src/data/pack.js';
import { Frame } from '../src/core/geo.js';
import { HeightField } from '../src/world/heightfield.js';
import { BuildingIndex } from '../src/sim/buildings.js';
import { clipRing, tessellate, buildBuildings, buildRibbons, chainBridges, bridgeProfile, bucketCells, CELL } from '../src/world/citygeo.js';

const world = readPack(fs.readFileSync(new URL('../data/world.pack', import.meta.url)));
const nyc = readPack(fs.readFileSync(new URL('../data/nyc.pack', import.meta.url)));
const hf = new HeightField(world, nyc);
const frame = new Frame(nyc.header.origin.lat, nyc.header.origin.lon);
const ground = (x, z) => { const ll = frame.toLL(x, z); return Math.max(0, hf.heightAt(ll.lat, ll.lon)); };

test('clipRing clips a square to a window and keeps it closed and finite', () => {
  const sq = [-10, -10, 30, -10, 30, 30, -10, 30];
  const c = clipRing(sq, 0, 0, 20, 20);
  assert.ok(c.length >= 8);
  for (let i = 0; i < c.length; i += 2) { assert.ok(c[i] >= 0 && c[i] <= 20 && c[i + 1] >= 0 && c[i + 1] <= 20); }
  assert.deepEqual(clipRing([100, 100, 110, 100, 110, 110], 0, 0, 20, 20), []);
});
test('tessellate splits long triangles and preserves area', () => {
  const tri = new Float32Array([0, 0, 100, 0, 0, 100]);
  const out = tessellate(tri, 30);
  assert.ok(out.length / 6 > 8);
  let area = 0;
  for (let i = 0; i < out.length; i += 6) area += Math.abs((out[i + 2] - out[i]) * (out[i + 5] - out[i + 1]) - (out[i + 4] - out[i]) * (out[i + 3] - out[i + 1])) / 2;
  assert.ok(Math.abs(area - 5000) < 1, String(area));
  for (let i = 0; i < out.length; i += 6) for (const [a, b] of [[0, 2], [2, 4], [4, 0]]) assert.ok(Math.hypot(out[i + a] - out[i + b], out[i + a + 1] - out[i + b + 1]) <= 30.0001);
});
test('rectangle building: four corners a wall and a roof ring, roof faces up, walls face outward, either winding', () => {
  for (const flip of [false, true]) {
    const fake = {
      count: 1, vo: new Uint32Array([0]), vn: new Uint16Array([4]), xz: new Float32Array(flip ? [0, 0, 0, 10, 20, 10, 20, 0] : [0, 0, 20, 0, 20, 10, 0, 10]),
      top: new Float32Array([50]), bot: new Float32Array([0]), base: new Float32Array([0]), col: new Uint32Array([0]), alive: new Uint8Array([1]),
      bb: new Float32Array([0, 0, 20, 10]),
    };
    const g = buildBuildings(fake, [0], { cx: 0, cz: 0 });
    assert.equal(g.pos.length / 3, 4 * 4 + 4); // every wall has its own corners, so windows can be fitted to it
    assert.deepEqual([...g.wl.slice(0, 8)].filter((v, k) => k % 4 === 1), [g.wl[1], g.wl[1]]);
    assert.equal(g.idx.length, 6 * 4 + 3 * 2);
    const P = (k) => [g.pos[3 * k], g.pos[3 * k + 1], g.pos[3 * k + 2]];
    let up = 0, outward = 0;
    for (let t = 0; t < g.idx.length; t += 3) {
      const a = P(g.idx[t]), b = P(g.idx[t + 1]), c = P(g.idx[t + 2]);
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      if (Math.abs(n[0]) + Math.abs(n[2]) < 1e-6 && n[1] > 0) up++;
      else if (Math.abs(n[1]) < 1e-6) { const mx = (a[0] + b[0] + c[0]) / 3 - 10, mz = (a[2] + b[2] + c[2]) / 3 - 5; if (n[0] * mx + n[2] * mz > 0) outward++; }
    }
    assert.equal(up, 2, 'roof triangles must face up');
    assert.equal(outward, 8, 'wall triangles must face outward');
  }
});
test('real Midtown cell: finite geometry, valid indices, ranges cover every building', () => {
  const idx = new BuildingIndex(nyc, ground);
  const c = frame.toLocal(40.754, -73.984);
  const x0 = Math.floor(c.x / CELL) * CELL, z0 = Math.floor(c.z / CELL) * CELL;
  const ids = []; idx.queryRadius(x0 + CELL / 2, z0 + CELL / 2, CELL, (i) => { const b = 4 * i; const cx = (idx.bb[b] + idx.bb[b + 2]) / 2, cz = (idx.bb[b + 1] + idx.bb[b + 3]) / 2; if (cx >= x0 && cx < x0 + CELL && cz >= z0 && cz < z0 + CELL) ids.push(i); });
  assert.ok(ids.length > 500, String(ids.length));
  const g = buildBuildings(idx, ids, { cx: x0 + CELL / 2, cz: z0 + CELL / 2 });
  const nv = g.pos.length / 3;
  for (let i = 0; i < g.pos.length; i++) assert.ok(Number.isFinite(g.pos[i]));
  for (let i = 0; i < g.idx.length; i++) assert.ok(g.idx[i] < nv);
  assert.equal(g.ranges.length, ids.length * 2);
  let tot = 0; for (let k = 0; k < g.ranges.length; k += 2) tot += g.ranges[k + 1];
  assert.ok(tot <= g.idx.length && tot > g.idx.length * 0.95, `${tot} vs ${g.idx.length}`);
  assert.ok(g.col.length === g.pos.length);
});
test('bridges chain into one polyline and the deck rises above the water in the middle', () => {
  const chains = chainBridges(nyc.arrays);
  assert.ok(chains.length > 5, String(chains.length));
  const long = chains.reduce((a, b) => (b.len > a.len ? b : a));
  assert.ok(long.len > 600, String(long.len));
  const prof = bridgeProfile(long, ground);
  let max = -1; for (const y of prof) max = Math.max(max, y);
  assert.ok(max > 15, String(max));
  for (const y of prof) assert.ok(Number.isFinite(y));
});
test('ribbons for a cell are finite and sit on the ground', () => {
  const c = frame.toLocal(40.754, -73.984);
  const x0 = Math.floor(c.x / CELL) * CELL, z0 = Math.floor(c.z / CELL) * CELL;
  const buckets = bucketCells(nyc.arrays);
  const key = `${Math.floor(x0 / CELL)},${Math.floor(z0 / CELL)}`;
  const segs = buckets.roads.get(key);
  assert.ok(segs && segs.length > 100, String(segs && segs.length));
  const g = buildRibbons(nyc.arrays, segs, { cx: x0 + CELL / 2, cz: z0 + CELL / 2, groundAt: ground, roadY: buckets.roadY(ground), detail: 0 });
  assert.ok(g.pos.length > 0);
  for (let i = 0; i < g.pos.length; i++) assert.ok(Number.isFinite(g.pos[i]));
  for (let i = 0; i < g.idx.length; i++) assert.ok(g.idx[i] < g.pos.length / 3);
});

// Facing helper: every triangle of a terrain-draped layer must face up, or it is culled from above (this once hid every road).
function facing(g) {
  let up = 0, down = 0;
  const idx = g.idx || Uint32Array.from({ length: g.pos.length / 3 }, (_, i) => i);
  for (let t = 0; t < idx.length; t += 3) {
    const P = [0, 1, 2].map((k) => idx[t + k] * 3), a = P[0], b = P[1], c = P[2];
    const ux = g.pos[b] - g.pos[a], uz = g.pos[b + 2] - g.pos[a + 2], vx = g.pos[c] - g.pos[a], vz = g.pos[c + 2] - g.pos[a + 2];
    const ny = uz * vx - ux * vz; if (ny > 1e-9) up++; else if (ny < -1e-9) down++;
  }
  return { up, down };
}
test('road ribbons face up (never culled from above)', () => {
  const buckets = bucketCells(nyc.arrays);
  const key = [...buckets.roads.keys()].find((k) => buckets.roads.get(k).length > 300);
  const segs = buckets.roads.get(key);
  const g = buildRibbons(nyc.arrays, segs, { cx: 0, cz: 0, groundAt: () => 0, roadY: new Float32Array(nyc.arrays.r_v.length / 2), detail: 0 });
  const f = facing(g);
  assert.ok(f.up > 100, 'has triangles');
  assert.equal(f.down, 0, `${f.down} road triangles face down`);
});
