import test from 'node:test';
import assert from 'node:assert/strict';
import { ThreatLadder, LEVELS, crimeMul, WORLD_GAP_MS, DAY_MS, tierOfType } from '../src/sim/threats.js';
import { Wellbeing, BASE, wordOf } from '../src/sim/wellbeing.js';
import { Restraint, catchGrade, fallGrade } from '../src/sim/restraint.js';
import { Growth, xpFor } from '../src/sim/growth.js';
import { solarRate, energyCap, daylight } from '../src/sim/solar.js';
import { VillainBoard, ALERT_SECONDS } from '../src/sim/villains.js';
import { VILLAINS } from '../src/data/villains.js';
import { Catastrophe, KINDS, ecef, dist3, offsetLL } from '../src/sim/catastrophe.js';
import { Story } from '../src/sim/story.js';
import { parseQuakes, parseAlerts, LiveEarth, centroid } from '../src/data/liveearth.js';
import { mulberry32 } from '../src/core/rng.js';

const run = (L, seconds, ctx) => { const c = {}; for (let t = 0; t < seconds; t++) for (const e of L.tick(1, ctx)) c[e.tier] = (c[e.tier] || 0) + 1; return c; };

test('ladder: small crime is common, big trouble rare, frequency follows the tier', () => {
  const L = new ThreatLadder({}, mulberry32(7)), c = run(L, 6 * 3600, { act: 3, now: Date.now(), open: {} });
  assert.ok(c[1] > c[2] && c[2] > c[3] && c[3] > c[4], JSON.stringify(c));
  assert.ok(c[1] > 200 && c[4] >= 3, JSON.stringify(c));
  assert.ok((c[6] || 0) <= 1, 'a world-ending event at most once in 6 hours');
});

test('ladder: world-ending needs act 3 and at most one per real week', () => {
  const st = {}, L = new ThreatLadder(st, () => 0); // rng 0: fires whenever allowed
  let now = Date.UTC(2026, 0, 1), fired = [];
  for (let day = 0; day < 21; day++) {
    for (let t = 0; t < 4 * 3600; t += 60) for (const e of L.tick(60, { act: day < 3 ? 2 : 3, now, open: {} })) if (e.tier === 6) fired.push(day);
    now += DAY_MS;
  }
  assert.ok(fired[0] >= 3, 'not before act 3');
  for (let i = 1; i < fired.length; i++) assert.ok(fired[i] - fired[i - 1] >= 7, `gap ${fired}`);
  assert.equal(fired.length, 3);
  assert.equal(L.eligible(6, { act: 3, now: st.lastWorld + WORLD_GAP_MS - 1000 }).why, 'at most once a week');
});

test('ladder: national threats need act 2, open caps hold, unhappy districts see more crime', () => {
  const L = new ThreatLadder({}, () => 0);
  assert.equal(L.eligible(5, { act: 1 }).ok, false);
  assert.equal(L.eligible(1, { act: 1, open: { 1: 2 } }).ok, false);
  assert.ok(crimeMul(10) > crimeMul(70) && crimeMul(70) > crimeMul(100));
  assert.equal(tierOfType('snatch'), 1); assert.equal(tierOfType('collapse'), 4);
  assert.equal(LEVELS.length, 6); assert.ok(L.rows({ act: 1 }).every((r) => r.name && r.next));
});

test('wellbeing: losses hurt, rescues help, it recovers, patrols reassure', () => {
  const W = new Wellbeing({});
  W.incidentEnded({ district: '10,20', saved: 0, lost: 8, outcome: 'failed', tier: 4 });
  assert.ok(W.get('10,20') < 45 && W.get('11,20') < BASE, 'a disaster is felt next door');
  const low = W.get('10,20');
  W.incidentEnded({ district: '10,20', saved: 10, lost: 0, outcome: 'success', tier: 3 }); assert.ok(W.get('10,20') > low);
  W.collateral('5,5', 5); assert.ok(W.get('5,5') < BASE);
  for (let i = 0; i < 3600; i++) W.tick(1); assert.ok(Math.abs(W.get('5,5') - BASE) < 3, 'drifts back');
  for (let i = 0; i < 600; i++) W.tick(1, '1,1', true); assert.ok(W.get('1,1') > BASE);
  assert.equal(wordOf(90), 'Thriving'); assert.equal(wordOf(10), 'Broken');
});

test('restraint: closing speed decides who gets hurt', () => {
  assert.equal(catchGrade(5), 'clean'); assert.equal(catchGrade(30), 'rough'); assert.equal(catchGrade(80), 'lethal');
  assert.equal(fallGrade(8), 'clean'); assert.equal(fallGrade(50), 'lethal');
  const R = new Restraint({}); const c0 = R.care; R.record('lethal'); assert.ok(R.care < c0 - 20); R.record('clean'); assert.ok(R.s.clean === 1);
});

test('growth: powers level up from use and stop at 10', () => {
  const G = new Growth({}); assert.equal(G.mul('heat'), 1);
  assert.equal(G.add('heat', xpFor(1)), 2); assert.ok(Math.abs(G.mul('heat') - 1.06) < 1e-9);
  G.add('heat', 1e9); assert.equal(G.level('heat'), 10); assert.equal(G.add('heat', 5), 0);
});

test('solar: sun, clouds, altitude and the shade set the recharge', () => {
  const noon = solarRate({ elev: 1.2, cloud: 0 }), night = solarRate({ elev: -0.5 }), overcast = solarRate({ elev: 1.2, cloud: 1 });
  assert.ok(noon > overcast && overcast > night);
  assert.ok(solarRate({ elev: 1.2, cloud: 1, alt: 5000 }) > overcast, 'above the clouds the sun is back');
  assert.ok(solarRate({ elev: 1.2, alt: 200000 }) > 1.3, 'orbit overcharges');
  assert.ok(solarRate({ elev: 1.2, shade: 1 }) < 0.1);
  assert.equal(energyCap({ elev: 1, alt: 150000 }), 150); assert.equal(energyCap({ elev: 1, alt: 5000 }), 100);
  assert.ok(daylight(-0.3) === 0);
});

