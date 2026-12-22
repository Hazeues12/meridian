import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TileClient } from '../src/data/tileclient.js';

test('stuck tile expires and clears its slot before returning verified fallback',async()=>{
 const c=new TileClient(0,{timeout:12});
 const worker={postMessage(){},terminate(){}};
 c.workers.push(worker);
 c.getInline=async()=>({channel:'saved'});
 const p=c.get(1,2,14,{lat:0,lon:0});
 assert.equal(c.pending.size,1);
 assert.deepEqual(await p,{channel:'saved'});
 assert.equal(c.pending.size,0);
 c._settle(1,null,{channel:'stale'});
});
test('dead workers leave the pool immediately; future requests still use the saved tiles',async()=>{
 const c=new TileClient(0,{timeout:1000});
 let stopped=0;
 const w={postMessage(){throw Error('dead');},terminate(){stopped++;}};
 c.workers.push(w);c.getInline=async()=>({channel:'saved'});
 assert.deepEqual(await c.get(1,2,14,{lat:0,lon:0}),{channel:'saved'});
 assert.deepEqual(await c.get(1,2,14,{lat:0,lon:0}),{channel:'saved'});
 assert.equal(c.pending.size,0);
 assert.equal(stopped,1);
});
test('hosted backup decodes a real shipped city tile without a map worker',async t=>{
 globalThis.document={baseURI:'https://example.test/meridian/'};
 globalThis.__STARTER_MAP_KEYS__={'vector/14/3413/6218':true};
 t.after(()=>{delete globalThis.document;delete globalThis.__STARTER_MAP_KEYS__;});
 t.mock.method(globalThis,'fetch',async()=>new Response(fs.readFileSync(new URL('./fixtures/14_3413_6218.pbf',import.meta.url))));
 const c=new TileClient(0);
 assert.ok(c.ok);
 const p=await c.get(3413,6218,14,{lat:39.7392,lon:-104.9903});
 assert.ok(p.stats.buildings>1000);
});

test('fast travel drops old workers and does not retry cancelled roads in the old city',async()=>{
 const c=new TileClient(0,{timeout:1000});let terminated=0,retries=0;
 c.workers.push({postMessage(){},terminate(){terminated++;}});
 c.getInline=async()=>{retries++;return {saved:true}};
 const old=c.get(1,2,14,{lat:0,lon:0});
 c.recenter();await assert.rejects(old,/Map frame changed/);
 assert.equal(terminated,1);assert.equal(retries,0);assert.equal(c.pending.size,0);
 assert.deepEqual(await c.get(10,20,14,{lat:35,lon:139}),{saved:true});
});
