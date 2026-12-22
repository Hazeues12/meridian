import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {crowdCell,crowdCells,crowdBatch,validateCrowdBatch,LiveCrowds,censusDensity} from '../src/data/live-crowds.js';
import {CrowdBudget} from '../src/data/crowd-budget.js';
import {pedestrianWeight,pedestrianNeighborhoodLimit} from '../src/data/crowd-population.js';
const national=JSON.parse(readFileSync(new URL('../src/data/local/census-national.json',import.meta.url)));
const starter=JSON.parse(readFileSync(new URL('../src/data/local/census-starters.json',import.meta.url)));
test('local census grid works across the date line and six continents',()=>{
 for(const [lat,lon] of [[35.68,139.76],[-1.28,36.81],[-23.55,-46.63],[-33.86,151.2],[51.5,-.12],[40.75,-73.98],[70,179.999],[70,-179.999]]){
  const c=crowdCell(lat,lon),cells=crowdCells(lat,lon);
  assert.equal(cells.length,9);assert.equal(new Set(cells.map(r=>r.id)).size,9);
  assert.ok(cells.some(x=>x.id===c.id));
  for(const x of cells)for(const [lon,lat] of x.geometry.coordinates[0])assert.ok(Math.abs(lon)<=180&&Math.abs(lat)<=90);
 }
 assert.equal(crowdCell(89,0),null);
});
test('offline national trends and local source do not invent missing density',()=>{
 assert.ok(Object.keys(national.regions).length>=230);
 assert.ok(national.regions[392].p26>120e6);
 assert.ok(national.regions[404].p26>national.regions[404].p20);
 assert.equal(censusDensity(100,null,{p20:100,p26:120}),120);
 assert.equal(censusDensity(100,{density:0},national.regions[392]),0);
 assert.equal(censusDensity(undefined,null,national.regions[392]),undefined);
 assert.ok(pedestrianWeight(2,20000,12000)>pedestrianWeight(2,20000,2000));
 assert.equal(pedestrianWeight(0,1e6,40000),0);
 const local=new LiveCrowds({seed:starter.rows});
 assert.ok(starter.places.length>=6);
 assert.ok(local.lookup(35.681,139.767)?.density>1000);
 assert.equal(local.lookup(0,-140),null);
});
test('a bounded online query updates only matching cells, and survives offline restart',async()=>{
 let now=1700000000000,store=new Map(),calls=0;
 const storage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
 const fetcher=async(url,opts)=>{
  calls++;assert.equal(url,'https://api.worldpop.org/v3/batch');
  assert.equal(opts.credentials,'omit');
  const b=JSON.parse(opts.body);assert.equal(b.year,2026);assert.equal(b.features.features.length,9);
  return {ok:true,json:async()=>({data_year:2026,features:b.features.features.map(f=>({id:f.id,total_population:7000,area_km2:1}))})};
 };
 const l=new LiveCrowds({storage,fetcher,now:()=>now,year:()=>2026});
 assert.equal(l.want(35.6,139.7),null);
 now+=3000;const p=l.want(35.6,139.7);assert.ok(p);assert.equal(l.want(35.6,139.7),null);
 assert.equal(await p,9);
 assert.equal(l.lookup(35.6,139.7).density,7000);assert.equal(l.version,1);
 const offline=new LiveCrowds({storage,now:()=>now,year:()=>2026,fetcher:()=>{throw Error('should not ask');}});
 assert.equal(offline.lookup(35.6,139.7).density,7000);
 assert.equal(offline.want(35.6,139.7,false),null);assert.equal(calls,1);
});
test('provider error, wrong year and missing data retain fallback and throttle retries',async()=>{
 const cells=crowdCells(35,139);
 assert.throws(()=>validateCrowdBatch({data_year:2025,features:[]},cells,2026));
 assert.throws(()=>validateCrowdBatch({data_year:2026,features:[{id:'invalid',total_population:0,area_km2:1}]},cells,2026));
 assert.throws(()=>validateCrowdBatch({data_year:2026,features:[{id:cells[0].id,total_population:null,area_km2:1}]},cells,2026));
 let now=0,calls=0;
 const l=new LiveCrowds({now:()=>now,year:()=>2026,fetcher:async()=>{calls++;return {ok:false,status:429,headers:{get:()=>120}};}});
 l.want(35,139);now=3000;assert.equal(await l.want(35,139),0);
 now=62000;assert.equal(l.want(35,139),null);assert.equal(calls,1);assert.equal(l.lookup(35,139),null);
 assert.equal(l.version,0);
});
test('crowd budget expands only on faster devices and falls back on slow frames',()=>{
 const b=new CrowdBudget({mobile:true});
 assert.equal(b.target,120);
 for(let i=0;i<900;i++)b.update(1/60);
 assert.ok(b.target>120);
 for(let i=0;i<250;i++)b.update(1/15);
 assert.equal(b.target,120);
 const light=new CrowdBudget({mobile:true,light:true});
 for(let i=0;i<1200;i++)light.update(1/60);
 assert.equal(light.target,90);
});

test('more streets do not turn a low-population village into a metropolis',()=>{
 assert.ok(pedestrianNeighborhoodLimit(455,5000)<65);
 assert.ok(pedestrianNeighborhoodLimit(12000,30000)>480);
 assert.ok(pedestrianNeighborhoodLimit(0,20000)>0);
});
