import test from 'node:test';
import assert from 'node:assert/strict';
import { positions, jdOf, AU, gmst, eciToGeo, geoToEci, BODIES } from '../src/space/ephemeris.js';
const dist = (p) => Math.hypot(...p) / AU;
const jd = (s) => jdOf(Date.parse(s));

test('Earth is closest to the Sun in early January, furthest in early July', () => {
  assert.ok(Math.abs(dist(positions(jd('2026-01-03T17:00Z')).sun) - 0.98330) < 0.0005);
  assert.ok(Math.abs(dist(positions(jd('2026-07-06T17:00Z')).sun) - 1.01664) < 0.0005);
});
test('real oppositions: Mars 16 Jan 2025 (0.642 AU), Jupiter 7 Dec 2024 (4.08 AU), Saturn 21 Sep 2025 (8.55 AU)', () => {
  assert.ok(Math.abs(dist(positions(jd('2025-01-16T00:00Z')).mars) - 0.642) < 0.01);
  assert.ok(Math.abs(dist(positions(jd('2024-12-07T00:00Z')).jupiter) - 4.08) < 0.03);
  assert.ok(Math.abs(dist(positions(jd('2025-09-21T00:00Z')).saturn) - 8.55) < 0.05);
  const p = positions(jd('2025-01-16T00:00Z')), sun = p.sun.map((v) => v / Math.hypot(...p.sun)), mars = p.mars.map((v) => v / Math.hypot(...p.mars));
  assert.ok(sun[0] * mars[0] + sun[1] * mars[1] + sun[2] * mars[2] < -0.99, 'at opposition Mars is opposite the Sun');
});
test('the Moon stays between perigee and apogee; full moon 3 Jan 2026 is opposite the Sun', () => {
  for (let d = 0; d < 60; d += 3) { const r = Math.hypot(...positions(jd('2026-01-01T00:00Z') + d).moon); assert.ok(r > 355000 && r < 407500, r); }
  const p = positions(jd('2026-01-03T10:03Z')), a = p.moon.map((v) => v / Math.hypot(...p.moon)), s = p.sun.map((v) => v / Math.hypot(...p.sun));
  assert.ok(a[0] * s[0] + a[1] * s[1] + a[2] * s[2] < -0.98);
});
test('sidereal time and the Earth frame round-trip', () => {
  assert.ok(Math.abs(gmst(2451545) * 180 / Math.PI - 280.46) < 0.01);
  const j = jd('2026-12-21T18:00Z'), g = eciToGeo(geoToEci(40.7, -74, 400, j), j);
  assert.ok(Math.abs(g.lat - 40.7) < 1e-9 && Math.abs(g.lon + 74) < 1e-9 && Math.abs(g.h - 400) < 1e-6);
});
test('moons orbit at their real distance', () => {
  const p = positions(jd('2026-12-21T00:00Z')), d = (a, b) => Math.hypot(p[a][0] - p[b][0], p[a][1] - p[b][1], p[a][2] - p[b][2]);
  assert.ok(Math.abs(d('titan', 'saturn') / 1221870 - 1) < 0.035); // elliptical now: within its real eccentricity
  assert.ok(Math.abs(d('phobos', 'mars') / 9376 - 1) < 0.02);
});
