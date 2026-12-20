import test from 'node:test';
import assert from 'node:assert/strict';
import { Frame, wrapLon, clampLat, haversine, R_EARTH } from '../src/core/geo.js';
import { createBus } from '../src/core/bus.js';
import { mulberry32, hash2 } from '../src/core/rng.js';
import { GameClock } from '../src/core/clock.js';
import { writePack, readPack, inflate } from '../src/data/pack.js';
import zlib from 'node:zlib';

test('Frame round-trips NYC within 1 cm', () => {
  const f = new Frame(40.758, -73.9855);
  const p = f.toLocal(40.7484, -73.9857);
  const back = f.toLL(p.x, p.z);
  assert.ok(Math.abs(back.lat - 40.7484) < 1e-7);
  assert.ok(Math.abs(back.lon + 73.9857) < 1e-7);
  assert.ok(p.z > 0, 'south of origin is +z');
});

test('Frame near the poles and antimeridian stays finite and wraps', () => {
  for (const [lat, lon] of [[89.99, 179.99], [-89.99, -179.99], [90, 180], [0, 180], [0, -180]]) {
    const f = new Frame(lat, lon);
    const p = f.toLocal(lat, lon);
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z), `${lat},${lon}`);
    const ll = f.toLL(1000, 1000);
    assert.ok(Number.isFinite(ll.lat) && ll.lon > -180 && ll.lon <= 180);
  }
  const f = new Frame(0, 179.9);
  const east = f.toLocal(0, -179.9); // 0.2 degrees east across the antimeridian
  assert.ok(east.x > 0 && east.x < 30000, 'crossing antimeridian is a short hop, not a world-wide leap');
});

test('wrapLon and clampLat', () => {
  assert.equal(wrapLon(190), -170);
  assert.equal(wrapLon(-180), 180);
  assert.equal(wrapLon(540), 180);
  assert.equal(clampLat(95), 90);
  assert.equal(clampLat(-95), -90);
});

test('haversine NYC-London ~5570 km', () => {
  const d = haversine(40.7128, -74.006, 51.5074, -0.1278) / 1000;
  assert.ok(Math.abs(d - 5570) < 20, String(d));
  assert.ok(R_EARTH > 6.3e6);
});

test('bus on/emit/off', () => {
  const b = createBus(); let n = 0;
  const off = b.on('x', (p) => { n += p; });
  b.emit('x', 2); off(); b.emit('x', 5);
  assert.equal(n, 2);
});

test('rng deterministic', () => {
  const a = mulberry32(1), b = mulberry32(1);
  for (let i = 0; i < 5; i++) assert.equal(a(), b());
  assert.notEqual(hash2(1, 2), hash2(2, 1));
});

test('GameClock hour/day/sun', () => {
  const day = Date.UTC(2026, 5, 21); // June solstice
  const c = new GameClock(8 * 3600, day);
  assert.equal(Math.round(c.hour), 8);
  c.scale = 30; c.advance(60); // fast day: 60 real s = 30 game min
  assert.ok(Math.abs(c.hour - 8.5) < 0.01);
  const noon = new GameClock(12 * 3600, day), midnight = new GameClock(0, day);
  assert.ok(noon.sunElevation(40.7) > 0.2);
  assert.ok(midnight.sunElevation(40.7) < 0);
});

test('GameClock follows the hero: solar time by longitude, seasons by date and hemisphere, local time zones', () => {
  const c = new GameClock(18 * 3600, Date.UTC(2026, 11, 20)); // 18:00 UTC, December
  c.lon = -87.63; // Chicago: solar noon around 17:50 UTC
  assert.ok(Math.abs(c.hour - 12.16) < 0.05);
  assert.ok(c.sunElevation(41.88) > 0.3 && c.sunElevation(41.88) < 0.5); // low December sun
  assert.equal(c.local(41.88, -87.63).hours, 12); assert.equal(c.local(41.88, -87.63).zone, 'CST');
  assert.ok(c.winter(41.88) > 0.9 && c.winter(-33.9) < 0.1 && c.winter(1.3) === 0);
  const july = new GameClock(16 * 3600, Date.UTC(2026, 6, 4));
  assert.equal(july.local(40.71, -74.0).zone, 'EDT'); assert.equal(july.local(40.71, -74.0).hours, 12);
  assert.equal(july.local(33.45, -112.07).hours, 9); // Phoenix keeps standard time
  c.setLocalHour(21); assert.ok(Math.abs(c.hour - 21) < 1e-6);
});

test('pack round-trips typed arrays', async () => {
  const header = { hello: 'world', n: 3 };
  const arrays = { a: new Float32Array([1.5, -2, 3]), b: new Int16Array([1, -2, 3, 4, 5]), c: new Uint8Array([9, 8, 7]), d: new Uint32Array([4000000000]) };
  const bytes = writePack(header, arrays);
  const out = readPack(bytes);
  assert.equal(out.header.hello, 'world');
  assert.deepEqual([...out.arrays.a], [1.5, -2, 3]);
  assert.deepEqual([...out.arrays.b], [1, -2, 3, 4, 5]);
  assert.deepEqual([...out.arrays.c], [9, 8, 7]);
  assert.deepEqual([...out.arrays.d], [4000000000]);
  const z = zlib.deflateSync(bytes);
  const back = await inflate(new Uint8Array(z));
  assert.equal(back.length, bytes.length);
  // unaligned view still reads
  const shifted = new Uint8Array(bytes.length + 3); shifted.set(bytes, 3);
  assert.deepEqual([...readPack(shifted.subarray(3)).arrays.b], [1, -2, 3, 4, 5]);
});
