import test from 'node:test';
import assert from 'node:assert/strict';
import { TrafficCounts, hourShare, walkShare } from '../src/data/trafficcounts.js';
import { Frame } from '../src/core/geo.js';

test('hour curves: rush hour busier than 3 a.m., shares sum to one day', () => {
  let s = 0; for (let h = 0; h < 24; h++) s += hourShare(h);
  assert.ok(Math.abs(s - 1) < 1e-6);
  assert.ok(hourShare(17) > hourShare(3) * 8);
  assert.ok(walkShare(12.5) > walkShare(3) * 10);
});

test('counts match the street that runs alongside, not a cross street', async () => {
  const f = new Frame(40.75, -73.98);
  const ll = (x, z) => { const p = f.toLL(x, z); return [p.lon, p.lat]; };
  const fake = async (url) => url.endsWith('?f=json') ? { services: [{ name: 'Hosted/HPMS_FULL_NY_2025' }] } : { features: [
    { attributes: { aadt: 30000, through_lanes: 4, speed_limit: 30, aadt_single_unit: 1500, aadt_combination: 1500 }, geometry: { paths: [[ll(0, 5), ll(400, 5)]] } },
  ] };
  const tc = new TrafficCounts({ fetchJson: fake });
  tc.want(40.75, -73.98, 0.001);
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(tc.stats.segments > 0);
  // two streets: one east-west 5 m from the counted road, one north-south crossing it
  const T = { rv: new Float32Array([0, 0, 100, 0, 200, 0, 50, -100, 50, 100]), vs: [0, 3, 5], segPoly: new Int32Array([0, 0, 0, 1, 1]), cls: [3, 4] };
  const info = tc.apply(T, f);
  assert.equal(T.flow[0], 30000); assert.equal(T.measured[0], 1);
  assert.ok(Math.abs(T.trucks[0] - 0.1) < 1e-6);
  assert.ok(Math.abs(T.speedLimit[0] - 30 * 0.447) < 1e-3);
  assert.equal(T.measured[3], 0, 'cross street must not take the avenue count');
  assert.ok(info.matched >= 2);
});
