import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {feature} from 'topojson-client';
import {Shipping} from '../src/sim/shipping.js';
const require=createRequire(import.meta.url);
const topo=require('world-atlas/land-50m.json');
const land=feature(topo,topo.objects.land).features.flatMap(f=>f.geometry.coordinates)
 .map(p=>({p,b:p[0].reduce((a,[x,y])=>[Math.min(a[0],x),Math.min(a[1],y),Math.max(a[2],x),Math.max(a[3],y)],[Infinity,Infinity,-Infinity,-Infinity])}));
function ring(x,y,p){let hit=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const [a,b]=p[i],[c,d]=p[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)hit=!hit;}return hit;}
test('offshore shipping legs avoid Natural Earth land, including the Channel Islands and Molokai',()=>{
 for(const r of new Shipping().routes.filter(x=>x.kind!=='ferry'))for(const leg of r.legs){
  const ocean=leg.steps.filter(k=>k.m>13000&&k.m<leg.total-13000);
  assert.ok(ocean.length>100);
  for(const {p:[y,x]} of ocean)assert.ok(!land.some(({p,b})=>x>b[0]&&y>b[1]&&x<b[2]&&y<b[3]&&ring(x,y,p[0])&&!p.slice(1).some(k=>ring(x,y,k))),r.id+' at '+y+', '+x);
 }
});

test('all berths and incoming near-port viewpoints use verified water over coarse elevation',async()=>{
 const {mappedHarborWater,HeightField}=await import('../src/world/heightfield.js');
 const model=new HeightField({header:{},arrays:{elev:[],land:[]}},null);
 model.stream={sample:()=>25};
 for(const r of new Shipping().routes)
  for(const [lat,lon] of [r.points[0],r.points.at(-1)]){
   assert.equal(mappedHarborWater(lat,lon),true,r.id);
   assert.equal(model.heightAt(lat,lon),-2);
   assert.equal(model.isLand(lat,lon),false);
  }
 assert.equal(mappedHarborWater(40.7,-74),false);
 assert.equal(mappedHarborWater(20.889,-156.480),false);
});
