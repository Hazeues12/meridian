import test from 'node:test';
import assert from 'node:assert/strict';
import {crossingRects,crossingMesh} from '../src/world/crosswalks.js';
import {signTreatment,paintSign} from '../src/world/signs.js';
import {roadLift} from '../src/world/surface-mesh.js';
const arm={x:1,z:0,c:3,half:4.5,paintHalf:4.5,inbound:true,ox:0,oz:0,length:50,walkable:true,oneway:false};
const j={x:0,z:0,r:9,arms:[arm]};
test('crosswalk paint follows the true road arm and stays inside the road',()=>{
 const rows=crossingRects(j,arm,{id:392,side:-1});
 assert.ok(rows.length>=8);
 for(const rect of rows)for(const [x,z] of rect){assert.ok(x>0&&x<arm.length);assert.ok(Math.abs(z)<arm.paintHalf);}
 const left=rows.at(-1);assert.ok(left.every(p=>p[1]>=0));
 const right=crossingRects(j,arm,{id:840,side:1}).at(-1);assert.ok(right.every(p=>p[1]<=0));
 const shifted=crossingRects({...j,x:3,z:3},{...arm,oz:3},{id:840,side:1});
 assert.ok(shifted.flat().every(p=>Math.abs(p[1]-3)<4.5));
});
test('skip crossings on highways, short arms or roads pedestrians cannot use',()=>{
 for(const changes of [{c:1},{length:3},{walkable:false},{length:NaN}]) assert.deepEqual(crossingRects(j,{...arm,...changes},{id:840}),[]);
});
test('crosswalk triangles follow terrain elevation and obey geometry cap',()=>{
 const base=(x,z)=>x*.025+z*.08;
 const m=crossingMesh([j,j,j],{id:392},base,12.5,2);
 assert.equal(crossingMesh([j],{id:392},base,12.5,2,()=>false).count,0);
 assert.equal(m.count,2);assert.ok(m.pos.length>0 && m.pos.length%9===0);
 for(let i=0;i<m.pos.length;i+=3)assert.ok(Math.abs(m.pos[i+1]-(base(m.pos[i],m.pos[i+2])+roadLift(3)+.022))<1e-5);
});
test('original paint treatments stay stable and civic signs stay plain',()=>{
 assert.equal(signTreatment('City Library','library',true),'paint');
 assert.equal(signTreatment('Masons Cafe','cafe',true),'neon');
 assert.equal(signTreatment('Masons Office','office'),'channel');
 assert.equal(signTreatment('Masons Cafe','cafe'),signTreatment('Masons Cafe','cafe'));
});
test('vertical blade lettering is drawn as individually upright glyphs',()=>{
 const drawn=[],rot=[];
 const ctx={fillRect(){},strokeRect(){},save(){},restore(){},translate(){},rotate(r){rot.push(r);},strokeText(){},fillText(c){drawn.push(c)},measureText(){return {width:20}}};
 paintSign('CAFE','cafe',true,'neon')(ctx,256,64);
 assert.deepEqual(drawn,['C','A','F','E']);assert.ok(rot.every(r=>r===-Math.PI/2));
});
