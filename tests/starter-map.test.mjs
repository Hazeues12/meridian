import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import offlineCities from '../src/data/offline-cities.json' with {type:'json'};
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
  assert.deepEqual(manifest.cities,offlineCities.map(c=>c.name));
  for (const {name,lat,lon,radius} of offlineCities) {
    const x=lon2tx(lon,14), y=lat2ty(lat,14);
    const t=decodeTile(fs.readFileSync(new URL(`vector/14/${x}/${y}.pbf`, root)),x,y,14,{lat,lon});
    assert.ok(t.stats.buildings > 20,name+' buildings');
    assert.ok(t.stats.roads > 0,name+' roads');
    for(let dx=-radius;dx<=radius;dx++)for(let dy=-radius;dy<=radius;dy++)
      assert.ok(manifest.entries.includes(`vector/14/${x+dx}/${y+dy}`),name+' detailed tile');
    for(const tz of [12,9])
      assert.ok(manifest.entries.includes(`terrain/${tz}/${lon2tx(lon,tz)}/${lat2ty(lat,tz)}`),name+' elevation');
  }
  assert.equal(bytes,manifest.bytes);
  assert.ok(bytes<=13*1024*1024);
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
test('every bundled street-level tile pairs with fine ground and an overview',()=>{
 const all=new Set(manifest.entries);
 const streets=manifest.entries.filter(k=>k.startsWith('vector/14/'));
 assert.ok(streets.length>=38);
 for(const k of streets){
   const [,,x,y]=k.split('/').map(Number);
   for(const z of [12,9])assert.ok(all.has(`terrain/${z}/${x>>(14-z)}/${y>>(14-z)}`),k);
 }
});
