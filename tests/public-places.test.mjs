import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {decodeTile} from '../src/data/tiledecode.js';import {publicPlace,publicPlaceMatches,nearPublicPlaces,selectPublicPlaces,createPublicPlaceSearch,placeShard,publicPlaceShards} from '../src/data/public-places.js';import {decodePublicTile} from '../tools/bake-public-places.mjs';
test('public wayfinding keeps local language and filters ordinary businesses and unnamed places',()=>{
 assert.equal(publicPlace({class:'restaurant',name:'Real restaurant'}),null);assert.equal(publicPlace({class:'library',subclass:'books',name:'Book store'}),null);
 const p=publicPlace({class:'museum',subclass:'museum',name:'東京国立博物館','name:en':'Tokyo National Museum'});
 assert.equal(p.nativeName,'東京国立博物館');assert.equal(p.name,'Tokyo National Museum');assert.ok(publicPlaceMatches('東京',p));assert.ok(publicPlaceMatches('national museum',p));
 const station=publicPlace({class:'railway',subclass:'station',name:'東京','name:en':'Tōkyō'});assert.ok(publicPlaceMatches('Tokyo Station',station));assert.ok(publicPlaceMatches('東京駅',station));
});
test('named public destinations come from the original MVT, not invented addresses',()=>{
 const b=fs.readFileSync(new URL('./fixtures/14_4823_6160.pbf',import.meta.url)),t=decodeTile(b,4823,6160,14,{lat:40.758,lon:-73.9855}),rows=decodePublicTile(b,4823,6160);
 assert.ok(t.pois.length>20&&t.pois.length<=240);assert.ok(rows.length>20);
 assert.ok(t.pois.some(p=>p.kind==='Rail station'||p.kind==='Museum'));
 assert.ok(t.pois.every(p=>Number.isFinite(p.lat)&&Number.isFinite(p.x)));
 const n=nearPublicPlaces([{tile:t}],t.pois[0].x,t.pois[0].z,100,5);
 assert.equal(n[0].d,0);
});
test('bounded sharded public search matches native scripts and does not fetch an entire global index',async()=>{
 const data=[{name:'Tokyo National Museum',nativeName:'東京国立博物館',kind:'Museum',lat:35.7,lon:139.7}],calls=[];
 assert.ok(publicPlaceShards(data[0]).includes(placeShard('東京')));
 const search=createPublicPlaceSearch('https://example.test/',async url=>{calls.push(String(url));return {ok:true,json:async()=>data};});
 assert.deepEqual(await search('東京'),data);assert.deepEqual(await search('東京国立'),data);assert.equal(calls.length,1);assert.ok(calls[0].endsWith('/data/public-places-v1/'+placeShard('東京')+'.json'));
});
