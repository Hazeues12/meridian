import {test} from 'node:test';
import assert from 'node:assert/strict';
import {visualFrame} from '../src/ui/viewport.js';
import {rasterPixels} from '../src/world/precise-coast.js';
import {miamiSeaAt} from '../src/world/heightfield.js';
import {coastlineRaster as C} from '../src/world/precise-coast.js';

test('a zoomed iPhone UI remains anchored to both edges of the visual viewport',()=>{
 const v={width:195,height:325,offsetLeft:89,offsetTop:145,scale:2};
 const q=visualFrame(v,390,650);
 assert.deepEqual(q,{x:89,y:145,width:390,height:650,inverse:.5});
 assert.equal(q.x+q.width*q.inverse,v.offsetLeft+v.width);
 assert.equal(q.y+q.height*q.inverse,v.offsetTop+v.height);
 assert.deepEqual(visualFrame(null,390,650),{x:0,y:0,width:390,height:650,inverse:1});
});
test('coastal sea pixels agree with gameplay bathymetry mask around land and piers',()=>{
 const {pixels,width,height}=rasterPixels(C);
 assert.ok(Math.max(width,height)<=2048);
 for(let j=2;j<height-2;j+=7)for(let i=2;i<width-2;i+=11)
  assert.equal(Boolean(pixels[j*width+i]),miamiSeaAt(C.north-(j+.5)*C.step,C.west+(i+.5)*C.step));
});
