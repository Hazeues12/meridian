import test from 'node:test';
import assert from 'node:assert/strict';
import { Director, INCIDENT_TYPES } from '../src/sim/incidents.js';
import { createBus } from '../src/core/bus.js';
import { defaultState } from '../src/core/save.js';
import { Reputation } from '../src/sim/reputation.js';
import { mulberry32 } from '../src/core/rng.js';

function rig(seed = 1, { ocean = false } = {}) {
  const state = defaultState(), bus = createBus(), log = [];
  const adapter = {
    findSite: (kind, x, z) => (ocean && x < -50000 ? null : { x: ocean ? Math.max(x, -49000) : x, y: 0, z, id: kind === 'building' ? 7 : null }),
    nameOf: () => 'Midtown', pickType: (x, z, ids, rng) => ids[Math.floor(rng() * ids.length)],
    begin(i, rt, T) { log.push(['begin', i.type]); }, tick() {}, threatHazard: (i) => i.hazard, rescued() {}, failed: () => false,
    consequence(i) { log.push(['consequence', i.type]); }, end(i) { log.push(['end', i.type]); }, isBurning: () => true,
  };
  const d = new Director({ state, bus, rng: mulberry32(seed), adapter, toLocal: (lat, lon) => ({ x: (lon + 73.9855) * 84000, z: -(lat - 40.758) * 111000 }), toLL: (x, z) => ({ lat: 40.758 - z / 111000, lon: -73.9855 + x / 84000 }) });
  const rep = new Reputation(state.rep); bus.on('incident:rep', (e) => rep.record(e));
  const ends = []; bus.on('incident:end', (e) => ends.push(e));
  return { state, bus, d, rep, log, ends, adapter };
}
const hero = { x: 0, y: 100, z: 0 };

test('every incident type resolves within its timer when the player does nothing', () => {
  for (const id of Object.keys(INCIDENT_TYPES)) {
    const r = rig(3); const inc = r.d.spawn(id, 40.758, -73.9855);
    assert.ok(inc, id);
    const limit = INCIDENT_TYPES[id].timer[1] + 2;
    for (let t = 0; t < limit && inc.status === 'open'; t += 0.25) r.d.update(0.25, { x: 9999, y: 0, z: 9999 });
    assert.notEqual(inc.status, 'open', `${id} still open`);
    assert.ok(r.log.some((l) => l[0] === 'end' && l[1] === id));
    assert.equal(inc.saved + inc.lost, inc.civilians, 'every civilian is accounted for');
  }
});
test('a spawn that would land in the ocean snaps to land or is refused, never left dangling', () => {
  const r = rig(5, { ocean: true });
  const inc = r.d.spawn('fire', 40.758, -75.9); // far west of the allowed region in this stub
  assert.ok(inc === null || (inc.lat > 40 && Number.isFinite(inc.lon)));
  assert.ok(r.d.spawn('storm', 40.758, -73.9855));
});
test('saving everyone and containing the hazard is a success that raises trust and files a headline', () => {
  const r = rig(2); const inc = r.d.spawn('fire', 40.758, -73.9855);
  r.bus.emit('fire:extinguished', { id: r.d.rt.get(inc.id).buildingId });
  assert.equal(inc.hazard, 0);
  const near = { x: 0, y: 4, z: 0 };
  for (let t = 0; t < 120 && inc.status === 'open'; t += 0.1) r.d.update(0.1, near, { interactHeld: true });
  assert.equal(inc.status, 'success'); assert.equal(inc.saved, inc.civilians);
  assert.ok(r.rep.trust(inc.district) > 0);
  assert.equal(r.ends.length, 1); assert.ok(r.ends[0].headline.length > 10);
  assert.equal(r.state.stats.saved, inc.civilians);
});
test('letting people die lowers nothing below the floor but never raises trust', () => {
  const r = rig(4); const inc = r.d.spawn('crash', 40.758, -73.9855);
  const before = r.rep.trust(inc.district);
  for (let t = 0; t < 300 && inc.status === 'open'; t += 0.25) r.d.update(0.25, hero);
  assert.equal(inc.status, 'failed'); assert.ok(r.rep.trust(inc.district) <= before);
  assert.ok(r.log.some((l) => l[0] === 'consequence'));
});
test('walking away is recorded as fleeing', () => {
  const r = rig(6); const inc = r.d.spawn('fire', 40.758, -73.9855);
  r.d.abandon(inc.id);
  assert.equal(inc.status, 'expired');
  assert.ok(r.rep.fear(inc.district) >= 0 && r.rep.trust(inc.district) < 0);
});
test('finished incidents leave the active list and history stays bounded', () => {
  const r = rig(8);
  for (let n = 0; n < 90; n++) { const i = r.d.spawn('crash', 40.758, -73.9855); r.d.abandon(i.id); for (let t = 0; t < 25; t++) r.d.update(1, hero); }
  assert.equal(r.state.incidents.active.length < 5, true);
  assert.ok(r.state.incidents.history.length <= 60);
});
test('the Director spawns incidents on its own near the hero and caps how many run at once', () => {
  const r = rig(9);
  let peak = 0; for (let t = 0; t < 600; t += 0.25) { r.d.update(0.25, hero); peak = Math.max(peak, r.state.incidents.active.filter((i) => i.status === 'open').length); }
  assert.ok(r.log.filter((l) => l[0] === 'begin').length >= 3);
  assert.ok(peak <= 3, `peak ${peak}`);
});
test('stale incidents in a loaded save are retired, not resurrected', () => {
  const state = defaultState(); state.incidents.active.push({ id: 5, type: 'fire', status: 'open', saved: 0, lost: 0, t: 3 });
  const bus = createBus();
  new Director({ state, bus, rng: mulberry32(1), adapter: {}, toLocal: () => ({ x: 0, z: 0 }), toLL: () => ({ lat: 0, lon: 0 }) });
  assert.equal(state.incidents.active.length, 0); assert.equal(state.incidents.history.at(-1).status, 'expired');
});
test('NaN dt and a hostile hero position do not break the Director', () => {
  const r = rig(10); r.d.spawn('villain', 40.758, -73.9855);
  r.d.update(NaN, hero); r.d.update(1e9, { x: NaN, y: 0, z: NaN }); r.d.update(-1, hero);
  assert.ok(true);
});

