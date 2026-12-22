import test from 'node:test';
import assert from 'node:assert/strict';
import { Nav } from '../src/sim/nav.js';
import { Arcs, ARCS } from '../src/sim/arcs.js';

const makeGame = (state={}) => ({
  state, frame:{toLL:()=>({lat:25.7753,lon:-80.1863})},
  fs:{x:0,z:0,y:0,vx:0,vz:0,grounded:true}, ui:{trackedRescue:null},
  aim:{yaw:0,pitch:0}, save(){}, heroics:{villains:{alert:null,s:{roster:{}}}}
});

test('a manual destination survives save/reload, autopilot never resumes itself',()=>{
  const g=makeGame();g.nav=new Nav(g);
  assert.ok(g.nav.set('Tokyo',35.68,139.69,true));
  const saved=JSON.parse(JSON.stringify(g.state)), g2=makeGame(saved), n=new Nav(g2);
  assert.equal(n.to.name,'Tokyo');assert.equal(n.auto,false);assert.equal(n.to.source,'travel');
  n.clear();assert.equal(new Nav(g2).to,null);
});

test('legacy active story recovers its exact current target and does not clear within 600m',()=>{
  const g=makeGame({arcs:{id:'undertow',step:0,found:[],done:[]}});
  g.arcs=new Arcs(g);g.nav=new Nav(g);
  assert.equal(g.nav.to.source,'story');assert.equal(g.nav.to.name,ARCS[0].place);
  g.nav.update(.1,{});assert.ok(g.nav.to,'story target remains until the mission advances');
});

test('restoring a stale story waypoint uses the current story step, not saved coordinates',()=>{
  const g=makeGame({arcs:{id:'undertow',step:1,found:[0],done:[]},navigation:{target:{name:'Old contact',lat:0,lon:0,source:'story'}}});
  g.arcs=new Arcs(g);g.nav=new Nav(g);
  assert.match(g.nav.to.name,/trace/);assert.notEqual(g.nav.to.lat,0);
});

test('no invalid route and no accidental replacement of a manual destination by mission progression',()=>{
  const g=makeGame();g.arcs=new Arcs(g);g.nav=new Nav(g);
  assert.equal(g.nav.set('Invalid',91,0),false);
  assert.ok(g.arcs.start('undertow')); assert.equal(g.nav.to.source,'story');
  g.nav.set('London',51.5,-.12);
  assert.equal(g.arcs._guide(false),false);assert.equal(g.nav.to.name,'London');
  g.arcs.abandon();assert.equal(g.nav.to.name,'London','abandoning the mission preserves unrelated route');
});

test('story can be explicitly resumed; final direction points toward its villain alert',()=>{
  const g=makeGame({arcs:{id:'undertow',step:2,found:[0,1,2],done:[]},navigation:{target:null}});
  g.heroics.villains.alert={id:'undertow',lat:25.77,lon:-80.19};
  g.arcs=new Arcs(g);g.nav=new Nav(g);assert.equal(g.nav.to,null);
  g.ui.trackedRescue=37;assert.equal(g.arcs._guide(false),false);
  assert.ok(g.arcs._guide());assert.equal(g.ui.trackedRescue,null);
  assert.equal(g.nav.to.lat,25.77);assert.match(g.nav.to.name,/Undertow/);
  assert.equal(g.nav.clear('travel'),false);assert.ok(g.nav.to);
});

test('a blocked story confrontation retries after the competing alert ends, not while paused',()=>{
  const g=makeGame({arcs:{id:'undertow',step:2,found:[0,1,2],done:[]}});
  let starts=0;g.heroics.villains.alert={id:'gridlock'};
  g.heroics.startVillain=id=>{starts++;g.heroics.villains.alert={id};};
  g.arcs=new Arcs(g);g.nav=new Nav(g);g.paused=true;
  g.arcs.update(40);assert.equal(starts,0);
  g.paused=false;g.arcs.update(1);assert.equal(starts,0);assert.match(g.arcs.current().text,/Another villain alert/);
  g.heroics.villains.alert=null;
  g.arcs.update(31);assert.equal(starts,1);
  g.arcs.update(31);assert.equal(starts,1,'no duplicate threat once started');
});
