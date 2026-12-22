import test from 'node:test';
import assert from 'node:assert/strict';
import { SeaState, roughFromWaves, travelVector, compass } from '../src/sim/seastate.js';
test('wave height sets roughness, direction sets which way the swell runs', () => {
  assert.equal(roughFromWaves(0), 0); assert.ok(roughFromWaves(2.2) === 1 && roughFromWaves(20) === 3);
  const v = travelVector(270); assert.ok(Math.abs(v.x - 1) < 1e-9 && Math.abs(v.z) < 1e-9, 'waves from the west travel east');
  assert.equal(compass(315), 'NW');
});
test('reads the marine service once, then again after moving or 15 minutes; inland gives nothing', async () => {
  let n = 0; const s = new SeaState(async () => { n++; return { current: { wave_height: 3.1, wave_direction: 300, wave_period: 11 } }; });
  s.update(0.1, 40, -70); await new Promise((r) => setTimeout(r, 0)); assert.equal(n, 1); assert.match(s.words(), /3\.1 m from NW, every 11 s/);
  s.update(10, 40.01, -70.01); assert.equal(n, 1);
  s.update(10, 41, -70); await new Promise((r) => setTimeout(r, 0)); assert.equal(n, 2);
  const land = new SeaState(async () => ({ current: { wave_height: null } })); land.update(1, 39, -105); await new Promise((r) => setTimeout(r, 0)); assert.equal(land.now, null); assert.equal(land.words(), '');
});
