import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { worldTile, worldTileKey } from '../src/data/world-tile-cache.js';
const base='https://example.test/meridian/';
test('detail from any continent can be reused after a provider failure', async () => {
 const folders=new Map();
 const storage={open:async name=>{
   const entries=folders.get(name)??new Map(); folders.set(name,entries);
   return {match:async k=>entries.get(k)?.clone(),put:async(k,v)=>entries.set(k,v),keys:async()=>[...entries.keys()],delete:async k=>entries.delete(k)};
 }};
 const key=(x)=>worldTileKey('vector',14,x,6412,base);
 const wait=async fn=>{for(let i=0;i<100;i++){if(fn())return;await new Promise(r=>setImmediate(r));}assert.fail('cache write not observed');};
 assert.equal(worldTileKey('vector',14,1,2,'file:///meridian.html'),null);
 assert.match(key(14550),/meridian\/__meridian_tiles__/);
 const tile=(x,network)=>worldTile('vector',14,x,6412,base,network,{storage,keep:2,maxBytes:8});
 const first=await tile(14550,()=>new Response('Tokyo'));
 assert.equal(await first.text(),'Tokyo');
 const map=()=>folders.get('meridian-world-v1-vector');
 await wait(()=>map().has(key(14550)));
 assert.equal(await (await tile(14550,()=>{throw Error('offline')})).text(),'Tokyo');
 await tile(8200,()=>new Response('London'));
 await wait(()=>map().has(key(8200)));
 await tile(13300,()=>new Response('Sydney'));
 await wait(()=>map().has(key(13300))&&!map().has(key(14550)));
 assert.equal(map().size,2);
});
test('bundled Natural Earth map contains worldwide lakes and rivers',()=>{
 const d=JSON.parse(readFileSync(new URL('../src/data/world-hydro.json',import.meta.url)));
 for(const layer of [d.lakes,d.rivers]){
  assert.ok(layer.length>=10);
  for(const [left,right] of [[-150,-40],[-20,45],[60,150]])
    assert.ok(layer.some(line=>line.some(([x,y])=>x>left&&x<right&&Math.abs(y)<85)));
 }
});
