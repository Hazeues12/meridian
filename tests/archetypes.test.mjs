import test from 'node:test';
import assert from 'node:assert/strict';
import { ARCHETYPES, ARCHETYPE, ensureCharacter } from '../src/hero/archetypes.js';
import { movementFor, blinkTarget, swingStep, RUN_SPEEDS } from '../src/hero/kits.js';
import { stepFlight } from '../src/hero/flight.js';

const BANNED = /superman|flash|aquaman|spider|hulk|strange|torch|krypton|marvel|\bdc\b|nightcrawler|jean grey/i;

test('twenty-one original hero types, no publisher names anywhere', () => {
  assert.equal(ARCHETYPES.length, 21);
  for (const a of ARCHETYPES) { assert.ok(TREES[a.id]?.length === 3, a.id + ' has a skill tree'); }
  for (const a of ARCHETYPES) {
    assert.ok(!BANNED.test(JSON.stringify(a)), a.id);
    for (const k of ['primary', 'secondary', 'grab', 'special']) assert.ok(a.labels[k], a.id + ' ' + k);
    assert.ok(a.beam && Number.isFinite(a.beam.color));
  }
});

test('ensureCharacter repairs bad saves', () => {
  const c = ensureCharacter({ archetype: 'nope', name: '  ', colors: { suit: -4, accent: 'x' } });
  assert.equal(c.archetype, 'paragon'); assert.equal(c.name, 'Paragon');
  assert.equal(c.colors.suit, ARCHETYPE.paragon.colors.suit);
  assert.equal(ensureCharacter({ archetype: 'velocity', name: 'x'.repeat(40) }).name.length, 24);
  assert.equal(ensureCharacter({ archetype: 'velocity' }).cape, false);
});

const flat = { groundAt: () => 0, buildingsNear: () => [], heightAt: () => 0 };
function run(kit, inp, secs, s0 = {}) {
  const s = { x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, roll: 0, mode: 'ground', tier: 4, grounded: true, kit, ...s0 };
  for (let t = 0; t < secs; t += 1 / 60) stepFlight(s, { aimYaw: 0, aimPitch: 0, ...inp }, 1 / 60, flat);
  return s;
}

test('speedster reaches Mach 3 on foot and cannot fly', () => {
  const k = movementFor(ARCHETYPE.velocity);
  const s = run(k, { throttle: 1, toggleFly: true }, 12);
  assert.equal(s.mode, 'ground');
  assert.ok(s.hSpeed > RUN_SPEEDS[4] * 0.9, 'speed ' + s.hSpeed);
});

test('giant leaps much further than an ordinary jump', () => {
  const k = movementFor(ARCHETYPE.colossus);
  const s = { x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, roll: 0, mode: 'ground', tier: 1, grounded: true, kit: k };
  stepFlight(s, { aimYaw: 0, aimPitch: 0, throttle: 1 }, 1 / 60, flat);
  stepFlight(s, { aimYaw: 0, aimPitch: 0, throttle: 1, jump: true, run: true }, 1 / 60, flat);
  let peak = 0; for (let t = 0; t < 30 && !(t > 1 && s.grounded); t += 1 / 60) { stepFlight(s, { aimYaw: 0, aimPitch: 0, throttle: 1 }, 1 / 60, flat); peak = Math.max(peak, s.y); }
  assert.ok(peak > 900, 'peak ' + peak); assert.ok(Math.hypot(s.x, s.z) > 1000, 'range ' + Math.hypot(s.x, s.z));
});

test('blink lands short of walls and never underground', () => {
  const t = blinkTarget([0, 10, 0], [0, -0.5, -0.866], 300, 50, () => 20);
  assert.equal(Math.round(t.d), 47); assert.ok(t.y >= 21.2);
});

test('swing keeps the hero on the line and pulls them round', () => {
  const s = { x: 30, y: 0, z: 0, vx: 6, vy: -5, vz: 0 };
  assert.ok(swingStep(s, [0, 0, 0], 20, 0.016));
  assert.ok(Math.abs(Math.hypot(s.x, s.y, s.z) - 20) < 1e-9);
  assert.ok(Math.abs(s.vx) < 1e-9 && s.vy === -5); // outward pull removed, the swing keeps going
});

import { padFor, kitWords, hasSenses } from '../src/hero/archetypes.js';
test('every hero type gets its own buttons and words', () => {
  for (const a of ARCHETYPES) {
    const pad = padFor(a), labels = pad.map((p) => p[0]);
    assert.ok(labels.includes(a.labels.primary) && labels.includes(a.labels.secondary), a.id);
    if (a.id !== 'paragon') assert.ok(!labels.includes('Heat') && !labels.includes('Freeze'), a.id);
    if (a.move !== 'fly') assert.ok(labels.includes('Jump') && !labels.includes('Up'), a.id);
    assert.equal(hasSenses(a), a.id === 'paragon');
  }
  const t = 'Put the fire out with freeze breath (right mouse), then hold E. Shoot the drones (left mouse), heat vision works, fly alongside it.';
  const w = kitWords(t, ARCHETYPE.tidecaller);
  assert.ok(!/freeze|heat/i.test(w), w); assert.match(w, /wave \(right mouse\)/); assert.match(w, /left mouse: Water jet/); assert.match(w, /get alongside/);
  assert.match(kitWords(t, ARCHETYPE.pyre, true), /Fire blast button/);
  assert.equal(kitWords(t, ARCHETYPE.paragon), t);
});

import { TREES, SkillBook, MASTERY } from '../src/hero/skills.js';
test('every hero type has its own three-branch skill tree', () => {
  const ids = new Set();
  for (const a of ARCHETYPES) {
    const T = TREES[a.id]; assert.equal(T.length, 3, a.id);
    for (const br of T) { assert.equal(br.skills.length, 4); for (const k of br.skills) { assert.ok(!ids.has(k.id), k.id); ids.add(k.id); assert.ok(Object.keys(k.fx).length); } }
  }
});
test('skills need points, order and mastery, and then change numbers', () => {
  const st = {}, B = new SkillBook(st), T = TREES.velocity;
  assert.match(B.blocked('velocity', T[0].skills[1].id), /first/);
  assert.equal(B.learn('velocity', T[0].skills[0].id), true);
  assert.equal(B.effect('velocity', 'p1Cd'), 0.7);
  assert.match(B.blocked('velocity', T[0].skills[1].id), /Use lightning punches/);
  B.use('velocity', 0, MASTERY[1]);
  assert.match(B.blocked('velocity', T[0].skills[1].id), /point/);
  assert.equal(B.gain('velocity', 10000) > 2, true);
  assert.equal(B.learn('velocity', T[0].skills[1].id), true);
  assert.equal(B.effect('paragon', 'p1'), 1, 'books are separate per hero');
});
