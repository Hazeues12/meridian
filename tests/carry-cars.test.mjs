import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Traffic} from '../src/sim/traffic.js';
function traffic(rows,opts={}){
 const points=[],start=[0],cls=[],dir=[],layer=[];
 for(const [a,b,c,d=0,l=0] of rows){points.push(...a,...b);start.push(points.length/2);cls.push(c);dir.push(d);layer.push(l);}
 return new Traffic({r_v:Float32Array.from(points),r_vstart:Uint32Array.from(start),r_class:Uint8Array.from(cls),
  r_dir:Int8Array.from(dir),r_layer:Int8Array.from(layer)},opts);
}
test('crossing a streamed tile retains the same vehicle, speed, lane, and ID on a shared road',()=>{
 const a=traffic([[[0,0],[90,0],3]]),b=traffic([[[110,0],[90,0],3],[[90,0],[0,0],3]]);
 const car=a.spawn('car',0);a._place(car,0,.85,1);a.cars.push(car);car.speed=13.2;
 const {x,z,id}=car;
 assert.equal(b.carryCars(a,{x:99,z:0}).size,1);
 assert.equal(b.cars[0],car);assert.equal(car.id,id);assert.equal(car.speed,13.2);
 assert.ok(Math.abs(car.x-x)<1e-8&&Math.abs(car.z-z)<1e-8);
 assert.equal(car.v,2);assert.equal(car.dir,-1);
 assert.ok(b.spawn('car',0).id>id);
});
test('traffic carry never migrates onto a different grade, reverse-only lane, or unrelated road',()=>{
 const a=traffic([[[0,0],[90,0],3]]),b=traffic([[[0,0],[90,0],3,0,1],[[0,0],[90,0],3,-1],[[0,3],[90,3],3]]);
 const car=a.spawn('car',0);a._place(car,0,.4,1);a.cars.push(car);
 assert.equal(b.carryCars(a,{x:30,z:0}).size,0);
});
