import test from 'node:test';
import assert from 'node:assert/strict';
import { FootprintGrid, overtureFootprints } from '../src/data/tiledecode.js';
import { buildBuildings } from '../src/world/citygeo.js';
import { BuildingIndex } from '../src/sim/buildings.js';

test('footprint grid answers "which building is this point in?"', () => {
  const g = new FootprintGrid(), L = [[0, 0], [0.0004, 0], [0.0004, 0.0001], [0.0001, 0.0001], [0.0001, 0.0004], [0, 0.0004]]; // an L
  g.add(L, 'L');
  assert.equal(g.find(0.00005, 0.0003), 'L'); assert.equal(g.find(0.0003, 0.00005), 'L');
  assert.equal(g.find(0.0003, 0.0003), null); // in the notch of the L
  assert.ok(!g.covers(1, 1));
});

test('no Overture tile: an empty, harmless merge', () => {
  for (const b of [null, undefined, new Uint8Array(0)]) { const o = overtureFootprints(b, 0, 0, 14); assert.equal(o.list.length, 0); assert.equal(o.at(0, 0), null); }
});

test('an L-shaped house gets a hipped roof that rises above its walls', () => {
  const I = new BuildingIndex();
  const v = [], pts = [[0, 0], [14, 0], [14, 6], [6, 6], [6, 14], [0, 14]]; let px = 7, pz = 7; for (const [x, z] of pts) { const dx = Math.round((x - px) * 10), dz = Math.round((z - pz) * 10); v.push(dx, dz); px += dx / 10; pz += dz / 10; }
  const blk = I.addBlock({ b_anchor: Int32Array.from([70, 70]), b_h: Uint16Array.from([75]), b_minh: Uint16Array.from([0]), b_col: Uint32Array.from([0]), b_n: Uint16Array.from([6]), b_v: Int16Array.from(v) });
  const geo = buildBuildings(I, [blk.start], { cx: 0, cz: 0, lat: 40 });
  let top = -1, walls = []; for (let k = 1; k < geo.pos.length; k += 3) top = Math.max(top, geo.pos[k]);
  assert.ok(Math.abs(top - 7.5) < 0.01, `roof peak at the building height: ${top}`);
  const ys = new Set(); for (let k = 1; k < geo.pos.length; k += 3) ys.add(+geo.pos[k].toFixed(2));
  assert.ok([...ys].some((y) => y > 0.5 && y < 7), 'walls stop below the peak: a sloped roof, not a flat box');
});
