import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { decodeTile } from '../src/data/tiledecode.js';
import { BuildingIndex } from '../src/sim/buildings.js';
import { Frame } from '../src/core/geo.js';
import { tileBounds } from '../src/core/tiles.js';

const fx = (x, y) => fs.readFileSync(new URL(`./fixtures/14_${x}_${y}.pbf`, import.meta.url));
const TILES = { manhattan: [4823, 6160, 40.758, -73.9855], chicago: [4203, 6089, 41.8817, -87.6278], phoenix: [3091, 6575, 33.4484, -112.074], denver: [3413, 6218, 39.7392, -104.9903], boise: [2903, 5981, 43.615, -116.2023], miami: [4542, 6977, 25.7743, -80.1937] };
const dec = (k, origin) => { const [x, y, lat, lon] = TILES[k]; return decodeTile(fx(x, y), x, y, 14, origin || { lat, lon }); };

test('real downtown tiles in six states all decode to buildings, roads and place names', () => {
  for (const k of Object.keys(TILES)) {
    const t = dec(k);
    assert.ok(t.stats.buildings > 500, `${k}: ${t.stats.buildings} buildings`);
    assert.ok(t.stats.roads > 200, `${k}: ${t.stats.roads} roads`);
    assert.ok(t.places.length > 0, `${k}: no place names`);
    assert.equal(t.keys.length, t.stats.buildings);
  }
});

test('every building in a tile has its centre inside that tile (neighbours never duplicate)', () => {
  const [x, y, lat, lon] = TILES.chicago, t = dec('chicago'), f = new Frame(lat, lon), B = tileBounds(x, y, 14);
  for (let i = 0; i < t.stats.buildings; i++) {
    const ll = f.toLL(t.arrays.b_anchor[2 * i] / 10, t.arrays.b_anchor[2 * i + 1] / 10);
    assert.ok(ll.lon > B.west - 0.002 && ll.lon < B.east + 0.002 && ll.lat < B.north + 0.002 && ll.lat > B.south - 0.002, `building ${i} at ${ll.lat},${ll.lon}`);
  }
});

test('real skyscrapers keep their real heights once indexed', () => {
  const tall = (k) => { const ix = new BuildingIndex(); ix.addBlock(dec(k).arrays); let m = 0; for (let i = 0; i < ix.count; i++) m = Math.max(m, ix.top[i]); return m; };
  assert.ok(tall('manhattan') > 400, 'One World Trade Center tile'); // 541 m
  assert.ok(tall('chicago') > 200, 'Chicago Loop');
  assert.ok(tall('denver') > 50, 'Civic Center, Denver (the tallest towers are one tile north)');
});

test('decoding in a far-away frame still gives finite coordinates (a frame up to 120 km away is normal)', () => {
  const [, , lat, lon] = TILES.boise, t = dec('boise', { lat: lat + 1, lon: lon - 1.2 });
  for (const a of [t.arrays.b_anchor, t.arrays.r_v, t.arrays.w_v, t.arrays.p_v]) for (const v of a) assert.ok(Number.isFinite(v));
  const ix = new BuildingIndex(); ix.addBlock(t.arrays);
  assert.ok(ix.count > 500);
});

test('an empty tile (open ocean, no data) decodes to empty arrays, not an error', () => {
  for (const b of [new Uint8Array(0), null, undefined]) {
    const t = decodeTile(b, 100, 100, 14, { lat: 0, lon: 0 });
    assert.equal(t.stats.buildings, 0); assert.equal(t.arrays.r_vstart.length, 1); assert.equal(t.places.length, 0);
  }
});

test('building keys are stable location strings and survive a frame change', () => {
  const a = dec('miami'), b = dec('miami', { lat: 26.3, lon: -80.6 });
  assert.deepEqual(a.keys.slice(0, 50), b.keys.slice(0, 50));
  assert.match(a.keys[0], /^-?\d+\.\d{5},-?\d+\.\d{5},\d+,\d+$/);
  assert.ok(new Set(a.keys).size > a.keys.length * 0.98, 'keys are nearly all unique');
});
