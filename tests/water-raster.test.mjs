import test from 'node:test';
import assert from 'node:assert/strict';
import { rasterWater, mapWaterAt } from '../src/world/water-raster.js';

test('map water: an ocean square with an island hole, filled even-odd', () => {
  const v = [0, 0, 100, 0, 100, 100, 0, 100, /* hole */ 40, 40, 60, 40, 60, 60, 40, 60];
  const a = { w_v: Float32Array.from(v), w_ring: Int32Array.from([0, 4, 8]), w_poly: Int32Array.from([0, 2]), w_cls: Uint8Array.from([1]) };
  const b = { x0: -50, z0: -50, x1: 150, z1: 150 };
  const recs = [{ tile: { arrays: a }, b }];
  assert.equal(mapWaterAt(recs, 10, 10), 1, 'sea');
  assert.equal(mapWaterAt(recs, 50, 50), 0, 'the island is land');
  assert.equal(mapWaterAt(recs, 120, 120), 0, 'outside the polygon is land');
  assert.equal(mapWaterAt(recs, 500, 500), null, 'no tile, no opinion');
  const m = rasterWater(a, b, 40); assert.equal(m.cls.filter((c) => c === 1).length, 400 - 16);
});
