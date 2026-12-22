import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {photoStreetTrees} from '../src/data/photo-street-trees.js';import {decodeTile} from '../src/data/tiledecode.js';import {lon2tx,lat2ty,tileBounds} from '../src/core/tiles.js';import {Frame} from '../src/core/geo.js';
test('official photo-backed Tokyo boulevard uses mapped geometry, not arbitrary planting',()=>{
 const lat=35.68124,lon=139.76714,x=lon2tx(lon,14),y=lat2ty(lat,14),t=decodeTile(fs.readFileSync('data/starter-map/vector/14/'+x+'/'+y+'.pbf'),x,y,14,{lat,lon});
 const f=new Frame(lat,lon),b=tileBounds(x,y,14),p=f.toLocal(b.north,b.west),q=f.toLocal(b.south,b.east),bounds={x0:p.x,x1:q.x,z0:p.z,z1:q.z};
 const result=photoStreetTrees(t,bounds,0,0,1000);assert.ok(result.length>=6,JSON.stringify(result));
 assert.ok(result.every(x=>x.kind==='broadleaf'&&x.h>=7&&x.h<9));
 assert.equal(photoStreetTrees({...t,roadNames:t.roadNames.map(()=>null)},bounds,0,0,1000).length,0);
});
