import test from 'node:test';
import assert from 'node:assert/strict';
import { BuildingIndex } from '../src/sim/buildings.js';
import { layoutStorey, collide } from '../src/world/interior.js';

const building = (w, d, h) => {
  const I = new BuildingIndex(), pts = [[0, 0], [w, 0], [w, d], [0, d]], v = []; let px = w / 2, pz = d / 2;
  for (const [x, z] of pts) { const dx = Math.round((x - px) * 10), dz = Math.round((z - pz) * 10); v.push(dx, dz); px += dx / 10; pz += dz / 10; }
  const blk = I.addBlock({ b_anchor: Int32Array.from([w * 5, d * 5]), b_h: Uint16Array.from([h * 10]), b_minh: Uint16Array.from([0]), b_col: Uint32Array.from([0]), b_n: Uint16Array.from([4]), b_v: Int16Array.from(v) });
  return [I, blk.start];
};

test('a narrow house: rooms, a stair, walls inside the footprint', () => {
  const [I, i] = building(16, 8, 7), L = layoutStorey(I, i, 0);
  assert.ok(L.rooms.length >= 2 && L.walls.length >= 2, `${L.rooms.length} rooms, ${L.walls.length} walls`);
  assert.equal(L.storeys, 2);
  for (const [ax, az, bx, bz] of L.walls) for (const [x, z] of [[ax, az], [bx, bz]]) assert.ok(x > -0.6 && x < 16.6 && z > -0.6 && z < 8.6);
});

test('an office tower: a corridor floor with desks and people on every storey', () => {
  const [I, i] = building(40, 20, 60), L = layoutStorey(I, i, 5);
  assert.ok(L.office); assert.ok(Math.abs(L.floorY - 5 * 3.4) < 0.01);
  assert.ok(L.furn.some((f) => f.kind === 'desk'));
});

test('a block-sized floor plate goes open plan around a core', () => {
  const [I, i] = building(120, 90, 80), L = layoutStorey(I, i, 2);
  assert.ok(L.rooms.length > 20 && L.walls.length <= 12, `${L.rooms.length} cells, ${L.walls.length} core walls`);
});

test('you cannot walk through a wall', () => {
  const [x, z] = collide(0.1, 0, [[-5, 0, 5, 0]]); assert.ok(Math.abs(z) >= 0.4, `pushed out to z=${z}`);
  const [x2, z2] = collide(3, 3, [[-5, 0, 5, 0]]); assert.equal(x2, 3); assert.equal(z2, 3); void x;
});
