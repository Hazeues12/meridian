// Slimmed OpenFreeMap vector tiles for the packed Earth: node bake-localmap-vectors.mjs vec-jobs.json (in the scratch folder of tools/pack-world.py).
import fs from 'node:fs';import zlib from 'node:zlib';import {createRequire} from 'node:module';
const R=createRequire('/home/claude/meridian/package.json');const {VectorTile}=R('@mapbox/vector-tile');const {PbfReader,PbfWriter}=await import(R.resolve('pbf'));
import {slim} from '/home/claude/meridian/tools/slim-tile.mjs';
const jobs=JSON.parse(fs.readFileSync(process.argv[2]||'vec-jobs.json'));const lim=+process.argv[3]||jobs.length;
const T=(await (await fetch('https://tiles.openfreemap.org/planet')).json()).tiles[0];let n=0,b=0,raw=0,bad=[];const by={};
const Q=jobs.slice(0,lim).reverse(),t0=Date.now();
async function run(){for(let j;(j=Q.pop());){const [z,x,y]=j,f=`out/vector/${z}/${x}/${y}`;if(fs.existsSync(f)&&!process.argv[4])continue;let ok=0;
 for(let k=0;k<5&&!ok;k++)try{const r=await fetch(T.replace('{z}',z).replace('{x}',x).replace('{y}',y),{signal:AbortSignal.timeout(40000)});if(r.status===204||r.status===404){ok=1;break;}if(!r.ok)throw r.status;const u=new Uint8Array(await r.arrayBuffer());raw+=u.length;const o=slim(u,z);ok=1;if(o){const d=zlib.deflateSync(o,{level:9});fs.mkdirSync(`out/vector/${z}/${x}`,{recursive:true});fs.writeFileSync(f,d);n++;b+=d.length;(by[z]??=[0,0])[0]++;by[z][1]+=d.length;}}catch(e){if(k===4){bad.push(j);console.log(String(e).slice(0,100));}await new Promise(r=>setTimeout(r,800*(k+1)));}
 if(n%500===0)console.log(n,b,(Date.now()-t0)/1e3|0);}}
await Promise.all(Array.from({length:10},run));console.log('done',n,b,'raw',raw,by,'bad',bad.length,(Date.now()-t0)/1e3|0);
