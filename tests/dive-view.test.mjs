import test from 'node:test';
import assert from 'node:assert/strict';
import {mappedColumn} from '../src/world/water-column.js';
import {diveOptics} from '../src/world/dive-optics.js';
import {localDiveFauna} from '../src/data/aquatic-habitats.js';
import {ChaseCamera} from '../src/hero/chasecam.js';
import {PerspectiveCamera} from 'three';
import {makeFlightState,stepFlight} from '../src/hero/flight.js';

test('mapped lake honors polygon holes, elevated water and dry shore',()=>{
 const tile={arrays:{w_poly:[0,2],w_ring:[0,4,8],w_v:[0,0,100,0,100,100,0,100,40,40,60,40,60,60,40,60],w_cls:[3]}};
 const get=(x,z)=>mappedColumn([{tile}],x,z,()=>176);
 assert.equal(get(50,50),null);assert.equal(get(-2,50),null);
 assert.equal(get(10,50).type,'lake');assert.ok(get(10,50).bed>169&&get(10,50).surface>176);
 assert.ok(get(.08,50).surface-get(.08,50).bed<.46);
});
test('a playable water column only 45 cm deep still places the camera underwater without clipping the bottom',()=>{
 const e={groundAt:()=>20,waterColumn:(x,z)=>x<3&&z<3?{surface:20,bed:19.55,type:'pond'}:null};
 const s=makeFlightState(0,23,0), cam=new PerspectiveCamera(),chase=new ChaseCamera(cam);
 s.tier=0;const events=[];
 for(let i=0;i<80;i++){events.push(...stepFlight(s,{lift:-1},1/30,e));chase.update(1/30,s,{yaw:0,pitch:0},e);}
 assert.ok(s.depth>=.17&&cam.position.y<20&&cam.position.y>19.55);
 assert.equal(events.filter(x=>x.kind==='water-enter').length,1);
 for(let i=0;i<75;i++)stepFlight(s,{lift:1},1/30,e);
 assert.equal(s.depth,0);
});
test('murk and night engage the sensor while clear sunlit shallows stay naturally lit',()=>{
 const reef=diveOptics('sea','reef',.4),river=diveOptics('river','thames',.4),deep=diveOptics('sea','temperate',600);
 assert.ok(!reef.sensor&&reef.range>25);
 assert.ok(river.sensor&&river.reach>river.range&&river.range<reef.range);
 assert.ok(deep.sensor&&deep.sun<.005);
 assert.equal(diveOptics('sea','reef',1,1).sensor,true);
});
test('wildlife is limited by geographic range and water type, with no invented fallback',()=>{
 assert.deepEqual(localDiveFauna(51.506,-.122,'river')?.animal,['eel']);
 assert.equal(localDiveFauna(51.506,-.122,'lake'),null);
 assert.deepEqual(localDiveFauna(40.35,-73.72,'sea')?.animal,['mackerel']);
 assert.deepEqual(localDiveFauna(34.13,-120.72,'sea')?.animal,['pacificSardine']);
 assert.equal(localDiveFauna(5,88,'lake'),null);
});
