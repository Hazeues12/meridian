import test from 'node:test';
import assert from 'node:assert/strict';
import { BuildingIndex } from '../src/sim/buildings.js';
import { makeFlightState, stepFlight } from '../src/hero/flight.js';
import { wallResistance } from '../src/sim/impact.js';
import { footprintArea } from '../src/sim/damage.js';

// one 30 m wide, 60 m tall block centred at (0, -100): the hero starts south of it and flies north (-z)
const box = (x, z, w, h) => ({
  b_anchor: Int32Array.from([Math.round(x * 10), Math.round(z * 10)]), b_v: Int16Array.from([-w * 5, -w * 5, w * 10, 0, 0, w * 10, -w * 10, 0]), b_n: Uint8Array.from([4]),
  b_h: Uint16Array.from([h * 10]), b_minh: Uint16Array.from([0]), b_col: Uint32Array.from([0]),
});
function world() {
  const I = new BuildingIndex(); I.addBlock(box(0, -100, 30, 60));
  return { I, env: { groundAt: () => 0, buildings: I, buildingsActive: true, wallResist: (i) => wallResistance(I.top[i] - I.base[i], footprintArea(I, i)) } };
}
function fly(speed, tier, seconds) {
  const { I, env } = world(), s = makeFlightState(0, 20, 0, 0); s.tier = tier; s.vz = -speed;
  const ev = []; for (let t = 0; t < seconds; t += 1 / 60) ev.push(...stepFlight(s, { aimYaw: 0, aimPitch: 0, throttle: 1 }, 1 / 60, env));
  return { s, ev, I };
}

test('at supersonic speed the hero goes straight through: an entry hole, an exit hole, and out the far side', () => {
  const { s, ev } = fly(400, 2, 1.2);
  const b = ev.filter((e) => e.kind === 'breach');
  assert.equal(b.length, 2, JSON.stringify(ev.map((e) => e.kind)));
  assert.equal(b[0].exit, undefined); assert.equal(b[1].exit, true);
  assert.ok(s.z < -130, `hero at z=${s.z.toFixed(0)}`);
  assert.equal(s.phasing, -1);
});

test('slow flight bounces off the wall instead of passing through', () => {
  const { s, ev } = fly(25, 0, 6);
  assert.equal(ev.filter((e) => e.kind === 'breach').length, 0);
  assert.ok(s.z > -86, `hero stopped at the wall, z=${s.z.toFixed(1)}`);
});

test('breaking through costs speed, and the slowest speed tier cannot break walls at all', () => {
  const { s, ev } = fly(150, 1, 2.5);
  const [inn, out] = ev.filter((e) => e.kind === 'breach');
  assert.ok(inn && out, 'went through');
  assert.ok(out.speed < inn.speed - 10, `in ${inn.speed.toFixed(0)} m/s, inside ${out.speed.toFixed(0)} m/s`);
  assert.ok(s.z < -116);
  assert.equal(fly(70, 0, 2.5).ev.filter((e) => e.kind === 'breach').length, 0, 'Cruise is capped at 45 m/s');
});

test('inside a building the hero is not popped onto the roof', () => {
  const { I, env } = world(), s = makeFlightState(0, 20, -80, 0); s.tier = 1; s.vz = -120;
  let insideOnce = false;
  for (let k = 0; k < 20; k++) { stepFlight(s, { aimYaw: 0, aimPitch: 0, throttle: 1 }, 1 / 60, env); if (I.inside(0, s.x, s.y, s.z)) insideOnce = true; assert.ok(s.y < 40, `y=${s.y}`); }
  assert.ok(insideOnce);
});
