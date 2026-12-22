// Downloads a small set of public reference tiles, then runs the game offline
// against those exact bytes. This tests data→mesh, not real-device frame rate.
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {deflateSync} from 'node:zlib';
import puppeteer from 'puppeteer-core';
import {VectorTile} from '@mapbox/vector-tile';
import {PbfReader} from 'pbf';
import {PHOTO_DISTRICTS} from '../src/data/district-materials.js';
import {lon2tx,lat2ty,wrapTileX} from '../src/core/tiles.js';
const photoDir=process.env.MERIDIAN_PHOTO_AUDIT;
if(photoDir)mkdirSync(photoDir,{recursive:true});
const stops=photoDir ? PHOTO_DISTRICTS.map(d=>[d.id,d.lat,d.lon]) : [
 ['Miami',25.772,-80.191],['Iqaluit',63.7467,-68.5167],['London',51.5075,-.118],
 ['Nuuk',64.175,-51.738],['Ushuaia',-54.805,-68.315],['São Paulo',-23.550,-46.633],
 ['Nairobi',-1.286,36.821],['Sidi Bouzid',35.038,9.484],
 ['Surat',21.19594,72.83023],['Tokyo',35.6813,139.7671],
 ['Chamonix',45.9237,6.8694],['Wellington',-41.286,174.777],
 ['Suva',-18.1414,178.4419],['Apia',-13.834,-171.763],
];
const run=promisify(execFile);
const dir=process.env.WORLD_FIXTURE_DIR??'/tmp/world-audit/tiles';
mkdirSync(dir,{recursive:true});
async function pull(url,f){
 try{return readFileSync(f);}catch{}
 const {stdout}=await run('curl',['-fsSL','--max-time','20','--retry','2',url],{encoding:'buffer',maxBuffer:5e6});
 writeFileSync(f,stdout);return stdout;
}
const tileJson=JSON.parse(await pull('https://tiles.openfreemap.org/planet',dir+'/tilejson'));
const tiles={}, online=[],jobs=[];
for(const [name,lat,lon] of stops)for(const [kind,z] of [['vector',14],['terrain',12]]){
 const x0=lon2tx(lon,z),y0=lat2ty(lat,z);
 for(let iy=-1;iy<=1;iy++)for(let ix=-1;ix<=1;ix++){
  if(kind==='terrain'&&(ix||iy))continue;
  const x=wrapTileX(x0+ix,z),y=y0+iy,key=kind+'/'+z+'/'+x+'/'+y;
  const url=kind==='vector'?tileJson.tiles[0].replace('{z}',z).replace('{x}',x).replace('{y}',y):`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
  jobs.push({name,kind,key,url,center:ix===0&&iy===0});
 }
}
await Promise.all(Array.from({length:12},async()=>{for(let j;(j=jobs.pop());){
 try{
  const b=await pull(j.url,dir+'/'+j.key.replaceAll('/','-'));tiles[j.key]=deflateSync(b).toString('base64');
  if(j.center&&j.kind==='vector'){
   const L=new VectorTile(new PbfReader(b)).layers;
   online.push({name:j.name,roads:L.transportation?.length??0,buildings:L.building?.length??0});
  }
 }catch(e){if(j.center)console.log('provider gap',j.name,j.kind,e.message.slice(0,150));}
}}));
console.log('Online source center tiles',JSON.stringify(online));
assert.equal(online.length,stops.length);
const browser=await puppeteer.launch({executablePath:process.env.CHROME??'/usr/bin/chromium',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const p=await browser.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(/Shader Error|VALIDATE_STATUS|WebGLProgram/.test(m.text()))errors.push(m.text());});
 await p.setViewport({width:390,height:650,isMobile:true,hasTouch:true});
 await p.setOfflineMode(true);
 await p.goto(pathToFileURL(resolve(process.argv[2]??'dist/meridian.html')).href+'?touch=1');
 await p.waitForFunction('window.__meridian?.city',{timeout:90000});
 await p.evaluate(tiles=>{
  const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;
  g.net.get=g.net.getInline.bind(g.net);Object.assign(window.__MERIDIAN_INLINE_MAP__,tiles);
  g.terrain.drape.aerial=false;g.director.nextSpawn=1e9;g.elev.offline=true;
  // Each test exercises full independent altitude/mesh load but does not wait on external services.
  g.elev.ready=async()=>{};
 },tiles);
 for(const [name,lat,lon] of stops){
  const first=await p.evaluate((lat,lon)=>{
   const g=__meridian,t=performance.now();g.teleport(lat,lon,60);
   return {primeMs:performance.now()-t,primeChunks:g.terrain.chunks.size};
  },lat,lon);
  await p.waitForFunction((photo)=>{const g=__meridian;g.step(.033);return [...g.city.recs.values()].some(r=>r.cell?.roads&&(!photo||r.cell.detail===0&&r.cell.bMesh));},{timeout:30000,polling:80},Boolean(photoDir));
  const after=await p.evaluate((lat,lon,photoDir)=>{
   const g=__meridian;g.clock.setLocalHour(13);
   for(let i=0;i<30;i++)g.step(.033);
   const q=g.frame.toLocal(lat,lon),y=g.terrain.groundAt(q.x,q.z);
   if (photoDir) {
    const near=[...g.city.recs.values()].filter(r=>r.cell?.bMesh && r.cell.detail===0);
    let pick=null;
    for(const r of near)for(const i of r.cell.slot.keys()){
     const a=g.buildings.bb,j=i*4,x=(a[j]+a[j+2])/2,z=(a[j+1]+a[j+3])/2,d=Math.hypot(x-q.x,z-q.z);
     const h=g.buildings.top[i]-g.buildings.bot[i],area=(a[j+2]-a[j])*(a[j+3]-a[j+1]);
     if (h>=22||h<3||area>1600||area<25||g.buildings.col[i]||d>800)continue;
     if (!pick||d<pick.d)pick={x,z,d,h};
    }
    const focus=pick??q,ground=g.terrain.groundAt(focus.x,focus.z);
    g.camera.position.set(focus.x-32,ground+17,focus.z+29);
    g.camera.lookAt(focus.x+12,ground+6,focus.z-22);
   } else {
    g.camera.position.set(q.x-55,y+74,q.z+65);g.camera.lookAt(q.x+170,y,q.z-260);
   }
   g.gfx.render(g.sky.uniforms.uNight.value);
   const ll=g.frame.toLL(g.fs.x,g.fs.z);
   return {lat:ll.lat,lon:ll.lon,elevation:y,triangles:g.renderer?.info?.render?.triangles??g.gfx.renderer.info.render.triangles,tiles:g.city.recs.size};
  },lat,lon,Boolean(photoDir));
  if(photoDir)await p.screenshot({path:photoDir+'/'+name+'.png'});
  console.log('Rendered',name,JSON.stringify({...first,...after}));
  assert.ok(Number.isFinite(after.elevation)&&after.triangles>2000);
  assert.ok(Math.abs(after.lat-lat)<.001&&Math.abs(after.lon-lon)<.001);
  if(!process.argv.includes('--baseline'))assert.ok(first.primeChunks<=16);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
