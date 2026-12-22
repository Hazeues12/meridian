// Hosted build: test rapid world travel while external map/terrain requests
// are stalled. The site's verified Japan starter tiles must still work.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import puppeteer from 'puppeteer-core';
import arrivals from '../src/data/japan-arrivals.json' with {type:'json'};
import {lon2tx,lat2ty} from '../src/core/tiles.js';
const root=resolve('dist/web');
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,'http://localhost').pathname;
  const file=resolve(root,'.'+(path==='/'?'/index.html':path));
  if(!file.startsWith(root+'/'))throw Error();
  res.setHeader('Content-Type',file.endsWith('.html')?'text/html':file.endsWith('.json')?'application/json':file.endsWith('.js')?'text/javascript':'application/octet-stream');
  res.end(await readFile(file));
 }catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 const args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-certificate-errors'];
 if(process.env.HTTPS_PROXY)args.push('--proxy-server='+new URL(process.env.HTTPS_PROXY).origin);
 browser=await puppeteer.launch({executablePath:process.env.CHROME??'/usr/bin/chromium',args});
 const p=await browser.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.setViewport({width:390,height:720,isMobile:true,hasTouch:true});
 const url=process.env.MERIDIAN_URL??'http://127.0.0.1:'+server.address().port+'/';
 const scope=new URL(url).origin;
 await p.setRequestInterception(true);
 p.on('request',r=>{
  if(!/^https?:/.test(r.url())||new URL(r.url()).origin===scope){void r.continue().catch(()=>{});return;}
  // Simulate a provider that does not answer, rather than a fast HTTP error.
  setTimeout(()=>{if(!r.isInterceptResolutionHandled())void r.abort().catch(()=>{});},9000).unref?.();
 });
 await p.goto(url+'?touch=1',{waitUntil:'domcontentloaded'});
 await p.waitForFunction('window.__meridian?.ui',{timeout:90000});
 await p.evaluate(()=>{
  const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.director.nextSpawn=1e9;
  g.terrain.drape.aerial=false;g.weather.useLive=false;g.ui.setOpen(null);
  g.teleport(-3.71,-38.53,40);g.step(.033); // unrelated world requests still pending
 });
 const rows=[{name:'Tokyo',lat:35.68124,lon:139.76714},...arrivals];
 for(const a of rows){
  const key=`12/${lon2tx(a.lon,12)}/${lat2ty(a.lat,12)}`;
  await p.evaluate(a=>{
   const g=__meridian;g.ui.setOpen('map');
   const button=[...document.querySelectorAll('button')].find(b=>b.textContent===a.name);
   if(!button)throw Error('Missing map button '+a.name);
   button.closest('details')?.setAttribute('open','');
   button.click();g.step(.033);
  },a);
  const time=Date.now();
  await p.waitForFunction(({a,key})=>{
   const g=__meridian;for(let i=0;i<3;i++)g.step(.033);
   const r=g.stream.coverageAt(a.lat,a.lon);
   return r.roads>0&&r.buildings>0&&g.elev.tiles.get(key)?.state==='ready';
  },{timeout:23000,polling:180},{a,key});
  const row=await p.evaluate(a=>{
   const g=__meridian;g.ui.placeT=0;g.ui.update(.033,{});
   const r=g.stream.coverageAt(a.lat,a.lon);return {...r,lat:g.state.hero.lat,lon:g.state.hero.lon,loc:g.ui.areaS.textContent,errors:g.guard.total};
  },a);
  assert.ok(Math.abs(row.lat-a.lat)<1e-5&&Math.abs(row.lon-a.lon)<1e-5,JSON.stringify(row));
  assert.ok(row.loc.includes('Japan')&&row.errors===0,JSON.stringify(row));
  console.log(a.name,Date.now()-time+' ms',row.roads,row.buildings,row.loc);
 }
 assert.deepEqual(errors,[]);
}finally{await browser?.close();server.close();}
