import test from 'node:test';
import assert from 'node:assert/strict';
import { Weather } from '../src/sim/weather.js';
import { CrisisBoard, CRISIS_TEMPLATES } from '../src/sim/crises.js';
import { effectiveThickness, penetration, makeVehicle, fire, status, SHELLS } from '../src/sim/military.js';
import { LifeSim, DEBT_CAP } from '../src/sim/life.js';
import { Fortress, PARTS } from '../src/sim/fortress.js';
import { STATUS } from '../src/config/status.js';
import { defaultState, validate } from '../src/core/save.js';
import { Reputation } from '../src/sim/reputation.js';
import { mulberry32 } from '../src/core/rng.js';

test('weather: forced storm builds up, flashes and thunders; wetness stays in [0,1]; bad dt is harmless', () => {
  const w = new Weather(mulberry32(3)); w.force('storm', 400);
  let flashes = 0, thunder = 0;
  for (let t = 0; t < 300; t += 0.1) { w.update(0.1); if (w.flash > 0.99) flashes++; thunder += w.fired.length; assert.ok(w.wet >= 0 && w.wet <= 1); }
  assert.ok(w.wet > 0.9); assert.ok(flashes > 0 && thunder > 0);
  w.update(NaN); w.update(-5); w.update(1e9); assert.ok(Number.isFinite(w.wet));
});
test('weather: left alone it eventually changes and returns to clear', () => {
  const w = new Weather(mulberry32(5)); const seen = new Set();
  for (let t = 0; t < 20000; t += 1) { w.update(1); seen.add(w.kind); }
  assert.ok(seen.has('rain') && seen.has('clear'));
});
test('crises: spawn picks two different real countries; options change tension; defusing resolves it', () => {
  const st = defaultState(), rep = new Reputation(st.rep);
  const b = new CrisisBoard(st.world, mulberry32(9), [{ name: 'A' }, { name: 'B' }, { name: 'C' }], rep);
  const c = b.spawn(); assert.ok(c && c.a !== c.b);
  const before = c.tension; const opt = b.options(c).slice().sort((x, y) => x.d.tension - y.d.tension)[0];
  assert.ok(b.choose(c.id, opt.id)); assert.ok(c.tension < before);
  for (let i = 0; i < 12 && !c.resolved; i++) { const o = b.options(c).slice().sort((x, y) => x.d.tension - y.d.tension)[0]; b.choose(c.id, o.id); }
  assert.equal(c.resolved, true);
  assert.equal(b.choose(c.id, 'nope'), false); assert.equal(b.choose(9999, 'x'), false);
  assert.ok(CRISIS_TEMPLATES.every((t) => t.options.length >= 2));
});
test('crises: ignored crises escalate to war and the board never exceeds 3 active; one country alone spawns nothing', () => {
  const st = defaultState(); const b = new CrisisBoard(st.world, mulberry32(2), [{ name: 'A' }, { name: 'B' }]);
  for (let i = 0; i < 20; i++) b.spawn(); assert.ok(b.active().length <= 3);
  for (let t = 0; t < 4000; t += 5) b.tick(5);
  assert.ok((st.world.flags.wars | 0) >= 1); assert.ok(st.world.tension >= 0 && st.world.tension <= 100);
  assert.equal(new CrisisBoard(defaultState().world, mulberry32(1), [{ name: 'Solo' }]).spawn(), null);
});
test('military: effective thickness grows with slope; steep hits ricochet; bigger shells beat the same plate', () => {
  assert.ok(Math.abs(effectiveThickness(50, 0) - 50) < 1e-9);
  assert.ok(Math.abs(effectiveThickness(50, 60) - 100) < 1e-6);
  assert.ok(effectiveThickness(50, 45) > effectiveThickness(50, 30));
  assert.equal(penetration(500, 10, 80).ricochet, true); assert.equal(penetration(500, 10, 80).penetrates, false);
  assert.equal(penetration(100, 80, 0).penetrates, true); assert.equal(penetration(100, 80, 60).penetrates, false);
  assert.ok(Number.isFinite(effectiveThickness(50, 1000)) && Number.isFinite(effectiveThickness(50, NaN)));
});
test('military: component damage accumulates; a vehicle ends up not operational; bounced shells do nothing', () => {
  const v = makeVehicle('medium'), before = JSON.stringify(v);
  assert.equal(fire(v, 'light', 'front', 0, () => 0.5).result, 'bounced'); assert.equal(JSON.stringify(v), before);
  const rng = mulberry32(4); let n = 0;
  while (status(v) === 'operational' && n++ < 60) fire(v, 'heavy', 'side', 10, rng);
  assert.notEqual(status(v), 'operational'); assert.ok(n < 60);
  assert.throws(() => makeVehicle('nope'));
});
test('life: a year pays and charges; debt can never pass the cap; spending past it is refused', () => {
  const st = defaultState(), l = new LifeSim(st.life, mulberry32(1));
  l.setJob('journalist'); const c0 = st.life.cash; l.year(); assert.ok(st.life.age === 29 && st.life.cash !== c0);
  assert.equal(l.spend(DEBT_CAP + st.life.cash + 1), false); assert.equal(l.spend(-5), false);
  st.life.job = 'none'; for (let i = 0; i < 200; i++) { l.year(); assert.ok(st.life.cash >= -DEBT_CAP - 5000, `cash ${st.life.cash}`); }
  assert.equal(l.setJob('astronaut'), false);
});
test('life: being noticed too much costs a fixed-hours job', () => {
  const st = defaultState(), l = new LifeSim(st.life, () => 0.99); l.setJob('barista'); l.noticed(50); l.year();
  assert.equal(st.life.job, 'none');
});
test('fortress: build fails without resources, succeeds with them, and cannot be built twice', () => {
  const st = defaultState(), f = new Fortress(st.fortress);
  const r = f.build('lab'); assert.equal(r.ok, false); assert.match(r.reason, /need 40/);
  f.gather(100); assert.equal(f.build('lab').ok, true); assert.equal(st.fortress.resources, 60); assert.equal(st.fortress.built, true);
  assert.equal(f.build('lab').ok, false); assert.equal(f.build('nothing').ok, false);
  assert.equal(f.interact('gift'), true); assert.equal(st.fortress.resources, 55);
  f.gather(-50); f.gather(NaN); assert.equal(st.fortress.resources, 55);
  for (let i = 0; i < 50; i++) f.interact('talk'); assert.ok(st.fortress.companion.bond <= 100);
  assert.ok(PARTS.vault.cost > 0);
});
test('save schema still validates with the new fortress.parts field and status table is well formed', () => {
  assert.deepEqual(validate(defaultState()), []);
  assert.ok(STATUS.length >= 15 && STATUS.every((s) => ['live', 'partial', 'stub'].includes(s.status) && s.name && s.note));
  assert.equal(new Set(STATUS.map((s) => s.id)).size, STATUS.length);
});
