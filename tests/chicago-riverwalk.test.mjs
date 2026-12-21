import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PNG} from 'pngjs';
import {Group} from 'three';
import {ElevationStream,decodeTerrarium} from '../src/world/elevation.js';
import {riverwalkPaths,riverwalkFloor,ChicagoRiverwalk} from '../src/world/chicago-riverwalk.js';
const t={cls:[9,9,5],foot:[2,2,1],names:['Chicago Riverwalk','Chicago Riverwalk','East Wacker Drive'],flags:[0,0,0],vs:[0,3,5,7],
 rv:[100,36,0,32,-75,39,-75,39,-172,61,-130,35,125,35]};
test('only named public Riverwalk clips join, never neighboring traffic lanes',()=>{
 const p=riverwalkPaths(t,0,0);
 assert.equal(p.length,1);assert.deepEqual(p[0].map(q=>q[0]),[-154,-75,0,100]);
 assert.equal(riverwalkPaths({...t,flags:[1,0,0]},0,0)[0].length,2);
});
test('paving has a supported deck, only one render batch, and cleans up on travel',()=>{
 const o=new ChicagoRiverwalk(new Group());
 o.update(1,{lat:41.88886,lon:-87.62436,alt:181},{toLocal:()=>({x:0,z:0})},t,()=>176);
 assert.equal(o.root.children.length,1);
 assert.ok(o.root.children[0].geometry.attributes.position.count<6000);
 assert.ok(riverwalkFloor(o.rows,0,32,179,178));
 assert.equal(riverwalkFloor(o.rows,0,32,175,174),null);
 assert.equal(riverwalkFloor(o.rows,0,12,179,178),null);
 o.reset();assert.equal(o.root.children.length,0);
});
test('offline Chicago waterfront uses the actual detailed elevation tile',()=>{
 const p='data/starter-map/terrain/12/1051/1522.png',img=PNG.sync.read(readFileSync(p));
 const e=new ElevationStream();e.tiles.set('12/1051/1522',{data:decodeTerrarium(img.data)});
 const m=JSON.parse(readFileSync('data/starter-map/manifest.json'));
 assert.ok(m.entries.includes('terrain/12/1051/1522'));
 const h=e.sample(41.88855,-87.62461);assert.ok(h>174&&h<180,`unexpected Riverwalk height: ${h}`);
});