test('dispatch is nearby, does not duplicate calls, and refuses to invent a site', () => {
  const r = rig(11);
  const i = r.d.dispatchRescue({ ...hero, yaw: 0 });
  assert.equal(i.type, 'collapse');
  assert.equal(Math.round(r.d.rescueAt(i, hero).distance), 350);
  assert.equal(r.d.dispatchRescue(hero), i);
  assert.equal(r.d.active().length, 1);
  const ocean = rig(12);
  ocean.adapter.findSite = () => null;
  assert.equal(ocean.d.dispatchRescue(hero), null);
  assert.equal(ocean.d.active().length, 0);
});
test('rescue requires street-level contact and uninterrupted hold', () => {
  const r = rig(13);
  const i = r.d.spawn('collapse', 40.758, -73.9855);
  const near = { x: 0, y: 3, z: 0 };
  for (let n = 0; n < 40; n++) r.d.update(.25, hero, { interactHeld: true });
  assert.equal(i.hazard, 100);
  assert.equal(i.saved, 0);
  i.hazard = 0;
  for (let n = 0; n < 5; n++) r.d.update(.25, near, { interactHeld: true });
  assert.ok(r.d.rescueAt(i, near).progress > .8);
  r.d.update(.25, near);
  assert.equal(r.d.rescueAt(i, near).progress, 0);
  for (let n = 0; n < 6; n++) r.d.update(.25, near, { interactHeld: true });
  assert.equal(i.saved, 1);
});

test('a building rescue guides to its exterior access point, not the hazard in the tower', () => {
  const r = rig(14);
  r.adapter.findSite = () => ({ x: 0, y: 40, z: 0, gy: 0, id: 7, access: { x: 70, y: 2, z: 0 } });
  const i = r.d.spawn('fire', 40.758, -73.9855);
  assert.equal(r.d.guideTo(i).x, 0);
  r.bus.emit('fire:extinguished', { id: 7 });
  assert.equal(r.d.guideTo(i).x, 70);
  assert.equal(r.d.rescueAt(i, { x: 0, y: 2, z: 0 }).canRescue, false);
  assert.equal(r.d.rescueAt(i, { x: 70, y: 2, z: 0 }).canRescue, true);
});
