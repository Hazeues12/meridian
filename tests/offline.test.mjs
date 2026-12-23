import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {deflateSync} from 'node:zlib';
import {createHash,webcrypto} from 'node:crypto';
const hash=s=>createHash('sha256').update(s).digest('hex');
const hashes=(files,value)=>Object.fromEntries(files.map(f=>[f,hash(value)]));
import {inlineStarterTile,setInlineStarterMap} from '../src/data/starter-map.js';

test('offline worker saves a complete release, handles reload, and ignores other sites',async()=>{
 const root='https://example.test/meridian/';
 const files=['index.html','data/world.pack.z','data/nyc.pack.z','data/starter-map/vector/14/1/2.pbf'];
 const cacheNames=new Map(),events={};let network=true,failInstall=false,downloaded=[];
 const net=async req=>{assert.ok(network,'unexpected network access');if(req instanceof Request){if(failInstall)throw Error('disconnected');downloaded.push(req.url);return new Response('saved');}return new Response('live');};
 const caches={open:async k=>{
   const store=cacheNames.get(k)??new Map();cacheNames.set(k,store);
   return {addAll:async list=>{if(failInstall) throw Error('disconnected'); for(const req of list){downloaded.push(req.url);store.set(req.url,'saved');}},match:async key=>store.has(key)?new Response(store.get(key)):undefined,put:async(key,response)=>store.set(key,await response.text())};
 },keys:async()=>[...cacheNames.keys()],delete:async key=>cacheNames.delete(key)};
 const self={navigator:{get onLine(){return network;}},registration:{scope:root},addEventListener:(key,fn)=>{events[key]=fn;},clients:{claim:async()=>{}},skipWaiting:async()=>{}};
 const text=readFileSync(new URL('../src/offline/sw.template.js',import.meta.url),'utf8').replace('__OFFLINE_RELEASE__','"test"').replace('__OFFLINE_FILES__',JSON.stringify(files)).replace('__OFFLINE_CORE__',JSON.stringify(files.slice(0,2))).replace('__OFFLINE_HASHES__',JSON.stringify(hashes(files,'saved')));
 runInNewContext(text,{self,caches,URL,Request,AbortSignal,crypto:webcrypto,fetch:net});
 const run=(type,extra={})=>{let output;events[type]({...extra,waitUntil:p=>{output=p;},respondWith:p=>{output=p;}});return output;};
 failInstall=true;
 await assert.rejects(run('install'));
 assert.equal(cacheNames.size,0);
 failInstall=false;await run('install');
 await caches.open('meridian-shell-/meridian/:old');
 await caches.open('meridian-world-v1-vector');
 await run('activate');
 assert.deepEqual(await caches.keys(),['meridian-shell-/meridian/:test','meridian-world-v1-vector']);
 network=false;
 const req=(u,mode='cors',method='GET')=>({request:{url:u,mode,method,headers:new Headers()}});
 assert.equal(await (await run('fetch',req(root+'?touch=1','navigate'))).text(),'saved');
 network=true;assert.equal(await (await run('fetch',req(root+'?perf=1','navigate'))).text(),'live');
 network=false;assert.equal(await (await run('fetch',req(root+'?perf=1','navigate'))).text(),'saved');
 for(const f of files) assert.equal(await (await run('fetch',req(root+f))).text(),'saved');
 assert.equal(run('fetch',req('https://another.test/tiles')),undefined);
 assert.equal(run('fetch',req(root+'data/private.json')),undefined);
 assert.equal(run('fetch',req(root+'index.html','cors','POST')),undefined);
 let report;
 await run('message',{data:'meridian-offline-status',ports:[{postMessage:r=>{report=r;}}]});
 assert.equal(report.ready,true);
 assert.equal(report.files,files.length);
 // Simulate partial browser eviction. Failed repair must keep remaining good files.
 const shell=cacheNames.get('meridian-shell-/meridian/:test');
 shell.delete(root+files[1]);downloaded=[];
 await run('message',{data:'meridian-offline-status',ports:[{postMessage:r=>{report=r;}}]});
 assert.equal(report.ready,false);assert.equal(report.missing,1);
 failInstall=true;
 await run('message',{data:'meridian-offline-prepare',ports:[{postMessage:r=>{report=r;}}]});
 assert.equal(report.ready,false);assert.equal(shell.size,files.length-1);
 failInstall=false;network=true;
 await run('message',{data:'meridian-offline-prepare',ports:[{postMessage:r=>{report=r;}}]});
 assert.equal(report.ready,true);assert.deepEqual(downloaded,[root+files[1]]);assert.equal(shell.size,files.length);
});

