import test from 'node:test';
import assert from 'node:assert/strict';
import { greatCircleKm, bearing, compass16 } from '../src/sim/nav.js';
test('real distances and great-circle headings', () => {
  assert.ok(Math.abs(greatCircleKm(40.7128, -74.006, 51.5074, -0.1278) - 5570) < 15, 'New York to London ≈ 5,570 km');
  assert.ok(Math.abs(greatCircleKm(34.0522, -118.2437, 35.6762, 139.6503) - 8815) < 30, 'Los Angeles to Tokyo ≈ 8,815 km');
  const b = bearing(40.7128, -74.006, 51.5074, -0.1278) * 180 / Math.PI; assert.ok(Math.abs(b - 51) < 2, `leave New York heading NE (${b.toFixed(1)}°)`);
  assert.ok(bearing(40.7, -74, 40.7, -60) * 180 / Math.PI < 88, 'a city due east lies a little north of east along the great circle'); assert.equal(compass16(Math.PI / 4), 'NE');
});
