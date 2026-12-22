import test from 'node:test';
import assert from 'node:assert/strict';
import {estimateTraffic,neighborhoodVehicleLimit,laneOffset,roadHalfWidth} from '../src/data/world-traffic.js';
import {GBTraffic} from '../src/data/gb-traffic.js';
import {Frame} from '../src/core/geo.js';
import {Traffic} from '../src/sim/traffic.js';
import {mergeRoads} from '../src/world/stream.js';
import {mulberry32} from '../src/core/rng.js';
import {CrowdBudget} from '../src/data/crowd-budget.js';
import {readFileSync} from 'node:fs';

test('census-based traffic is denser in downtowns, respects classes, mapped lanes and rough surfaces',()=>{
 assert.ok(estimateTraffic(5,{density:18000}).aadt>10*estimateTraffic(5,{density:10}).aadt);
 assert.ok(estimateTraffic(1,{density:10}).aadt>estimateTraffic(5,{density:18000}).aadt);
 assert.ok(estimateTraffic(2,{density:3000,lanes:4}).aadt>estimateTraffic(2,{density:3000,lanes:2}).aadt);
 assert.ok(estimateTraffic(4,{density:3000,surface:2}).aadt<estimateTraffic(4,{density:3000}).aadt);
 assert.equal(estimateTraffic(9,{density:30000}).aadt,0);
 assert.ok(neighborhoodVehicleLimit(20,0)<40);
 assert.ok(neighborhoodVehicleLimit(20,140)>140);
});
test('mapped lanes preserved, one-way single lane centered, multilane offsets lie on road',()=>{
 const arrays={r_class:[1],r_flag:[0],r_dir:[1],r_vstart:[0,2],r_v:[0,0,500,0],r_lanes:[3],r_surface:[2],r_form:[1]};
 const r=mergeRoads([{tile:{arrays},b:{x0:0,z0:0,x1:500,z1:500}}],()=>null);
 assert.equal(r.arrays.r_lanes[0],3);assert.equal(r.arrays.r_surface[0],2);
 assert.equal(laneOffset(1,1,3,true,0),0);
 for(const one of [true,false])for(const n of [2,3,4,6,8])for(let i=0;i<n;i++)
  assert.ok(Math.abs(laneOffset(1,n,1,one,i))<roadHalfWidth(1,n,1,one));
 assert.notEqual(laneOffset(1,4,1,true,0),laneOffset(1,4,1,true,1));
});
test('official DfT record matches only its actual numbered road and preserves estimate elsewhere',()=>{
 const src=JSON.parse(readFileSync(new URL('../src/data/local/gb-traffic.json',import.meta.url)));
 assert.equal(src.year,2025);assert.ok(src.rows.length>=1000);
 const row=src.rows.find(r=>r[7]&&r[3]>10000),f=new Frame(row[0],row[1]);
 const T=new Traffic({r_class:[2,2,2],r_vstart:[0,2,4,6],r_v:[-100,0,100,0,-100,55,100,55,0,-80,0,80]}, {roadNames:[row[2],row[2],'Different Road']});
 T.flow=Float32Array.from([2000,0,2000,0,2000,0]);T.trucks=new Float32Array(6);T.busShare=new Float32Array(6);T.measured=new Uint8Array(6);
 const data=new GBTraffic({rows:[row]}).apply(T,f);
 assert.equal(data.matched,1);assert.equal(T.flow[0],row[3]);assert.equal(T.flow[2],2000);assert.equal(T.flow[4],2000);assert.equal(T.measured[0],2);
});
test('the worldwide simulation chooses length-weighted lanes and lowers car density after dark',()=>{
 const t=new Traffic({r_class:[2,5],r_vstart:[0,2,4],r_v:[-300,100,300,100,-10,60,20,60]}, {rng:mulberry32(1),maxCars:220,maxPeds:0});
 t.flow=Float32Array.from([18000,0,18000,0]);
 t._candidates(0,0);let long=0;
 for(let i=0;i<100;i++)if(t._sampleCar()===0)long++;
 assert.ok(long>=85,long);
 const day=t.carTarget;t.hour=3;t.cand.t=-1e9;t._candidates(0,0);
 assert.ok(t.carTarget<day/3);
});
test('vehicle representation expands with frame headroom and returns to recovery limits',()=>{
 const b=new CrowdBudget({mobile:true});assert.equal(b.carTarget,90);
 for(let i=0;i<1200;i++)b.update(1/60);
 assert.equal(b.carTarget,120);assert.equal(b.target,180);
 for(let i=0;i<300;i++)b.update(1/15);
 assert.equal(b.carTarget,90);
 const light=new CrowdBudget({mobile:true,light:true});for(let i=0;i<1200;i++)light.update(1/60);
 assert.equal(light.carTarget,70);assert.equal(light.target,90);
});

import {decodeTile} from '../src/data/tiledecode.js';
import {lon2tx,lat2ty} from '../src/core/tiles.js';
import {existsSync} from 'node:fs';
test('bundled official UK counts find real numbered London roads, not just synthetic test lines',()=>{
 const lat=51.5074,lon=-.1278,cx=lon2tx(lon,14),cy=lat2ty(lat,14),recs=[];
 for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
  const x=cx+dx,y=cy+dy,f=new URL(`../data/starter-map/vector/14/${x}/${y}.pbf`,import.meta.url);
  if(existsSync(f))recs.push({tile:decodeTile(readFileSync(f),x,y,14,{lat,lon})});
 }
 const {arrays,roadNames}=mergeRoads(recs,()=>null),T=new Traffic(arrays,{roadNames});
 T.flow=new Float32Array(T.rv.length/2);T.trucks=new Float32Array(T.rv.length/2);T.busShare=new Float32Array(T.rv.length/2);T.measured=new Uint8Array(T.rv.length/2);
 const data=new GBTraffic().apply(T,new Frame(lat,lon));
 assert.ok(data.matched>=10&&data.counted>0,JSON.stringify(data));
 for(let v=0;v<T.measured.length;v++)if(T.measured[v])assert.match(T.names[T.segPoly[v]],/\b[MAB]\d+/);
});
