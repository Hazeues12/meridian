import test from 'node:test';
import assert from 'node:assert/strict';
import {HeightField,miamiSeaAt} from '../src/world/heightfield.js';
import {buildFlatPolys,buildRibbons} from '../src/world/citygeo.js';

test('Miami uses mapped open water without treating downtown or artificial islands as the sea',()=>{
 const hf=new HeightField({header:{},arrays:{}});hf._outside=()=>32;
 for(const [lat,lon] of [[25.779,-80.172],[25.755,-80.154]]){
  assert.equal(miamiSeaAt(lat,lon),true);
  assert.equal(hf.heightAt(lat,lon),-2);
  assert.equal(hf.oceanColumn(lat,lon).surface,0);
 }
 for(const [lat,lon] of [[25.778,-80.19],[25.776,-80.173],[25.782,-80.135]]){
  assert.equal(miamiSeaAt(lat,lon),false);
  assert.equal(hf.heightAt(lat,lon),32);
  assert.equal(hf.oceanColumn(lat,lon,-15),null);
 }
 assert.equal(miamiSeaAt(40.7,-74),null);
});

test('mapped salt water stays level in both LODs while a river follows the channel',()=>{
 const tile={w_poly:[0,1],w_ring:[0,4],w_v:[0,0,30,0,30,30,0,30],w_cls:[1]};
 for(const surfaceStep of [0,12.5]){
  const opts={cx:0,cz:0,x0:0,z0:0,x1:30,z1:30,groundAt:(x,z)=>x+z,lift:.19,maxEdge:12,surfaceStep};
  const sea=buildFlatPolys(tile,'w',[0],{...opts,waterAt:()=>({type:1})});
  const river=buildFlatPolys(tile,'w',[0],{...opts,waterAt:()=>({type:2,flow:[.6,.8]})});
  const ys=p=>[...p.pos].filter((_,i)=>i%3===1);
  assert.ok(ys(sea).length>0&&ys(sea).every(y=>Math.abs(y-.19)<1e-6));
  assert.ok(Math.max(...ys(river))>40);
 }
});

test('separate bridge ways close a bend but never join different deck levels',()=>{
 const ways={r_class:[3,3],r_flag:[1,1],r_vstart:[0,2,4],r_v:[5,25,25,25,25,25,25,5]};
 const opts={cx:0,cz:0,groundAt:()=>0,bounds:{x0:0,z0:0,x1:50,z1:50}};
 const build=y=>buildRibbons(ways,[0,2],{...opts,roadY:y});
 assert.equal(build([8,8,8,8]).idx.length,15);
 assert.equal(build([8,8,10,10]).idx.length,12);
});

test('Torshavn harbor mask takes precedence over noisy coastal terrain and does not flood inland',async()=>{
 const {torshavnSeaAt}=await import('../src/world/heightfield.js');
 const hf=new HeightField({header:{},arrays:{}});hf._outside=()=>43;hf.mapWater=()=>0;
 for(const [lat,lon] of [[62.0069,-6.7663],[62,-6.761]]){
  assert.equal(torshavnSeaAt(lat,lon),true);
  assert.ok(hf.heightAt(lat,lon)<0);
  assert.equal(hf.oceanColumn(lat,lon).surface,0);
  assert.equal(hf.isLand(lat,lon),false);
 }
 for(const [lat,lon] of [[62.02,-6.78]]){
  assert.equal(torshavnSeaAt(lat,lon),false);
  assert.equal(hf.heightAt(lat,lon),43);
  assert.equal(hf.oceanColumn(lat,lon),null);
 }
 assert.equal(torshavnSeaAt(35.68,139.76),null);
});

test('new Faroese local elevation source resolves the shoreline without the old positive ocean plateau',async()=>{
 const {faroeElevation}=await import('../src/data/local/faroe-elevation.js');
 assert.ok(faroeElevation(62.00705,-6.7713).height<2);
 const hill=faroeElevation(62.02,-6.78);
 assert.ok(hill.height>45&&hill.height<60&&hill.weight===1);
 assert.equal(faroeElevation(35.68,139.76),null);
 const hf=new HeightField({header:{},arrays:{}});
 hf.stream={sample:()=>150};
 assert.equal(hf.heightAt(62.00705,-6.7713),-2);
 assert.ok(Math.abs(hf.heightAt(62.02,-6.78)-hill.height)<.01);
});
