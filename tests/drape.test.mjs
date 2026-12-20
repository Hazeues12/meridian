import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { paintPatch, tilesFor, tileXY2LL } from '../src/data/drape.js';
import { Frame } from '../src/core/geo.js';
import { tileBounds } from '../src/core/tiles.js';

// records what would be drawn, and where
function fakeCtx(px) {
  const calls = { fill: 0, stroke: 0, inside: 0, points: 0, styles: new Set(), images: 0 };
  const ctx = {
    globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: '', lineJoin: '',
    save() {}, restore() {}, clip() {}, rect() {}, beginPath() {}, closePath() {}, arc() {},
    moveTo(u, v) { calls.points++; if (u >= 0 && u <= px && v >= 0 && v <= px) calls.inside++; }, lineTo(u, v) { this.moveTo(u, v); },
    fill() { calls.fill++; calls.styles.add(this.fillStyle); }, stroke() { calls.stroke++; calls.styles.add(this.strokeStyle); }, drawImage() { calls.images++; },
    getContext() { return this; },
  };
  return { ctx, calls };
}

test('tilesFor covers a box and wraps across the antimeridian', () => {
  assert.equal(tilesFor(2, { north: 10, south: -10, west: -10, east: 10 }).length, 4);
  const w = tilesFor(3, { north: 1, south: -1, west: 170, east: 190 });
  assert.ok(w.some((t) => t.x === 7) && w.some((t) => t.x === 0));
  const [lon, lat] = tileXY2LL(0, 0, 0, 2048, 2048); assert.ok(Math.abs(lon) < 1e-9 && Math.abs(lat) < 1e-9);
});

test('a real street tile paints roads, buildings and land use inside the patch', () => {
  const files = fs.readdirSync('tests/fixtures').filter((f) => f.endsWith('.pbf'));
  assert.ok(files.length > 0);
  let total = 0;
  for (const f of files) {
    const [z, x, y] = f.replace('.pbf', '').split(/[_-]/).map(Number).filter(Number.isFinite).slice(-3);
    if (!(z >= 10)) continue;
    const B = tileBounds(x, y, z), frame = new Frame((B.north + B.south) / 2, (B.west + B.east) / 2);
    const a = frame.toLocal(B.north, B.west), b = frame.toLocal(B.south, B.east), S = Math.max(b.x - a.x, b.z - a.z);
    const vt = new VectorTile(new PbfReader(fs.readFileSync('tests/fixtures/' + f)));
    const { ctx, calls } = fakeCtx(512);
    const drawn = paintPatch(ctx, [{ vt, z, x, y }], { frame, x0: a.x, z0: a.z, S, px: 512, layer: () => ctx });
    total += drawn;
    if (drawn) assert.ok(calls.inside / calls.points > 0.9, `${f}: geometry lands inside the patch`);
  }
  assert.ok(total > 50, 'fixtures produce map features');
});
