import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { shoreDistance } from '../src/world/surf.js';
import { oldQuarter } from '../src/data/walls.js';
test('distance to the waterline is signed, in metres, and measured to the water’s edge itself', () => {
  const N = 21, wet = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) wet[j * N + i] = i - 9.5; // the coast runs down the middle of a cell
  const d = shoreDistance(wet, N, 2); assert.ok(Math.abs(d[10 * N + 12] - 5) < 1e-3); assert.ok(Math.abs(d[10 * N + 5] + 9) < 1e-3); assert.ok(shoreDistance(new Float32Array(N * N).fill(1), N, 2).every((v) => v === 64), 'open sea has no shore');
});
test('old quarters are where they are and nowhere else', () => {
  assert.equal(oldQuarter(35.0037, 135.7751), 1); assert.equal(oldQuarter(37.5826, 126.985), 2); assert.equal(oldQuarter(39.94, 116.40), 3); assert.equal(oldQuarter(35.66, 139.70), 0); assert.equal(oldQuarter(40.75, -73.98), 0);
});
test('building walls and background-thread copies agree on every field the wall builder reads', () => {
  const used = new Set([...fs.readFileSync('src/world/citygeo.js', 'utf8').matchAll(/\bindex\.([a-zA-Z]+)/g)].map((m) => m[1])), copy = fs.readFileSync('src/world/city-mesh-client.js', 'utf8'); for (const k of used) assert.ok(copy.includes(k + ':') || copy.includes(k), k);
});
