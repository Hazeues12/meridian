import test from 'node:test';
import assert from 'node:assert/strict';
import corridors from '../src/data/rural-corridors.json' with { type: 'json' };
import manifest from '../data/starter-map/manifest.json' with { type: 'json' };
import { readCorridor } from '../tools/check-rural-roads.mjs';
import { auditCorridor } from '../tools/road-corridor.mjs';

for (const c of corridors) test('bundled highway connects to a local street: ' + c.name, () => {
  for (const key of c.tiles) {
    assert.ok(manifest.entries.includes('vector/14/' + key));
    const [x,y]=key.split('/').map(Number);
    for(const z of [12,9]) assert.ok(manifest.entries.includes(['terrain',z,x>>(14-z),y>>(14-z)].join('/')));
  }
  const r = readCorridor(c);
  assert.equal(r.status, 'connected', JSON.stringify(r));
  assert.ok(r.tileCount >= 3);
  assert.ok(r.meters > 3500 && r.meters < 9000);
  assert.ok(r.startOffset < 60 && r.endOffset < 30);
  assert.ok(r.roadElevation[0] > 100 && r.roadElevation[1] > r.roadElevation[0]);
  assert.ok(r.maxJoinStep < 0.1, JSON.stringify(r));
  assert.ok(r.startClass <= 3 && r.endClass >= 4);
});

test('missing map coverage is not reported as a connected corridor', () => {
  const origin = { lat: 38, lon: -106 };
  assert.equal(auditCorridor([], { origin, highway: [38,-106], town: [38.1,-106.1] }).status, 'endpoint not mapped');
});
