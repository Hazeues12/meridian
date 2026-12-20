import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import fs from 'node:fs';
const t=new VectorTile(new PbfReader(fs.readFileSync('cache/14_4824_6157.pbf')));
const p=t.layers.poi; const cls={}; const named=[];
for(let i=0;i<p.length;i++){const f=p.feature(i);const pr=f.properties;cls[pr.class]=(cls[pr.class]||0)+1; if(pr.name&&['attraction','stadium','museum','monument','theatre','landmark','zoo','castle','place_of_worship'].includes(pr.class)) named.push([pr.class,pr.subclass,pr.name,pr.rank]);}
console.log(Object.entries(cls).sort((a,b)=>b[1]-a[1]).slice(0,25));
console.log(named.slice(0,25));
const pr=t.layers.place; const places=[]; for(let i=0;i<pr.length;i++){const q=pr.feature(i).properties; places.push(q.class+':'+(q.name||''));} console.log(places.slice(0,15));
const lc=t.layers.landcover; const c={}; for(let i=0;i<lc.length;i++){const k=lc.feature(i).properties.class; c[k]=(c[k]||0)+1;} console.log('landcover',c);
console.log('building keys', Object.keys(t.layers.building.feature(5).properties), t.layers.building.feature(5).properties);
