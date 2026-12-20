import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PNG } from 'pngjs';
import { decodeTile } from '../src/data/tiledecode.js';
import { lon2tx, lat2ty } from '../src/core/tiles.js';
import { fetchStarterMap } from '../src/data/starter-map.js';

const root = new URL('../data/starter-map/', import.meta.url);
const manifest = JSON.parse(fs.readFileSync(new URL('manifest.json', root)));
test('downloaded starter packs decode as real populated tiles and terrain', () => {
  let bytes = 0;
  for (const key of manifest.entries) {
    const [kind,z,x,y] = key.split('/');
    const raw = fs.readFileSync(new URL(key + (kind === 'terrain' ? '.png' : '.pbf'), root));
    bytes += raw.length;
    if (kind === 'terrain') assert.equal(PNG.sync.read(raw).width,256);
    else decodeTile(raw,+x,+y,+z,{lat:40,lon:-90});
  }
  for (const [lat,lon] of [[41.8781,-87.6298],[34.0522,-118.2437]]) {
    const x=lon2tx(lon,14), y=lat2ty(lat,14);
    const t=decodeTile(fs.readFileSync(new URL(`vector/14/${x}/${y}.pbf`, root)),x,y,14,{lat,lon});
    assert.ok(t.stats.buildings > 100);
    assert.ok(t.stats.roads > 0);
  }
  assert.equal(bytes,manifest.bytes);
  assert.ok(bytes<=8*1024*1024);
});
test('uses project-relative assets only for bundled tiles and tolerates missing assets',async t=>{
  globalThis.__STARTER_MAP_KEYS__ = {'vector/14/1/2':true};
  t.after(()=>delete globalThis.__STARTER_MAP_KEYS__);
  const fetchMock=t.mock.method(globalThis,'fetch',async () => new Response('tile'));
  const root='https://example.test/meridian/';
  assert.equal(await fetchStarterMap('vector',14,2,2,root),null);
  assert.equal(await fetchStarterMap('vector',14,1,2,null),null);
  assert.equal(fetchMock.mock.callCount(),0);
  assert.equal(await (await fetchStarterMap('vector',14,1,2,root)).text(),'tile');
  assert.equal(String(fetchMock.mock.calls[0].arguments[0]),root+'data/starter-map/vector/14/1/2.pbf');
  fetchMock.mock.mockImplementation(async () => new Response(null,{status:404}));
  assert.equal(await fetchStarterMap('vector',14,1,2,root),null);
});
