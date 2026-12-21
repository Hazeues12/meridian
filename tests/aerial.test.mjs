import test from 'node:test';
import assert from 'node:assert/strict';
import { inAerialCoverage, aerialZoom, tileCornerLL, tilesFor, AERIAL_URL } from '../src/data/drape.js';

test('aerial photos cover the US and nowhere else', () => {
  const at = (lat, lon) => inAerialCoverage({ north: lat, south: lat, west: lon, east: lon });
  for (const [lat, lon] of [[40.75, -73.98], [25.79, -80.13], [61.2, -149.9], [21.3, -157.86], [18.47, -66.1], [47.6, -122.3]]) assert.ok(at(lat, lon), `${lat},${lon}`);
  for (const [lat, lon] of [[51.5, -0.12], [35.68, 139.7], [19.43, -99.13], [-33.9, 151.2]]) assert.ok(!at(lat, lon), `${lat},${lon}`);
});

test('photo zoom gives about one photo pixel per ground pixel, capped at 64 tiles', () => {
  const B = (lat, d) => ({ north: lat + d, south: lat - d, west: -74 - d, east: -74 + d });
  assert.equal(aerialZoom(B(40.75, 0.004), 1), 17); // ~1 m per pixel at 40.75°N is zoom 17
  assert.ok(aerialZoom(B(40.75, 0.004), 0.1) <= 18);
  for (const d of [0.01, 0.1, 1, 3]) { const z = aerialZoom(B(40, d), (d * 222000) / 512); assert.ok(tilesFor(z, B(40, d)).length <= 64, `d=${d} z=${z}`); }
});

test('tile corners and URLs follow the web-map grid', () => {
  const c = tileCornerLL(1, 1, 1); assert.ok(Math.abs(c.lon) < 1e-9 && Math.abs(c.lat) < 1e-9);
  const t = tilesFor(16, { north: 40.7484, south: 40.7484, west: -73.9857, east: -73.9857 })[0], a = tileCornerLL(16, t.x, t.y), b = tileCornerLL(16, t.x + 1, t.y + 1);
  assert.ok(a.lat >= 40.7484 && b.lat <= 40.7484 && a.lon <= -73.9857 && b.lon >= -73.9857);
  assert.equal(AERIAL_URL(16, t.x, t.y), `https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/16/${t.y}/${t.x}`);
});
