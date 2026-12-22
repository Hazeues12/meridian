import test from 'node:test';
import assert from 'node:assert/strict';
import { kepler, positions, BODIES, orbitPole } from '../src/space/ephemeris.js';
import { MOON_EL } from '../src/space/moon-elements.js';
// JPL Horizons vectors (km, planet-centred, ICRF) for 2026-12-22 00:00 TDB, a year after the baked epoch.
const FIX = JSON.parse(process.env.MOON_FIX || 'null') || {"io": [-368631.8144859833, -183887.0873708403, -93642.61193589047], "titan": [238836.2522522398, 1192895.259444693, -101158.8739582084], "iapetus": [664012.7791460156, -3413606.346001102, -764703.6442635807], "triton": [291995.0195521803, 201438.3752775469, 3688.309048844809], "titania": [282416.9341347123, -146370.8110116521, 298608.048361544], "phobos": [5424.235583318658, -5271.83757313806, -5512.233518205718]};
const JD = 2461396.5;
const ang = (a, b) => Math.acos(Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / Math.hypot(...a) / Math.hypot(...b))) * 180 / Math.PI;
test('moons are where JPL Horizons says, a year after the epoch', () => {
  for (const [id, v] of Object.entries(FIX)) { const p = kepler(MOON_EL[id], JD), err = ang(p, v); assert.ok(err < 3, `${id} off by ${err.toFixed(2)}°`); assert.ok(Math.abs(Math.hypot(...p) / Math.hypot(...v) - 1) < 0.04, id); }
});
test('Iapetus orbits well out of the ring plane, Triton goes backwards', () => {
  const sat = [Math.cos(83.537 * Math.PI / 180) * Math.cos(40.589 * Math.PI / 180), Math.cos(83.537 * Math.PI / 180) * Math.sin(40.589 * Math.PI / 180), Math.sin(83.537 * Math.PI / 180)];
  assert.ok(ang(orbitPole('iapetus'), sat) > 10 && ang(orbitPole('titan'), sat) < 1.5);
  const nep = [Math.cos(43.46 * Math.PI / 180) * Math.cos(299.36 * Math.PI / 180), Math.cos(43.46 * Math.PI / 180) * Math.sin(299.36 * Math.PI / 180), Math.sin(43.46 * Math.PI / 180)];
  assert.ok(ang(orbitPole('triton'), nep) > 120);
});
test('every body has a position', () => { const P = positions(JD); for (const id of Object.keys(BODIES)) assert.ok(P[id] && P[id].every(Number.isFinite), id); assert.ok(Math.hypot(...P.pluto) > 4e9); });
