import assert from 'node:assert/strict';
import {test} from 'node:test';
import {chicagoBridgeSite,rescueDeckAt} from '../src/sim/chicago-run.js';
import {rescueState} from '../src/sim/incidents.js';
import {makeFlightState,stepFlight} from '../src/hero/flight.js';
const mock={cls:[3],vs:[0,2],flags:[1],names:['North Michigan Avenue'],rv:[0,-60,0,60],roadY:[9,11]};
const site=chicagoBridgeSite(mock,1,0);
test('only a compatible mapped crossing anchors the Chicago dispatch',()=>{
 assert.ok(site);assert.equal(site.gy,10);
 assert.equal(chicagoBridgeSite({...mock,names:['East Wacker Drive']},1,0),null);
 assert.equal(chicagoBridgeSite({...mock,flags:[0]},1,0),null);
 assert.equal(chicagoBridgeSite(mock,50,0),null);
});
test('crossing can support feet from above, not from underneath or across the rail',()=>{
 assert.equal(rescueDeckAt(site,0,0,11.1,10.8),10);
 assert.equal(rescueDeckAt(site,0,0,7,6),null);
 assert.equal(rescueDeckAt(site,5,0,11.1,10.8),null);
 const env={groundAt:()=>0,heroDeckAt:(...a)=>rescueDeckAt(site,...a)};
 const h=makeFlightState(0,14,0);h.tier=0;
 for(let i=0;i<90;i++)stepFlight(h,{lift:-1},1/30,env);
 assert.equal(h.mode,'ground');assert.ok(h.grounded);assert.equal(h.y,11);
});
test('bridge evacuation has a real altitude, distance and approach-speed gate',()=>{
 const inc={type:'bridge',civilians:4,saved:0,lost:0,hazard:100};
 const h={x:0,z:0,y:11,vx:0};
 assert.equal(rescueState(inc,site,h).canBrace,true);
 for(const patch of [{y:8},{y:14},{vx:11},{x:15}]){
  assert.equal(rescueState(inc,site,{...h,...patch}).canBrace,false);
  assert.equal(rescueState({...inc,hazard:0},site,{...h,...patch}).canRescue,false);
 }
 assert.equal(rescueState({...inc,hazard:0},site,h).canRescue,true);
});
test('slow vertical landing eases but ordinary above-water horizontal flight stays free',()=>{
 const env={groundAt:()=>0};
 const h=makeFlightState(0,9,0);h.tier=2;
 let fastest=0;
 for(let i=0;i<120;i++){stepFlight(h,{lift:-1},1/30,env);fastest=Math.max(fastest,Math.abs(h.vy));}
 assert.ok(fastest<10);assert.equal(h.mode,'ground');
 const f=makeFlightState(0,9,0);f.tier=0;
 stepFlight(f,{throttle:1},.1,env);
 assert.ok(f.z<0&&f.vz< -10);assert.equal(f.y,9);
});
test('mapped river height ignores bridge-sized DEM spikes without changing dry streets',async()=>{
 const {HeightField}=await import('../src/world/heightfield.js');
 const {WATER}=await import('../src/data/water-types.js');
 const hf=Object.create(HeightField.prototype);hf._outside=()=>197;
 hf.mapWater=()=>WATER.RIVER;
 assert.ok(Math.abs(hf.heightAt(41.88886,-87.62436)-176.01)<.01);
 assert.equal(hf.heightAt(40,-87.62),197);
 hf.mapWater=()=>0;
 assert.equal(hf.heightAt(41.88886,-87.62436),197);
});
