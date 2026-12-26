import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readPack } from '../src/data/pack.js';
import { Frame } from '../src/core/geo.js';
import { HeightField } from '../src/world/heightfield.js';
import { BuildingIndex } from '../src/sim/buildings.js';

const world = readPack(fs.readFileSync(new URL('../data/world.pack', import.meta.url)));
const nyc = readPack(fs.readFileSync(new URL('../data/nyc.pack', import.meta.url)));
const hf = new HeightField(world, nyc);
const frame = new Frame(nyc.header.origin.lat, nyc.header.origin.lon);
const ground = (x, z) => { const ll = frame.toLL(x, z); return Math.max(0, hf.heightAt(ll.lat, ll.lon)); };
const idx = new BuildingIndex(nyc, ground);
const at = (lat, lon) => frame.toLocal(lat, lon);

test('index loads every baked building with finite footprints', () => {
  assert.equal(idx.count, nyc.arrays.b_n.length);
  assert.ok(idx.count > 150000);
  for (let i = 0; i < idx.count; i += 997) { assert.ok(Number.isFinite(idx.top[i]) && idx.top[i] > idx.bot[i]); }
});
test('real landmarks are tall where they should be', () => {
  const esb = at(40.74844, -73.98566), wtc = at(40.71297, -74.01339);
  assert.ok(idx.topAt(esb.x, esb.z) >= 380, String(idx.topAt(esb.x, esb.z)));
  assert.ok(idx.topAt(wtc.x, wtc.z) >= 400, String(idx.topAt(wtc.x, wtc.z)));
});
test('the Hudson has no buildings', () => {
  const p = at(40.76, -74.01);
  assert.equal(idx.topAt(p.x, p.z), -Infinity);
});
test('a ray straight down onto the Empire State hits the roof facing up', () => {
  const p = at(40.74844, -73.98566);
  const top = idx.topAt(p.x, p.z);
  const h = idx.raycast(p.x, top + 100, p.z, p.x, 0, p.z);
  assert.ok(h);
  assert.ok(Math.abs(h.y - top) < 0.01 && h.ny === 1, JSON.stringify(h));
});
test('a horizontal ray into a tower hits a wall with a horizontal normal that faces the ray', () => {
  const p = at(40.74844, -73.98566);
  const h = idx.raycast(p.x - 400, 150, p.z, p.x + 400, 150, p.z);
  assert.ok(h);
  assert.ok(Math.abs(h.ny) < 1e-9 && h.nx * 1 <= 0.0001 + 0, JSON.stringify(h)); // faces back toward the west-side origin (or a street-facing wall)
  assert.ok(h.t > 0 && h.t < 1);
});
test('a ray over open water never hits', () => {
  const a = at(40.76, -74.0125), b = at(40.76, -74.0075);
  assert.equal(idx.raycast(a.x, 30, a.z, b.x, 30, b.z), null);
});
test('raycast agrees with brute-force marching on random Midtown segments', () => {
  let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const c = at(40.754, -73.984);
  let compared = 0;
  for (let k = 0; k < 60; k++) {
    const ax = c.x + (rnd() - 0.5) * 1500, az = c.z + (rnd() - 0.5) * 1500, ay = 20 + rnd() * 250;
    const ang = rnd() * Math.PI * 2, len = 100 + rnd() * 1200, by = 5 + rnd() * 250;
    const bx = ax + Math.cos(ang) * len, bz = az + Math.sin(ang) * len;
    const hit = idx.raycast(ax, ay, az, bx, by, bz);
    // brute force at 0.5 m
    const steps = Math.ceil(Math.hypot(bx - ax, bz - az, by - ay) / 0.5);
    let bt = null;
    if (idx.containsAt(ax, ay, az) < 0) { // skip starts inside a building
      for (let s = 1; s <= steps; s++) {
        const t = s / steps, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = ay + (by - ay) * t;
        if (idx.containsAt(x, y, z) >= 0) { bt = t; break; }
      }
      compared++;
      if (bt === null) { // a sub-half-meter corner graze can slip between 0.5 m samples: confirm with a fine march
        if (hit) {
          let inside = false;
          for (let u = -1; u <= 1 && !inside; u += 0.0005) { const t = hit.t + u / len; if (t >= 0 && t <= 1 && idx.containsAt(ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t) === hit.i) inside = true; }
          assert.ok(inside, 'ray reported a hit that a fine march cannot confirm');
        }
      }
      else { assert.ok(hit, 'brute force found a hit the ray missed'); assert.ok(Math.abs(hit.t - bt) * len < 3, `t ${hit.t} vs ${bt}`); }
    }
  }
  assert.ok(compared > 30);
});
test('a destroyed building stops blocking and can be revived', () => {
  const p = at(40.74844, -73.98566);
  const top = idx.topAt(p.x, p.z);
  const killed = [];
  for (let guard = 0; guard < 20; guard++) { const i = idx.containsAt(p.x, top - 1, p.z); if (i < 0) break; idx.kill(i); killed.push(i); }
  assert.ok(killed.length >= 1);
  assert.ok(idx.topAt(p.x, p.z) < top);
  assert.equal(idx.raycast(p.x, top + 50, p.z, p.x, top - 5, p.z), null);
  for (const i of killed) idx.revive(i);
  assert.equal(idx.topAt(p.x, p.z), top);
});
test('queryRadius finds many buildings in Midtown and none in the river', () => {
  const c = at(40.754, -73.984), r = at(40.76, -74.01);
  let n = 0; idx.queryRadius(c.x, c.z, 300, () => { n++; });
  assert.ok(n > 100, String(n));
  let m = 0; idx.queryRadius(r.x, r.z, 100, () => { m++; });
  assert.equal(m, 0);
});

