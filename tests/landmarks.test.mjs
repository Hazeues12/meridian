import test from 'node:test';
import assert from 'node:assert/strict';
import { LANDMARKS, footprint, landmarkArrays } from '../src/world/landmarks.js';
import { BuildingIndex } from '../src/sim/buildings.js';

test('every landmark is real, placed and buildable', () => {
  const ids = new Set();
  for (const L of LANDMARKS) {
    assert.ok(!ids.has(L.id)); ids.add(L.id); assert.ok(Math.abs(L.lat) <= 90 && Math.abs(L.lon) <= 180 && L.country && L.parts.length, L.id);
    for (const p of L.parts) { assert.ok(p.y1 > p.y0, L.id); assert.ok(footprint(p).length >= 4); }
  }
  assert.ok(LANDMARKS.length >= 30);
});
test('landmarks go into the building index with their heights and stacking', () => {
  const L = LANDMARKS.find((l) => l.id === 'big-ben'), I = new BuildingIndex(), { arrays, map } = landmarkArrays(L, 100, 200);
  const blk = I.addBlock(arrays, () => 0);
  assert.equal(blk.n, 4); assert.deepEqual(map, [0, 1, 2, 3]);
  assert.ok(Math.abs(I.top[blk.start + 3] - 96) < 0.2 && Math.abs(I.bot[blk.start + 1] - 55) < 0.2);
  assert.ok(I.containsAt(100, 30, 200) >= 0 && I.containsAt(100, 100, 200) < 0, 'solid inside the tower, empty above the spire');
  const skip = landmarkArrays(L, 0, 0, new Set([3])); assert.equal(skip.map.length, 3, 'destroyed parts are left out');
});
