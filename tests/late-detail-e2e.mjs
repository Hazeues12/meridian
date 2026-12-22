// Use actual public provider bytes but hold back the optional detailed footprints.
// Tests the production decoder, stream, collision index and phone-sized renderer.
import assert from 'node:assert/strict';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import puppeteer from 'puppeteer-core';
import { PMTiles } from 'pmtiles';
import { decodeTile } from '../src/data/tiledecode.js';
import { lon2tx,lat2ty } from '../src/core/tiles.js';
const curl=async(...args)=>(await promisify(execFile)('curl',['-fsSL','--max-time','25','--retry','1',...args],{encoding:'buffer',maxBuffer:5000000})).stdout;
const [map,stac]=await Promise.all(['https://tiles.openfreemap.org/planet','https://stac.overturemaps.org/catalog.json'].map(async u=>JSON.parse(await curl(u))));
const rel=stac.latest??stac.links.filter(l=>l.rel==='child').map(l=>l.href.match(/(\d{4}-\d{2}-\d{2}\.\d+)/)?.[1]).filter(Boolean).sort().at(-1);
const url='https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles/'+rel+'/buildings.pmtiles';
const pm=new PMTiles({getKey:()=>url,getBytes:async(start,len)=>{
 const b=await curl('-r', start+'-'+(start+len-1),url+'?range='+start+'-'+len);
 return {data:b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)};
}});
const stops=process.env.MERIDIAN_WIDE_TEST ? [
 ['Sidi Bouzid',35.038,9.484,800],['Ushuaia',-54.8079,-68.3098,400],['Iqaluit',63.7473,-68.5172,10],
] : [['Sidi Bouzid',35.038,9.484,800]];
const captures=await Promise.all(stops.map(async ([name,lat,lon,min])=>{
 const z=14,x=lon2tx(lon,z),y=lat2ty(lat,z);
 const [base,rich]=await Promise.all([curl(map.tiles[0].replace('{z}',z).replace('{x}',x).replace('{y}',y)),pm.getZxy(z,x,y)]);
 assert.ok(rich?.data,name+' source');
 const reference={lat,lon};
 const preview=decodeTile(base,x,y,z,reference,{overture:new Uint8Array(rich.data),onlyNew:true});
 assert.ok(preview.keys.length>=min);
 assert.equal(preview.arrays.r_class.length,0);
 const combined=decodeTile(base,x,y,z,reference,{overture:new Uint8Array(rich.data)});
 const without=decodeTile(base,x,y,z,reference,{heightsOnly:true});
 assert.equal(combined.keys.length,without.keys.length+preview.keys.length);
 return {name,lat,lon,x,y,min,base:Array.from(base),rich:Array.from(new Uint8Array(rich.data))};
}));
const browser=await puppeteer.launch({executablePath:process.env.CHROME??'/usr/bin/chromium',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const p=await browser.newPage(), errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(/Shader Error|VALIDATE_STATUS|WebGLProgram/.test(m.text()))errors.push(m.text());});
 await p.setViewport({width:390,height:650,isMobile:true,hasTouch:true});
 await p.setOfflineMode(true);
 await p.goto(pathToFileURL(resolve(process.argv[2]??'dist/meridian.html')).href+'?touch=1');
 await p.waitForFunction('window.__meridian?.city',{timeout:95000});
 await p.evaluate(()=>{
  const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;
  g.terrain.drape.aerial=false;g.elev.offline=true;g.elev.ready=async()=>{};
  g.director.nextSpawn=1e9;
  window.losses=0;g.canvas.addEventListener('webglcontextlost',()=>window.losses++);
 },{});
 // Use the production decoder from a small test-only esbuild bundle, running
 // before the same stream path used by worker fetches in production.
 const {build}=await import('esbuild');
 const decoder=await build({stdin:{contents:"import {decodeTile} from './src/data/tiledecode.js'; window.decodeFixture=decodeTile;",resolveDir:resolve('.')},bundle:true,write:false,format:'iife'});
 await p.addScriptTag({content:decoder.outputFiles[0].text});
 for(const cap of captures){
  await p.evaluate(cap=>{
   const g=__meridian;
   g.ui.setOpen('map');
   window.releaseDetail=null;window.requests=0;
   const decode=(x,y,z,origin,extra)=>window.decodeFixture(new Uint8Array(cap.base),x,y,z,origin,extra);
   g.net.get=async(x,y,z,origin)=>{if(x!==cap.x||y!==cap.y)throw Error('unneeded neighbor');return decode(x,y,z,origin,{heightsOnly:true});};
   g.net.getDetail=(x,y,z,origin)=>{window.requests++;return new Promise(resolve=>{window.releaseDetail=()=>resolve(decode(x,y,z,origin,{onlyNew:true,overture:new Uint8Array(cap.rich)}));});};
  },cap);
  await p.type('[aria-label="Find a place or coordinates"]', {'Iqaluit':'ᐃᖃᓗᐃᑦ','Sidi Bouzid':'سيدي بوزيد'}[cap.name]??cap.name);
  await p.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent.startsWith('Reviewed spot:')));
  await p.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.startsWith('Reviewed spot:')).click());
  const spawn=await p.evaluate(()=>({lat:__meridian.state.hero.lat,lon:__meridian.state.hero.lon}));
  assert.deepEqual(spawn,{lat:cap.lat,lon:cap.lon},cap.name+' reviewed location');
  await p.waitForFunction(({lat,lon})=>{const g=__meridian;g.step(.033);const r=g.stream.tileAt(lat,lon)[0];return r?.blk.n>0&&g.city.recs.get(r.key)?.cell?.bMesh&&window.requests===1;},{timeout:35000,polling:100},cap);
  const before=await p.evaluate(({lat,lon})=>{const g=__meridian,r=g.stream.tileAt(lat,lon)[0];return {buildings:r.blk.n,block:r.blk.start,roads:r.tile.arrays.r_class.length,extra:!!r.extra};},cap);
  assert.equal(before.extra,false);assert.ok(before.roads>0);
  await p.evaluate(()=>window.releaseDetail());
  await p.waitForFunction(({lat,lon})=>{const g=__meridian;g.step(.033);const r=g.stream.tileAt(lat,lon)[0];return r?.extra&&g.city.recs.get(r.extra.key)?.cell?.bMesh;},{timeout:35000,polling:100},cap);
  const after=await p.evaluate(({lat,lon})=>{
   const g=__meridian,r=g.stream.tileAt(lat,lon)[0],p=g.frame.toLocal(lat,lon);
   g.camera.position.set(p.x-66,g.terrain.groundAt(p.x,p.z)+110,p.z-40);g.camera.lookAt(p.x+110,g.terrain.groundAt(p.x,p.z),p.z+87);
   g.gfx.render(g.sky.uniforms.uNight.value);
   return {base:r.blk.start,roads:r.tile.arrays.r_class.length,extra:r.extra.blk.n,all:g.stream.coverageAt(lat,lon).buildings,
     triangles:g.gfx.renderer.info.render.triangles,losses:window.losses,loaded:g.stream.detailCount};
  },cap);
  assert.equal(after.base,before.block);assert.equal(after.roads,before.roads);
  assert.equal(after.all,before.buildings+after.extra);
  assert.ok(after.extra>=cap.min&&after.extra<=1250,JSON.stringify(after));
  assert.ok(after.triangles>1000&&after.losses===0,JSON.stringify(after));
  console.log(cap.name,{before,after});
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
