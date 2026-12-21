import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { geodeticToEcef, ecefToGeodetic, ecefToLocalMatrix, warpPositions } from '../src/world/googletiles.js';
import { Frame } from '../src/core/geo.js';

test('Earth-centred ↔ lat/lon round-trips to the millimetre', () => {
  for (const [lat, lon, h] of [[40.7484, -73.9857, 443], [25.76, -80.19, -30], [-33.86, 151.2, 50], [64.1, -21.9, 0]]) {
    const e = geodeticToEcef(lat, lon, h), g = ecefToGeodetic(...e);
    assert.ok(Math.abs(g.lat - lat) < 1e-9 && Math.abs(g.lon - lon) < 1e-9 && Math.abs(g.h - h) < 1e-3, JSON.stringify(g));
  }
});

test('local matrix puts the point at its spot, with up as +y and north as -z', () => {
  const M = ecefToLocalMatrix(40.75, -73.98, 100, 5, 100, 7);
  const at = new THREE.Vector3(...geodeticToEcef(40.75, -73.98, 100)).applyMatrix4(M);
  assert.ok(at.distanceTo(new THREE.Vector3(5, 100, 7)) < 1e-3);
  const up = new THREE.Vector3(...geodeticToEcef(40.75, -73.98, 150)).applyMatrix4(M);
  assert.ok(Math.abs(up.y - 150) < 1e-3 && Math.abs(up.x - 5) < 1e-3);
  const north = new THREE.Vector3(...geodeticToEcef(40.76, -73.98, 100)).applyMatrix4(M);
  assert.ok(north.z < 7 - 1000 && Math.abs(north.x - 5) < 1);
});

test('tile vertices land where the game frame puts their lat/lon', () => {
  const frame = new Frame(40.7128, -74.006), pts = [[40.7484, -73.9857, 20], [40.6892, -74.0445, 3], [41.2, -73.5, 300]];
  const centre = geodeticToEcef(40.75, -74, 0), M = new THREE.Matrix4().makeTranslation(...centre);
  const arr = new Float32Array(pts.flatMap(([a, b, c]) => { const e = geodeticToEcef(a, b, c); return [e[0] - centre[0], e[1] - centre[1], e[2] - centre[2]]; }));
  const pos = new THREE.BufferAttribute(arr, 3); warpPositions(pos, M, frame);
  pts.forEach(([a, b, c], i) => { const L = frame.toLocal(a, b); assert.ok(Math.hypot(pos.getX(i) - L.x, pos.getZ(i) - L.z) < 0.6 && Math.abs(pos.getY(i) - c) < 0.6, `${i}: ${pos.getX(i)},${pos.getY(i)},${pos.getZ(i)} vs ${L.x},${c},${L.z}`); });
});
