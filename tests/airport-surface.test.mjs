import test from 'node:test';
import assert from 'node:assert/strict';
import {AIRPORTS} from '../src/sim/aviation.js';
import {airportSurfaceAt} from '../src/world/airport-surface.js';
import {HeightField} from '../src/world/heightfield.js';
test('all modeled runway centerlines and connected taxi paths share the simulated field height',()=>{
 for(const a of AIRPORTS){
  for(const r of a.runways)for(const t of [0,.25,.5,.75,1]){
   const p=a.frame.toLL(r.a[0]+(r.b[0]-r.a[0])*t,r.a[1]+(r.b[1]-r.a[1])*t);
   const g=airportSurfaceAt(p.lat,p.lon);assert.ok(g&&g.weight>.999,a.id+' runway');assert.ok(Math.abs(g.height-a.fieldHeight)<.1);
  }
  for(const x of [a.ops.stand,...a.ops.in,...a.ops.out]){
   const p=a.frame.toLL(...x);const g=airportSurfaceAt(p.lat,p.lon);assert.ok(g&&g.weight>.999,a.id+' taxi');
  }
 }
 assert.equal(airportSurfaceAt(0,0),null);
});
test('terrain physics and rendering use runway grade rather than buried or floating coarse ground',()=>{
 const hf=Object.create(HeightField.prototype);hf._naturalHeight=()=>300;
 const a=AIRPORTS.find(a=>a.id==='BOM'),r=a.runway,p=a.frame.toLL((r.a[0]+r.b[0])/2,(r.a[1]+r.b[1])/2);
 assert.ok(Math.abs(hf.heightAt(p.lat,p.lon)-a.fieldHeight)<.1);
 assert.equal(hf.heightAt(0,0),300);
});
