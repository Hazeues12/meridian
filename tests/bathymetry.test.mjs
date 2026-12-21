import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sampleDepthGrid,loadBathymetry} from '../src/data/bathymetry.js';
import {readPack} from '../src/data/pack.js';
import {HeightField} from '../src/world/heightfield.js';

const dir='data/bathymetry/';
const manifest=JSON.parse(readFileSync(dir+'manifest.json','utf8'));
const b=await loadBathymetry(manifest.map(g=>({...g,data:g.files.map(f=>readFileSync(dir+f,'utf8').trim()).join('')})));
test('depth interpolation does not turn zero or no-data land pixels into water',()=>{
 const g={west:0,north:2,dx:1,dy:1,w:2,h:2,scale:1,depths:[0,3,5,6]};
 assert.equal(sampleDepthGrid(g,1.65,.65),null);
 assert.equal(sampleDepthGrid(g,1.5,1.5),3);
 assert.equal(sampleDepthGrid(g,1.5,2.1),null);
 assert.ok(sampleDepthGrid(g,.9,1.2)>4);
});
test('real archived lake and river grids contain variable underwater depths',()=>{
 const cells=[[44,-86.92,'lake',80,260],[47.63,-87.3,'lake',80,390],[43.63,-77.91,'lake',70,230],
              [44.6,-82.9,'lake',45,60],[42.2,-80.5,'lake',17,28],[53,108,'lake',820,960],
              [46.1825,-123.19,'river',12,27],[40.722,-74.017,'river',9,23]];
 for(const [lat,lon,type,low,high] of cells){
  const got=b.fresh(lat,lon,type);
  assert.ok(got?.source.includes('noaa.gov')&&got.depth>=low&&got.depth<=high,JSON.stringify({lat,lon,got}));
 }
 assert.equal(b.fresh(41.881,-87.65,'lake'),null);
 assert.equal(b.fresh(51.506,-.122,'river'),null);
});
test('regional ocean grid locates the Mariana deep and global ocean works across the date line',()=>{
 const m=b.sea(11.32,142.2);
 assert.ok(m.local&&m.depth>9200,JSON.stringify(m));
 assert.ok(Math.abs(b.sea(1,180).depth-b.sea(1,-180).depth)<.001);
 const h=new HeightField(readPack(readFileSync('data/world.pack')),readPack(readFileSync('data/nyc.pack')));
 h.bathymetry=b;
 const trench=h.oceanColumn(11.32,142.2);
 assert.ok(trench?.bed<-9200&&trench.source.includes('ETOPO'),JSON.stringify(trench));
 assert.equal(h.oceanBed(40.758,-73.9855),null);
});