test('Claude-compatible inline tile works without fetch or a worker',async()=>{
 const bytes=Buffer.from([1,8,9,5]);setInlineStarterMap({'vector/14/1/2':deflateSync(bytes).toString('base64')});
 try {assert.equal(await inlineStarterTile('vector',14,9,9),null);assert.deepEqual(Buffer.from(await (await inlineStarterTile('vector',14,1,2)).arrayBuffer()),bytes);}
 finally {setInlineStarterMap(null);}
});

test('save area selects bounded local detail and handles the date line',async()=>{
 const {areaTiles}=await import('../src/offline/area.js');
 for(const [lat,lon] of [[35.68,139.76],[-1.29,36.82],[0,179.999],[0,-180]]){
  const list=areaTiles(lat,lon);
  const detailed=list.filter(t=>t.kind==='vector'&&t.z===14);
  assert.equal(detailed.length,9);
  assert.ok(list.length<=35);
  assert.ok(list.every(t=>t.x>=0&&t.y>=0&&t.x<2**t.z&&t.y<2**t.z));
 }
 assert.throws(()=>areaTiles(90,0));
});

test('area save keeps cached road tiles and fetches elevation during a map provider outage',async()=>{
 const {saveAreaTiles}=await import('../src/offline/area.js');
 const {CACHE_PREFIX,SAVED_MAP_AREAS,worldTileKey}=await import('../src/data/world-tile-cache.js');
 const base='https://example.test/meridian/', stores=new Map();
 const storage={open:async n=>{
   const m=stores.get(n)??new Map();stores.set(n,m);
   return { keys:async()=>[...m.keys()].map(url=>({url})),match:async key=>m.get(key)?.clone(),put:async (k,r)=>m.set(k,r) };
 }};
 const cached=worldTileKey('vector',14,1,2,base);
 await (await storage.open(CACHE_PREFIX+'vector')).put(cached,new Response('recent road'));
 const list=[{kind:'vector',z:14,x:1,y:2},{kind:'vector',z:14,x:1,y:3},{kind:'terrain',z:12,x:0,y:0}];
 const result=await saveAreaTiles(list,base,{storage,starter:async()=>null,request:async url=>url.includes('openfreemap')?new Response(null,{status:503}):new Response('elevation')});
 assert.deepEqual(result,{tiles:3,missing:1});
 const saved=await storage.open(SAVED_MAP_AREAS);
 assert.equal(await (await saved.match(cached)).text(),'recent road');
 assert.equal(await (await saved.match(worldTileKey('terrain',12,0,0,base))).text(),'elevation');
});

test('saving an area pins actually cached extra buildings separately for offline revisit',async()=>{
 const {pinLoadedAreaBuildings}=await import('../src/offline/area.js');
 const {CACHE_PREFIX,SAVED_BUILDING_AREAS,worldTile,worldTileKey}=await import('../src/data/world-tile-cache.js');
 const base='https://example.test/meridian/', stores=new Map();
 const storage={open:async n=>{
   const m=stores.get(n)??new Map();stores.set(n,m);
   return {keys:async()=>[...m.keys()].map(url=>({url})),match:async k=>m.get(k)?.clone(),put:async(k,r)=>m.set(k,r)};
 }};
 const key=worldTileKey('building',14,5500,6800,base);
 await (await storage.open(CACHE_PREFIX+'building')).put(key,new Response('recorded footprints'));
 const selection=[{kind:'vector',z:14,x:5500,y:6800},{kind:'vector',z:14,x:5500,y:6801},{kind:'terrain',z:12,x:1375,y:1700}];
 assert.equal(await pinLoadedAreaBuildings(selection,base,storage),1);
 stores.delete(CACHE_PREFIX+'building');
 assert.equal(stores.get(SAVED_BUILDING_AREAS).size,1);
 assert.equal(await (await worldTile('building',14,5500,6800,base,()=>{throw Error('offline')},{storage})).text(),'recorded footprints');
 assert.equal(await pinLoadedAreaBuildings(selection,base,storage),1);
});