test('villains: alert, engage within 12 km, or they win and come back stronger', () => {
  const st = {}, B = new VillainBoard(st, () => 0);
  const a = B.start(); assert.equal(a.id, VILLAINS[0].id); assert.equal(B.start(), null, 'one at a time');
  assert.equal(B.tick(10, 500), null); assert.equal(B.tick(1, 8), 'engage');
  assert.equal(B.finish('defeated'), 'defeated'); assert.equal(st.roster[a.id].status, 'held'); assert.equal(B.decide(a.id, 'vault'), 'vault');
  assert.ok(!B.available().some((v) => v.id === a.id));
  const b = B.start(); let r = null; for (let t = 0; t <= ALERT_SECONDS + 1 && !r; t++) r = B.tick(1, 1e4);
  assert.equal(r, 'won'); assert.equal(st.roster[b.id].power, 1);
});

test('catastrophe: push the asteroid off course in time, or it hits', () => {
  const C = new Catastrophe({}), tgt = { lat: 40.7, lon: -74, name: 'New York' };
  C.start('asteroid', tgt);
  assert.ok(Math.abs(dist3(ecef(40.7, -74, 1000), ecef(40.7, -74, 0)) - 1000) < 1e-6);
  let out = null, t = 0;
  while (!out && t < 2000) { const alt = C.active ? C.asteroidAlt() : 0; out = C.tick(1, { lat: 40.7, lon: -74, alt: alt - KINDS.asteroid.radius - 10, pushing: true }); t++; }
  assert.equal(out, 'saved'); assert.ok(t <= KINDS.asteroid.pushSeconds + 2);
  C.start('asteroid', tgt); out = null; while (!out) out = C.tick(5, { lat: 0, lon: 0, alt: 0, pushing: false }); assert.equal(out, 'lost');
});

test('catastrophe: the sunshade dims the sun until its nodes break', () => {
  const C = new Catastrophe({}); C.start('sunshade', { lat: 47.6, lon: -122.3 });
  assert.equal(C.shade(), 0.85); assert.equal(C.active.nodes.length, 5);
  const p = offsetLL(0, 0, 90, 111195); assert.ok(Math.abs(p.lon - 1) < 0.01);
  for (let i = 0; i < 5; i++) assert.ok(C.hitNode(i, 99999));
  assert.equal(C.tick(1, { lat: 0, lon: 0, alt: 0 }), 'saved'); assert.equal(C.shade(), 0);
});

test('story: acts unlock in order, suspicion leads to a choice and exposure', () => {
  const S = new Story({}, () => 0);
  assert.equal(S.act, 1); assert.equal(S.checkAct({ incidentsDone: 5 }), 0); assert.equal(S.checkAct({ incidentsDone: 20 }), 2);
  assert.equal(S.checkAct({ villainsDefeated: 2 }), 0); assert.equal(S.checkAct({ villainsDefeated: 3 }), 3);
  S.suspect(85); assert.ok(S.s.choices.some((c) => c.id === 'rosa'));
  assert.match(S.choose('rosa', 'truth', { care: 80 }), /kills the story/); assert.equal(S.s.suspicion, 0);
  S.suspect(60); S.suspect(50); assert.ok(S.s.exposed); assert.ok(S.s.inbox.length >= 1);
  const m = S.react('villainDown', { villain: 'Undertow' }, { force: true }); assert.ok(m.text.length > 5 && !m.text.includes('{'));
});

test('live earth: real feeds parse into missions, bad rows are skipped', () => {
  const now = Date.UTC(2026, 11, 20);
  const q = parseQuakes({ features: [{ id: 'a', properties: { mag: 6.2, place: '40 km S of X', time: now - 3600e3 }, geometry: { coordinates: [139.7, 35.6, 10] } }, { id: 'b', properties: { mag: 4.6 }, geometry: { coordinates: [1, 1] } }, { id: 'c', properties: { mag: 7 }, geometry: null }] }, now);
  assert.equal(q.length, 1); assert.equal(q[0].lat, 35.6); assert.equal(q[0].kind, 'quake');
  const a = parseAlerts({ features: [{ id: 'n1', properties: { event: 'Tornado Warning', areaDesc: 'Cleveland, OK; McClain, OK' }, geometry: { type: 'Polygon', coordinates: [[[-97, 35], [-97.2, 35], [-97.2, 35.2], [-97, 35.2]]] } }, { id: 'n2', properties: { event: 'Tornado Warning' }, geometry: null }] });
  assert.equal(a.length, 1); assert.equal(a[0].kind, 'tornado'); assert.equal(a[0].place, 'Cleveland, OK');
  assert.equal(centroid(null), null);
});

test('live earth: polls only when on, and never repeats a handled event', async () => {
  const calls = [], fetchFn = async (url) => { calls.push(url); return { ok: true, json: async () => (url.includes('usgs') ? { features: [{ id: 'q', properties: { mag: 6, time: Date.now() }, geometry: { coordinates: [10, 10] } }] } : { features: [] }) }; };
  const st = {}, E = new LiveEarth(st, fetchFn);
  assert.equal(await E.poll(), false); E.on = true; assert.equal(await E.poll(), true); assert.equal(E.events.length, 1);
  E.done(E.events[0].id); E.lastPoll = -1e12; await E.poll(); assert.equal(E.events.length, 0); assert.equal(calls.length, 4);
});
