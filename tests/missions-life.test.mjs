import test from 'node:test';
import assert from 'node:assert/strict';
import { CrisisBoard, FIELD, MISSION_SECONDS } from '../src/sim/crises.js';
import { LifeSim, SHIFT } from '../src/sim/life.js';

const board = () => { let s = 7; const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647); const world = { tension: 20, crises: [], flags: {} }; return [new CrisisBoard(world, rng, [{ name: 'Aland', lat: 10, lon: 10 }, { name: 'Borea', lat: 20, lon: 30 }]), world]; };

test('a field mission only counts once you are there, and counts for more', () => {
  const [b] = board(); let c; for (let k = 0; k < 40 && !(c && b.options(c).some((o) => FIELD.has(o.id) && o.d.tension < 0)); k++) { for (const x of b.active()) x.resolved = true; c = b.spawn(); }
  const o = b.options(c).find((q) => FIELD.has(q.id) && q.d.tension < 0); c.tension = 60;
  assert.ok(b.startMission(c.id, o.id)); assert.equal(b.mission(), c);
  for (let t = 0; t < 30; t++) b.missionTick(1, 40.7, -74, 300); // far away: nothing happens
  assert.ok(c.mission); const before = c.tension;
  let done = []; for (let t = 0; t <= MISSION_SECONDS && !done.length; t++) done = b.missionTick(1, c.lat + 0.1, c.lon, 500);
  assert.equal(done.length, 1); assert.ok(Math.abs(before + o.d.tension * 1.5 - c.tension) < 1e-6 || c.resolved);
  assert.ok(!b.startMission(c.id, 'stay'), 'staying out is not a mission');
});

test('shifts pay at work in civilian clothes; walking out is a miss; three misses lose a fixed job', () => {
  const life = { age: 28, cash: 0, job: 'barista', identityHeat: 0 }, L = new LifeSim(life);
  assert.equal(L.shiftTick(SHIFT - 1, true, false), null); assert.equal(life.cash, 0); // in the suit: not working
  assert.equal(L.shiftTick(SHIFT, true, true), 'done'); assert.ok(life.cash > 0);
  for (let k = 0; k < 2; k++) { L.shiftTick(SHIFT * 0.5, true, true); assert.equal(L.shiftTick(1, false, true), 'missed'); }
  L.shiftTick(SHIFT * 0.5, true, true); assert.equal(L.shiftTick(1, false, false), 'fired'); assert.equal(life.job, 'none');
});
