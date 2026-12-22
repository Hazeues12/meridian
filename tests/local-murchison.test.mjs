import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import linz from '../src/data/local/linz-murchison.json' with {type:'json'};
import manifest from '../data/starter-map/manifest.json' with {type:'json'};
import {decodeTile} from '../src/data/tiledecode.js';
import {BuildingIndex} from '../src/sim/buildings.js';

test('Murchison official roof outlines fill only gaps, with both offline road data and parent ground',()=>{
 let total=0;
 for(const k of Object.keys(linz)){
   const [x,y]=k.split('/').map(Number);
   assert.ok(manifest.entries.includes('vector/14/'+k));
   assert.ok(manifest.entries.includes(`terrain/12/${x>>2}/${y>>2}`));
   const p=readFileSync(new URL('../data/starter-map/vector/14/'+k+'.pbf',import.meta.url));
   const t=decodeTile(p,x,y,14,{lat:-41.805558,lon:172.327970});
   const idx=new BuildingIndex(t);
   const keys=t.keys.filter(k=>k.startsWith('linz:'));
   assert.equal(keys.length,t.stats.addedFromLINZ);
   assert.equal(new Set(t.keys).size>=keys.length,true);
   for(let i=0;i<t.keys.length;i++){
    if(!t.keys[i].startsWith('linz:'))continue;
    const l=idx.bb[i*4],n=idx.bb[i*4+1],r=idx.bb[i*4+2],s=idx.bb[i*4+3];
    assert.ok(Number.isFinite(l+n+r+s)&&idx.top[i]>0);
    for(let j=0;j<t.keys.length;j++)if(i!==j){
     const m=j*4;
     assert.ok(Math.min(r,idx.bb[m+2])-Math.max(l,idx.bb[m])<.16||
       Math.min(s,idx.bb[m+3])-Math.max(n,idx.bb[m+1])<.16,'duplicate roof: '+t.keys[i]);
    }
   }
   total+=keys.length;
 }
 assert.ok(total>=30,`only ${total} LINZ additions`);
});
