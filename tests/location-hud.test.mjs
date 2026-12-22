import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Traffic} from '../src/sim/traffic.js';
import {adminAtPoint,adminKey,bundledAdmin,AdminLabelIndex} from '../src/data/admin-labels.js';
import {adminRows} from '../tools/bake-admin-labels.mjs';

function streets(r){
 const paths=r.length,data={r_v:Float32Array.from(r.flatMap(o=>o.slice(0,4))),
  r_vstart:Uint32Array.from({length:paths+1},(_,i)=>i*2),r_class:Uint8Array.from(r.map(o=>o[4])),
  r_flag:Uint8Array.from(r.map(o=>o[5]??0)),r_layer:Int8Array.from(r.map(o=>o[6]??0))};
 return new Traffic(data,{roadNames:r.map(o=>o[7]??''),roadY:r.flatMap(o=>o[5]===1?[9,9]:[0,0]),groundAt:()=>0});
}
test('long named roads remain visible at low altitude, without inventing a road at high altitude',()=>{
 const t=streets([[0,0,2500,0,3,0,0,'Avenue Habib Bourguiba']]);
 assert.equal(t.roadContext(210,2,1,{above:1}).name,'Avenue Habib Bourguiba');
 assert.equal(t.roadContext(210,14,11,{above:11}).near,true);
 assert.equal(t.roadContext(210,14,42,{above:42}),null);
});
test('route alignment and bridge deck elevation pick the correct street at crossings',()=>{
 const t=streets([[-50,0,50,0,4,0,0,'Main Avenue'],[0,-50,0,50,3,0,0,'First Street'],[-50,0,50,0,2,1,1,'Highway 5']]);
 assert.equal(t.roadContext(0,0,1,{driving:true,hx:1,hz:0}).name,'Main Avenue');
 assert.equal(t.roadContext(0,0,1,{driving:true,hx:0,hz:1}).name,'First Street');
 assert.equal(t.roadContext(0,0,9.8,{driving:true,hx:1,hz:0}).name,'Highway 5');
});
test('an unnamed road or a road far out of reach does not inherit the name of a nearby parallel road',()=>{
 const t=streets([[0,0,100,0,5,0,0,''],[0,11,100,11,4,0,0,'Parallel Boulevard']]);
 assert.equal(t.roadContext(20,1,1,{driving:true,hx:1,hz:0}).name,'');
 assert.equal(t.roadContext(20,55,1),null);
});
const outer=[[0,0],[5,0],[5,5],[0,5],[0,0]],hole=[[2,2],[3,2],[3,3],[2,3],[2,2]];
const fc=(name,admin,coords)=>({properties:{name,admin,type_en:'State'},geometry:{type:'Polygon',coordinates:coords}});
test('administrative polygons honor holes and true ambiguity; fallback labels stay near known centers',()=>{
 const {cells}=adminRows([fc('Sample State','Example',[outer,hole])]);
 const data=cells.get(adminKey(1,1));
 assert.equal(adminAtPoint(data,1,1,'Example')?.name,'Sample State');
 assert.equal(adminAtPoint(data,2.5,2.5,'Example'),null);
 assert.equal(adminAtPoint([...data,['Other','', 'Other', 'State', data[0][4],data[0][5]]],1,1),null);
 assert.equal(bundledAdmin(41.88,-87.63,'United States of America')?.name,'Illinois');
 assert.equal(bundledAdmin(39.88,-87.63,'United States of America'),null);
});
test('asynchronous regions are read only for the current geographic cell',async()=>{
 const {cells}=adminRows([fc('Sample State','Example',[outer])]);
 let requests=0;
 const idx=new AdminLabelIndex('https://example.test/meridian/',async u=>{
  requests++;
  return u.pathname.endsWith(adminKey(1,1)+'.json')?Response.json(cells.get(adminKey(1,1))):new Response(null,{status:404});
 });
 assert.equal(idx.at(1,1,'Example'),null);
 idx.at(1,1,'Example');
 for(let i=0;i<20&&!idx.cells.size;i++)await new Promise(r=>setImmediate(r));
 assert.equal(idx.at(1,1,'Example')?.name,'Sample State');
 assert.equal(requests,1);
 assert.equal(idx.at(11,11,'Other'),null);
});

test('a neighboring admin polygon cannot relabel a known country',()=>{
 const {cells}=adminRows([fc('Northern District','France',[outer])]);
 assert.equal(adminAtPoint(cells.get(adminKey(1,1)),1,1,'Switzerland'),null);
 assert.equal(adminAtPoint(cells.get(adminKey(1,1)),1,1,'France')?.name,'Northern District');
 const {cells:congo}=adminRows([fc('Brazzaville','Republic of Congo',[outer])]);
 assert.equal(adminAtPoint(congo.get(adminKey(1,1)),1,1,'Republic of the Congo')?.name,'Brazzaville');
 assert.equal(adminAtPoint(congo.get(adminKey(1,1)),1,1,'Democratic Republic of the Congo'),null);
});
test('Streymoy source correction is island-local and Geneva canton stays distinct',async()=>{
 const {formatAdminName,verifiedLocalAdmin}=await import('../src/data/admin-labels.js');
 assert.equal(verifiedLocalAdmin(62.03002,-6.82003,'Faroe Islands')?.name,'Streymoy');
 assert.equal(verifiedLocalAdmin(62.294,-7.16,'Faroe Islands')?.name,'Streymoy');
 assert.equal(verifiedLocalAdmin(62.114,-6.72,'Faroe Islands'),null,'not an Eysturoy override');
 assert.equal(verifiedLocalAdmin(62.03002,-6.82003,'United Kingdom'),null);
 assert.equal(formatAdminName({name:'Geneva',kind:'Canton'}),'Canton of Geneva');
 assert.equal(formatAdminName({name:'Canton of Geneva',kind:'Canton'}),'Canton of Geneva');
});
