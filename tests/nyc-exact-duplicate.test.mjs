import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {readPack} from '../src/data/pack.js';
import {BakedTiles,uniqueBakedSlots} from '../src/data/bakedtiles.js';
const pack=readPack(fs.readFileSync(new URL('../data/nyc.pack',import.meta.url)));
test('actual baked NYC removes only 29 identical packed solids, retaining source IDs and real adjacent geometry',()=>{
 const b=new BakedTiles(pack),ids=[...b.bTiles.values()].flatMap(list=>uniqueBakedSlots(b.a,b.vStart,b.keys,list));
 assert.equal(pack.arrays.b_n.length,188184);assert.equal(ids.length,188155);
 const [tileKey,rawIds]=[...b.bTiles].find(([,list])=>list.includes(33011));const [,x,y]=tileKey.split('/').map(Number);
 const tile=b.get(x,y,pack.header.origin);assert.ok(tile.stats.exactSourceDuplicates>=1);assert.equal(tile.keys.filter(k=>k===b.keyOfId(33011)).length,1);assert.equal(b.uniqueTiles.size,1);
 assert.equal(b.keys.length,188184);assert.equal(b.keyOfId(33009),b.keyOfId(33011));
 assert.ok(ids.includes(33009));assert.ok(!ids.includes(33011));
 assert.ok(ids.includes(50346));assert.ok(ids.includes(50467)); // distinct geometry shares rounded save key.
 assert.equal(b.keyOfId(50346),b.keyOfId(50467));
 assert.ok(ids.includes(50486));assert.ok(!ids.includes(50403)); // mapped color wins over unknown.
 assert.equal(b.keyOfId(50486),b.keyOfId(50403));
});
test('same rounded key: keep annex/overlap/different ring; remove rotated exact ring, preserve source color',()=>{
 const ring=[[0,0],[100,0],[100,100],[0,100]],rot=[[100,100],[100,0],[0,0],[0,100]],annex=[[0,0],[100,0],[125,100],[0,100]],overlap=[[0,0],[90,0],[90,100],[0,100]];
 const a={b_anchor:[],b_v:[],b_col:[0,123,0,0,0]},start=[0];
 for(const poly of [ring,rot,annex,overlap,ring]){a.b_anchor.push(50,50);let p=[50,50];for(const q of poly){a.b_v.push(q[0]-p[0],q[1]-p[1]);p=q;}start.push(start.at(-1)+poly.length);}
 assert.deepEqual(uniqueBakedSlots(a,start,['same','same','same','same','part at another height'],[0,1,2,3,4]),[1,2,3,4]);
});
