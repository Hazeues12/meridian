import test from 'node:test';
import assert from 'node:assert/strict';
import { Powers, makeCollapseHandler } from '../src/hero/powers.js';
import { Physics } from '../src/sim/physics.js';
import { DamageModel } from '../src/sim/damage.js';
import { createBus } from '../src/core/bus.js';

function rig({ withWall = true } = {}) {
  const calls = { emit: [] };
  const fx = { emit: (...a) => calls.emit.push(a) };
  const index = { vo: Uint32Array.from([0]), vn: Uint16Array.from([4]), xz: Float32Array.from([50, -10, 70, -10, 70, 10, 50, 10]), base: Float32Array.from([0]), top: Float32Array.from([60]), bb: Float32Array.from([50, -10, 70, 10]), alive: Uint8Array.from([1]),
    raycast(ax, ay, az, bx, by, bz) { if (!withWall || !this.alive[0]) return null; if ((ax - 50) * (bx - 50) <= 0 && ax !== bx) { const t = (50 - ax) / (bx - ax); const y = ay + (by - ay) * t; if (y >= 0 && y <= 60) return { i: 0, x: 50, y, z: az + (bz - az) * t, nx: -1, ny: 0, nz: 0 }; } return null; },
    kill(i) { this.alive[i] = 0; }, containsAt: () => -1, topAt: () => -Infinity };
  const env = { groundAt: () => 0, buildings: index, buildingsActive: true };
  const physics = new Physics(env);
  const bus = createBus();
  const state = { hero: { energy: 100 }, stats: { destroyed: 0 }, world: {} };
  const damage = new DamageModel(index, makeCollapseHandler({ state, index, city: { hidden: [], hide(i) { this.hidden.push(i); } }, physics, fx, bus }));
  const p = new Powers({ state, buildings: index, damage, physics, fx, beam: null, bus, groundAt: () => 0, env });
  return { p, state, index, damage, physics, bus, calls };
}
const fs = { x: 0, y: 20, z: 0, vx: 0, vy: 0, vz: 0, grounded: false };
const east = { yaw: Math.PI / 2, pitch: 0 }; // yaw 90deg faces +x
const none = {};

test('heat vision damages the building it hits and throws sparks', () => {
  const { p, damage, calls } = rig();
  const before = damage.hpOf(0);
  for (let i = 0; i < 30; i++) p.update(1 / 60, fs, east, { fire1: true });
  assert.ok(damage.hpOf(0) < before, 'building took damage');
  assert.ok(calls.emit.some((a) => a[0] === 'spark'));
});
test('energy never goes below 0 when spamming every power', () => {
  const { p, state } = rig();
  for (let i = 0; i < 3000; i++) { p.update(1 / 30, fs, east, { fire1: true, fire2: i % 2 === 0, hearing: i % 50 === 0, xray: i % 70 === 0 }); assert.ok(state.hero.energy >= 0 && state.hero.energy <= 100); }
});
test('running dry stops heat vision until energy recovers', () => {
  const { p, state } = rig();
  for (let i = 0; i < 2000 && state.hero.energy > 0.5; i++) p.update(1 / 30, fs, east, { fire1: true });
  p.update(1 / 30, fs, east, { fire1: true });
  assert.equal(p.heat.on, false);
  for (let i = 0; i < 60; i++) p.update(1 / 30, fs, east, { fire1: true }); // still holding the trigger
  assert.equal(p.heat.on, false, 'exhausted: refuses while energy is low');
  for (let i = 0; i < 300; i++) p.update(1 / 30, fs, east, none);
  assert.ok(state.hero.energy > 15);
  p.update(1 / 30, fs, east, { fire1: true });
  assert.equal(p.heat.on, true);
});
test('freeze breath puts out a burning building and restores some hp', () => {
  const { p, damage } = rig();
  damage.damage(0, damage.maxHp(0) * 0.6);
  assert.ok(damage.burning.has(0));
  for (let i = 0; i < 10; i++) p.update(1 / 30, fs, east, { fire2: true });
  assert.ok(!damage.burning.has(0));
  assert.ok(damage.hpOf(0) >= damage.maxHp(0) * 0.55 - 1e-6);
});
test('an unattended fire eventually brings the building down; collapse is recorded once', () => {
  const { p, damage, state, index, calls } = rig({ withWall: false });
  damage.damage(0, damage.maxHp(0) * 0.6);
  for (let i = 0; i < 40 * 120 && index.alive[0]; i++) p.update(1 / 30, fs, east, none);
  assert.equal(index.alive[0], 0);
  assert.deepEqual(state.world.destroyed, [0]);
  assert.equal(state.stats.destroyed, 1);
  assert.ok(calls.emit.some((a) => a[0] === 'boom'));
});
test('grab then throw launches the body along the aim', () => {
  const { p, physics } = rig({ withWall: false });
  const car = physics.add({ pos: [15, 20, 0], radius: 2, mass: 10, kind: 'car' });
  p.update(1 / 60, fs, east, { grab: true });
  assert.equal(p.held, car); assert.ok(car.pinned);
  p.update(1 / 60, fs, east, { grab: true });
  assert.equal(p.held, null);
  assert.ok(car.vx > 40 && Math.abs(car.vz) < 1e-6, `vx=${car.vx}`);
});
test('thrown car hitting a building damages it', () => {
  const { p, physics, damage } = rig();
  const car = physics.add({ pos: [30, 20, 0], vel: [120, 0, 0], radius: 2, mass: 40, kind: 'car' }); car.thrown = true;
  physics.onImpact = (e) => p.onImpact(e);
  const before = damage.hpOf(0);
  for (let i = 0; i < 60; i++) physics.step(1 / 60);
  assert.ok(damage.hpOf(0) < before);
});
test('debris from a collapse respects the physics cap', () => {
  const { physics } = rig(); const fx = { emit() {} };
  const h = makeCollapseHandler({ state: { world: {}, stats: { destroyed: 0 } }, index: { kill() {} }, city: null, physics, fx, bus: createBus() });
  for (let i = 0; i < 100; i++) h({ id: i, x: 0, z: 0, base: 0, top: 200, h: 200, area: 900 });
  assert.ok(physics.bodies.length <= 400);
});