test('pinned map count and clear respect game URL scope and preserve shell and recent tiles',async()=>{
 const {savedAreaStatus,clearSavedAreas}=await import('../src/offline/area.js');
 const {CACHE_PREFIX,SAVED_MAP_AREAS,SAVED_BUILDING_AREAS,worldTileKey}=await import('../src/data/world-tile-cache.js');
 const base='https://example.test/meridian/',other='https://example.test/other/',stores=new Map();
 const storage={open:async n=>{const m=stores.get(n)??new Map();stores.set(n,m);return {
  keys:async()=>[...m.keys()].map(url=>({url})),put:async(k,r)=>m.set(k,r),delete:async k=>m.delete(k.url??k)};}};
 const own=worldTileKey('vector',14,1,2,base),foreign=worldTileKey('vector',14,1,2,other),build=worldTileKey('building',14,1,2,base);
 await(await storage.open(SAVED_MAP_AREAS)).put(own,new Response('road'));
 await(await storage.open(SAVED_MAP_AREAS)).put(foreign,new Response('foreign'));
 await(await storage.open(SAVED_BUILDING_AREAS)).put(build,new Response('building'));
 await(await storage.open(CACHE_PREFIX+'vector')).put(own,new Response('recent'));
 await(await storage.open('meridian-shell')).put(base,new Response('game'));
 assert.deepEqual(await savedAreaStatus(base,storage),{tiles:1,buildings:1,limit:120});
 assert.deepEqual(await clearSavedAreas(base,storage),{tiles:0,buildings:0,limit:120});
 assert.equal(stores.get(SAVED_MAP_AREAS).has(foreign),true);
 assert.equal(stores.get(CACHE_PREFIX+'vector').has(own),true);
 assert.equal(stores.get('meridian-shell').has(base),true);
});

test('automatic core install does not download whole world packs and remains separate from explicit full install',async()=>{
 const root='https://example.test/meridian/',files=['index.html','engine.js','world.pack.z','nyc.pack.z','street/one.bin'],core=files.slice(0,3);
 const events={},stores=new Map(),requests=[],modes=[];
 const self={location:{href:root+'sw.js?core=1'},navigator:{onLine:true},registration:{scope:root},addEventListener:(k,f)=>events[k]=f,skipWaiting:async()=>{},clients:{claim:async()=>{}}};
 const caches={open:async k=>{let m=stores.get(k);if(!m)stores.set(k,m=new Map());return {addAll:async req=>{for(const r of req){requests.push(r.url);m.set(r.url,'ready');}},match:async url=>m.has(url)?new Response(m.get(url)):undefined,put:async(url,response)=>m.set(url,await response.text())};},keys:async()=>[...stores.keys()],delete:async k=>stores.delete(k)};
 const text=readFileSync(new URL('../src/offline/sw.template.js',import.meta.url),'utf8').replace('__OFFLINE_RELEASE__','"v"').replace('__OFFLINE_FILES__',JSON.stringify(files)).replace('__OFFLINE_CORE__',JSON.stringify(core)).replace('__OFFLINE_HASHES__',JSON.stringify(hashes(files,'ready')));
 runInNewContext(text,{self,caches,URL,Request,AbortSignal,crypto:webcrypto,fetch:async req=>{requests.push(req.url);modes.push(req.cache);return new Response(req.url.endsWith('engine.js')&&req.cache==='force-cache'?'stale engine':'ready');}});
 const run=(type,extra={})=>{let result;events[type]({...extra,waitUntil:p=>result=p,respondWith:p=>result=p});return result;};
 await run('install');assert.deepEqual(requests,[...core.map(n=>root+n),root+'engine.js']);assert.deepEqual(modes,['reload','force-cache','force-cache','reload']);assert.deepEqual([...stores.keys()],['meridian-shell-/meridian/:v:core']);
 let status;await run('message',{data:'meridian-offline-status',ports:[{postMessage:v=>status=v}]});assert.equal(status.core,true);assert.equal(status.ready,false);assert.equal(status.missing,2);
});

