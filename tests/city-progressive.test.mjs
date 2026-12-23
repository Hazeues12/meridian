import test from 'node:test';import assert from 'node:assert/strict';import * as THREE from 'three';
import {City} from '../src/world/city.js';
test('first city buildings become visible before slower road and park generation, but rebuild keeps the prior cell',()=>{
 const scene=new THREE.Scene(),city=new City(scene,{alive:[]},()=>0,{value:0});
 const rec={key:'x',b:{cx:0,cz:0,r:50},tile:{arrays:{}},blk:{n:0,start:0},task:null,cell:null,dirty:false};
 city.recs.set(rec.key,rec);let nextCell;
 city._build=function*(_r,detail){
  const cell={detail,group:new THREE.Group(),slot:new Map()};
  cell.group.add(new THREE.Object3D());nextCell=cell;
  yield {phase:'mesh',cell};cell.roads=new THREE.Object3D();cell.group.add(cell.roads);
  yield {phase:'roads',cell};yield 'parks';return cell;
 };
 city.update(0,0,-1);const first=rec.cell;assert.ok(first);assert.equal(first,nextCell);assert.equal(first.group.parent,city.group);assert.ok(rec.task);assert.equal(city.stats.cells,1);
 city.update(0,0,-1);assert.ok(first.roads);assert.equal(rec.cell,first);
 city.flush(0,0);assert.equal(rec.cell,first);assert.equal(city.stats.cells,1);assert.equal(rec.task,null);
 city.markDirty(rec.key);city.update(0,0,-1);assert.equal(rec.cell,first);assert.notEqual(nextCell,first);
 city.flush(0,0);assert.equal(rec.cell,nextCell);assert.equal(first.group.parent,null);assert.equal(city.stats.cells,1);
 city.removeTile(rec.key);assert.equal(city.stats.cells,0);
});
