import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Group} from 'three';
import {DuSableDetail,dusableLayout,dusableWalkAt} from '../src/world/dusable-detail.js';
const t={cls:[3,3],flags:[1,1],names:['North Michigan Avenue','North Michigan Avenue'],vs:[0,2,4],rv:[0,-50,0,50,11,50,11,-50],roadY:[4,5,5,4]};
test('the authored model requires two matching upper bridge roadbeds and stays outside them',()=>{
 const L=dusableLayout(t,1,0);
 assert.ok(L);assert.ok(L.limits[0]<-4.5);assert.ok(L.limits[1]>15.5);
 assert.equal(dusableLayout({...t,names:['North Michigan Avenue','Lower Wacker']},1,0),null);
 assert.equal(dusableLayout({...t,roadY:[4,5,1,1]},1,0),null);
 const [a,b]=L.limits;
 assert.equal(dusableWalkAt(L,a-1,0,6,4),4.695);
 assert.equal(dusableWalkAt(L,b+1,0,6,4),4.695);
 for(const args of [[b+4,0,6,4],[b+1,0,3,2],[b+1,-49,6,4],[0,0,6,4]]){
  assert.equal(dusableWalkAt(L,...args),null);
 }
});
test('detail is batched, reused, culled outside Chicago and disposed on frame reset',()=>{
 const light={value:0},d=new DuSableDetail(new Group(),light),frame={toLocal:()=>({x:1,z:0})},hero={lat:41.88886,lon:-87.62436,alt:182};
 d.update(.1,hero,frame,t);assert.ok(d.layout);assert.equal(d.root.children.length,2);
 const [body,lamps]=d.root.children;assert.ok(body.geometry.attributes.position.count<15000);
 light.value=1;d.update(1,hero,frame,t);assert.equal(d.root.children[0],body);assert.ok(lamps.material.color.r>1);
 d.update(.1,{...hero,lat:45},frame,t);assert.equal(d.root.visible,false);
 let freed=0;for(const m of d.root.children)m.geometry.addEventListener('dispose',()=>freed++);
 d.reset();assert.equal(freed,2);assert.equal(d.root.children.length,0);
});