test('offline upgrade reuses only matching bytes, detects changed stable paths, and preserves the old pack on failure',async()=>{
 const root='https://example.test/meridian/',prefix='meridian-shell-/meridian/:', old=prefix+'legacy',current=prefix+'next', foreign='meridian-shell-/other/:old';
 const files=['index.html','engine.new.js','data/world.pack.z','data/nyc.pack.z','tex/stable.jpg','street/corrupt.bin','street/new.bin'];
 const bodies=Object.fromEntries(files.map(f=>[f,'new:'+f]));bodies['data/world.pack.z']='same world';bodies['tex/stable.jpg']='same texture';
 const stores=new Map([[old,new Map([[root+'index.html','old shell'],[root+'data/world.pack.z','same world'],[root+'data/nyc.pack.z','old nyc'],[root+'tex/stable.jpg','same texture'],[root+'street/corrupt.bin','wrong bytes']])],[foreign,new Map([[root+'street/new.bin',bodies['street/new.bin']]])]]);
 const events={},requests=[];let fail=true;let promoted=0;
 const caches={open:async k=>{let m=stores.get(k);if(!m)stores.set(k,m=new Map());return {match:async u=>m.has(u)?new Response(m.get(u)):undefined,put:async(u,r)=>m.set(u,await r.text())};},keys:async()=>[...stores.keys()],delete:async k=>stores.delete(k)};
 const self={location:{href:root+'sw.js'},navigator:{onLine:true},registration:{scope:root},addEventListener:(k,f)=>events[k]=f,skipWaiting:async()=>{promoted++;},clients:{claim:async()=>{}}};
 const text=readFileSync(new URL('../src/offline/sw.template.js',import.meta.url),'utf8').replace('__OFFLINE_RELEASE__','"next"').replace('__OFFLINE_FILES__',JSON.stringify(files)).replace('__OFFLINE_CORE__',JSON.stringify(files.slice(0,3))).replace('__OFFLINE_HASHES__',JSON.stringify(Object.fromEntries(files.map(f=>[f,hash(bodies[f])]))));
 runInNewContext(text,{self,caches,URL,Request,AbortSignal,crypto:webcrypto,fetch:async req=>{requests.push(req.url);const f=req.url.slice(root.length);return new Response(fail&&f==='street/new.bin'?'stale server response':bodies[f]);}});
 const run=(type,extra={})=>{let result;events[type]({...extra,waitUntil:p=>result=p,respondWith:p=>result=p});return result;};
 await assert.rejects(run('install'),/changed during download/);
 assert.equal(promoted,0);assert.ok(stores.has(old));assert.ok(!stores.has(current));assert.ok(stores.has(foreign));
 fail=false;requests.length=0;await run('install');
 assert.equal(promoted,1);assert.ok(stores.has(old),'old pack survives until activation');
 assert.deepEqual(requests.map(u=>u.slice(root.length)).sort(),['index.html','engine.new.js','data/nyc.pack.z','street/corrupt.bin','street/new.bin'].sort());
 for(const f of files)assert.equal(stores.get(current).get(root+f),bodies[f]);
 await run('activate');assert.ok(!stores.has(old));assert.ok(stores.has(foreign));
});
