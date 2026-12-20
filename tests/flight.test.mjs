import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readPack } from '../src/data/pack.js';
import { Frame } from '../src/core/geo.js';
import { HeightField } from '../src/world/heightfield.js';
import { BuildingIndex } from '../src/sim/buildings.js';
import { TIERS, makeFlightState, stepFlight, forwardOf } from '../src/hero/flight.js';

const world = readPack(fs.readFileSync(new URL('../data/world.pack', import.meta.url)));
const nyc = readPack(fs.readFileSync(new URL('../data/nyc.pack', import.meta.url)));
const hf = new HeightField(world, nyc);
const frame = new Frame(nyc.header.origin.lat, nyc.header.origin.lon);
const ground = (x, z) => { const ll = frame.toLL(x, z); return Math.max(0, hf.heightAt(ll.lat, ll.lon)); };
const buildings = new BuildingIndex(nyc, ground);
const env = { groundAt: ground, buildings, buildingsActive: true };
const flat = { groundAt: () => 0, buildings: null, buildingsActive: false };
const fwd = { aimYaw: 0, aimPitch: 0, throttle: 1, strafe: 0, lift: 0, brake: false, run: false, jump: false };
const idle = { ...fwd, throttle: 0 };

test('forwardOf: yaw 0 faces north (-z), yaw 90deg faces east (+x), pitch up raises y', () => {
  const n = forwardOf(0, 0), e = forwardOf(Math.PI / 2, 0), u = forwardOf(0, Math.PI / 4);
  assert.ok(n[2] < -0.99 && Math.abs(n[0]) < 1e-9);
  assert.ok(e[0] > 0.99 && Math.abs(e[2]) < 1e-9);
  assert.ok(u[1] > 0.7);
});
test('speed never exceeds the tier cap and ramps up smoothly', () => {
  for (let tier = 0; tier < TIERS.length; tier++) {
    const s = makeFlightState(0, 5000, 0); s.tier = tier;
    let prev = 0;
    for (let i = 0; i < 600; i++) { stepFlight(s, fwd, 1 / 60, flat); assert.ok(s.speed <= TIERS[tier].cap * 1.021, `${tier}: ${s.speed}`); assert.ok(s.speed >= prev - 1e-6); prev = s.speed; }
    assert.ok(s.speed > TIERS[tier].cap * 0.9, `tier ${tier} reached ${s.speed}`);
  }
});
test('hover: releasing the throttle brings the hero to rest', () => {
  const s = makeFlightState(0, 3000, 0); s.tier = 2;
  for (let i = 0; i < 200; i++) stepFlight(s, fwd, 1 / 60, flat);
  for (let i = 0; i < 600; i++) stepFlight(s, idle, 1 / 60, flat);
  assert.ok(s.speed < 0.5, String(s.speed));
});
test('NaN and huge dt are survivable: bad input and a 5 s hitch leave a finite state', () => {
  const s = makeFlightState(0, 500, 0);
  stepFlight(s, { ...fwd, aimYaw: NaN, throttle: Infinity }, 5, flat);
  for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'yaw', 'pitch', 'speed']) assert.ok(Number.isFinite(s[k]), k);
});
test('Mach-4 into the Empire State at dt=0.1 stops at the wall instead of tunnelling through', () => {
  const p = frame.toLocal(40.74844, -73.98566);
  const s = makeFlightState(p.x - 500, 200, p.z, Math.PI / 2); s.tier = 3;
  let hit = null;
  for (let i = 0; i < 40 && !hit; i++) {
    const ev = stepFlight(s, { ...fwd, aimYaw: Math.PI / 2 }, 0.1, env);
    hit = ev.find((e) => e.kind === 'building') || null;
    assert.equal(buildings.containsAt(s.x, s.y, s.z), -1, `inside a building at step ${i}`);
  }
  assert.ok(hit, 'expected an impact');
  assert.ok(hit.speed > 100, String(hit.speed));
  assert.ok(Math.abs(hit.normal[1]) < 0.5);
});
test('diving into the ground clamps above it, reports the impact speed, never NaN', () => {
  const s = makeFlightState(0, 800, 0); s.tier = 3;
  let hit = null;
  for (let i = 0; i < 120 && !hit; i++) { const ev = stepFlight(s, { ...fwd, aimPitch: -Math.PI / 2 }, 1 / 30, flat); hit = ev.find((e) => e.kind === 'ground') || null; }
  assert.ok(hit && hit.speed > 300, JSON.stringify(hit));
  assert.ok(s.y >= 0);
  assert.ok(Number.isFinite(s.y));
});
test('warp tier crosses 150+ km in 20 s over open ocean and stays finite', () => {
  const s = makeFlightState(0, 20000, 0, Math.PI / 2); s.tier = 4;
  for (let i = 0; i < 600; i++) stepFlight(s, { ...fwd, aimYaw: Math.PI / 2 }, 1 / 30, flat);
  assert.ok(s.x > 1.5e5, String(s.x));
  assert.ok(Number.isFinite(s.x));
});
test('ground mode: gravity lands you, walking is slower than flying, jumping leaves the ground', () => {
  const s = makeFlightState(0, 30, 0); s.mode = 'ground';
  for (let i = 0; i < 240; i++) stepFlight(s, idle, 1 / 60, flat);
  assert.ok(s.grounded && Math.abs(s.y - 1.0) < 0.2, `y ${s.y}`);
  for (let i = 0; i < 120; i++) stepFlight(s, fwd, 1 / 60, flat);
  assert.ok(s.speed > 4 && s.speed < 14, String(s.speed));
  stepFlight(s, { ...idle, jump: true }, 1 / 60, flat);
  assert.ok(!s.grounded && s.vy > 5);
});
test('ground mode cannot walk through a wall', () => {
  const p = frame.toLocal(40.74844, -73.98566);
  let rx = p.x - 300; while (buildings.containsAt(rx, 20, p.z) >= 0) rx -= 5; // start the ray in the open, not inside a building
  const first = buildings.raycast(rx, 20, p.z, p.x, 20, p.z); // first wall met walking east toward the Empire State
  assert.ok(first);
  const s = makeFlightState(first.x - 14, 0, first.z, Math.PI / 2); s.mode = 'ground';
  for (let i = 0; i < 60; i++) stepFlight(s, idle, 1 / 60, env); // settle on the street
  assert.equal(buildings.containsAt(s.x, s.y, s.z), -1, 'spawned inside a building');
  assert.ok(s.y < 40, `hero should be at street level, y=${s.y}`);
  const x0 = s.x;
  for (let i = 0; i < 600; i++) {
    stepFlight(s, { ...fwd, aimYaw: Math.PI / 2, run: true }, 1 / 60, env);
    assert.equal(buildings.containsAt(s.x, s.y + 1, s.z), -1, 'walked into a building');
  }
  assert.ok(s.x - x0 < 40, `should be stopped near the wall, travelled ${s.x - x0}`);
});
test('spawning inside a building pops the hero out onto its roof', () => {
  const p = frame.toLocal(40.74844, -73.98566);
  const s = makeFlightState(p.x, 50, p.z);
  stepFlight(s, idle, 1 / 60, env);
  assert.equal(buildings.containsAt(s.x, s.y, s.z), -1);
  assert.ok(s.y >= 50);
});
