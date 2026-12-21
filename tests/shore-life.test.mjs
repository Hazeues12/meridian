import test from 'node:test';
import assert from 'node:assert/strict';
import {botanicalGeometry,bedGrowth,shoreLifeZone} from '../src/world/shore-life.js';
import {shelfShoal} from '../src/world/water-shelf.js';

test('all selected WeedsJS forms decode into valid, bounded 3D meshes',()=>{
 for(const id of ['cattail','sedge','reeds','pondweed','seaAnemone','tableCoral','seaFeather']){
  const g=botanicalGeometry(id);
  assert.ok(g.index.count>=220&&g.index.count<1800,id);
  assert.ok(g.boundingSphere.radius>.05&&g.boundingSphere.radius<2.4,id);
  assert.equal(g.attributes.normal.count,g.attributes.position.count);
  assert.ok(g.index.array.every(i=>i<g.attributes.position.count),id);
  g.dispose();
 }
});
test('marsh forms never go into the open ocean; reef forms require the local shallow seabed',()=>{
 const sea={type:'sea',bed:-9,surface:0},land=null,lake={type:'lake',surface:177,bed:176.65};
 assert.equal(shoreLifeZone(42.55,-82.65),'marsh');
 assert.equal(shoreLifeZone(-17.027,146.204),'reef');
 assert.equal(shoreLifeZone(40,-40),null);
 assert.equal(bedGrowth('reef',sea),'tableCoral');
 assert.equal(bedGrowth('marsh',sea),null);
 assert.equal(bedGrowth('marsh',lake),'cattail');
 assert.equal(bedGrowth('reef',{...sea,bed:-52}),null);
 assert.equal(bedGrowth('reef',land),null);
});
test('WateryJS shoaling gives a stronger shallow-water term than deep open water',()=>{
 assert.ok(shelfShoal(.80)>shelfShoal(24));
 assert.ok(shelfShoal(.8)>1.05&&shelfShoal(.05)<=1.631&&shelfShoal(400)<1.12);
});