// ---- streaming: blocks come and go ----
const box = (x, z, w, h) => ({ // one rectangular building as a tile-style block
  b_anchor: Int32Array.from([Math.round((x + w / 2) * 10), Math.round((z + w / 2) * 10)]),
  b_v: Int16Array.from([-w * 5, -w * 5, w * 10, 0, 0, w * 10, -w * 10, 0]), b_n: Uint8Array.from([4]),
  b_h: Uint16Array.from([h * 10]), b_minh: Uint16Array.from([0]), b_col: Uint32Array.from([0]),
});
test('blocks can be added far from the origin and found by every query', () => {
  const ix = new BuildingIndex();
  const blk = ix.addBlock(box(-90000, 55000, 20, 50));
  assert.equal(ix.topAt(-89990, 55010), 50);
  assert.equal(ix.containsAt(-89990, 10, 55010), blk.start);
  let found = []; ix.queryRadius(-89990, 55010, 30, (i) => found.push(i)); assert.deepEqual(found, [blk.start]);
  const hit = ix.raycast(-90100, 20, 55010, -89900, 20, 55010); assert.ok(hit && hit.i === blk.start && Math.abs(hit.x + 90000) < 0.01);
});
test('a removed block disappears from every query and its slots are reused', () => {
  const ix = new BuildingIndex();
  const a = ix.addBlock(box(0, 0, 10, 30)), b = ix.addBlock(box(500, 0, 10, 30));
  ix.removeBlock(a);
  assert.equal(ix.topAt(5, 5), -Infinity);
  assert.equal(ix.raycast(-50, 10, 5, 50, 10, 5), null);
  assert.equal(ix.topAt(505, 5), 30);
  const c = ix.addBlock(box(1000, 0, 10, 40));
  assert.equal(c.start, a.start); // freed slot reused
  assert.equal(ix.topAt(1005, 5), 40);
  assert.equal(ix.valid[c.start], 1);
  ix.removeBlock(b); ix.removeBlock(b); // removing twice is harmless
  assert.equal(ix.topAt(505, 5), -Infinity);
});
test('the index grows past its first capacity without losing earlier buildings', () => {
  const ix = new BuildingIndex();
  const blks = []; for (let k = 0; k < 3000; k++) blks.push(ix.addBlock(box(k * 30, 0, 10, 10 + (k % 7))));
  for (const k of [0, 1500, 2999]) assert.equal(ix.topAt(k * 30 + 5, 5), 10 + (k % 7));
  ix.clear(); assert.equal(ix.topAt(5, 5), -Infinity);
});

test('on a slope, walls reach down to the lowest ground under the building (no floating downhill side)', () => {
  const slope = (x) => 100 + x * 0.2; // 20 % grade
  const ix = new BuildingIndex(); const blk = ix.addBlock(box(0, 0, 60, 20), (x) => slope(x));
  const i = blk.start;
  assert.ok(ix.base[i] >= slope(0) - 0.01 && ix.base[i] < slope(30), 'the ground floor opens near the downhill street');
  assert.ok(ix.bot[i] <= slope(0) - 1.9, `bottom ${ix.bot[i].toFixed(1)} reaches below the low corner ${slope(0)}`);
  ix.reseatBlock(blk, () => 50); assert.ok(Math.abs(ix.base[i] - 50) < 0.01 && Math.abs(ix.top[i] - 70) < 0.01, 're-seated on new ground');
});
