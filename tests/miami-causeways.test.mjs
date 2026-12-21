import test from 'node:test';
import assert from 'node:assert/strict';
import {bridgeProfile} from '../src/world/citygeo.js';
import {miamiCauseway} from '../src/world/miami-causeways.js';

test('Miami low causeway does not inherit a 45 m arch and keeps its approaches',()=>{
 const ids=Array.from({length:151},(_,i)=>i), s=ids.map(i=>10*i);
 const c={ids,s,len:1500,xz:s.flatMap(x=>[x,0])};
 const ground=x=>2+x/1500;
 ground.geo=x=>({lon:-80.181+x*.00001,route:'venetian'});
 const y=bridgeProfile(c,ground);
 assert.ok(Math.abs(y[0]-2.22)<1e-5 && Math.abs(y.at(-1)-3.22)<1e-5);
 assert.ok(Math.max(...y)<7);
 for(let i=1;i<y.length;i++)assert.ok(Math.abs(y[i]-y[i-1])<.45);
 assert.equal(miamiCauseway(25.792,-80.16),'venetian');
 assert.equal(miamiCauseway(25.775,-80.18),'macarthur');
 assert.equal(miamiCauseway(40.75,-73.98),null);
});
