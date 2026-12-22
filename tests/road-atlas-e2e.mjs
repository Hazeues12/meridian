import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import puppeteer from 'puppeteer-core';
const root=resolve('dist/web'),fixture=process.env.NYC_ROAD_FIXTURE,hosted=process.argv[2];
const server=createServer(async(req,res)=>{try{
 const path=new URL(req.url,'http://localhost').pathname;
 if(path==='/seed.html'){res.setHeader('Content-Type','text/html');res.end('<html>Local road test</html>');return;}
 const f=resolve(root,'.'+(path==='/'?'/index.html':path));if(!f.startsWith(root+'/'))throw Error();
 res.setHeader('Content-Type',f.endsWith('.html')?'text/html':f.endsWith('.js')?'text/javascript':f.endsWith('.json')?'application/json':'application/octet-stream');res.end(await readFile(f));
}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url=hosted||'http://127.0.0.1:'+server.address().port+'/',args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'];
if(hosted&&process.env.TEST_PROXY)args.push('--proxy-server='+process.env.TEST_PROXY,'--ignore-certificate-errors');
const browser=await puppeteer.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args});
try{
 const p=await browser.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
 if(fixture&&!hosted){
  await p.goto(url+'seed.html');const b=await readFile(fixture);
  await p.evaluate(async b64=>{const buf=Uint8Array.from(atob(b64),s=>s.charCodeAt(0));const key=new URL('__meridian_tiles__/vector/14/4824/6157',location.href).href;await(await caches.open('meridian-world-v1-vector')).put(key,new Response(buf));},b.toString('base64'));
 }
 await p.goto(url,{waitUntil:'domcontentloaded'});await p.waitForFunction('window.__meridian?.ui&&window.__meridian.buildings.count>0',{timeout:120000});
 await p.evaluate(()=>{const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.director.nextSpawn=1e9;g.teleport(40.758,-73.9855,40);});
 await p.waitForFunction(()=>{const g=__meridian;for(let i=0;i<4;i++)g.step(.04);const r=g.stream.tileAt(40.758,-73.9855)[0];return !!r?.roadDetail&&r.tile.stats.serviceRoads>0;},{timeout:120000,polling:150});
 let ny=await p.evaluate(()=>{const g=__meridian,r=g.stream.tileAt(40.758,-73.9855)[0];return {...r.tile.stats,baked:r.tile.baked,footprints:r.blk.n,source:g.stream.coverageAt(40.758,-73.9855).roadSource};});
 assert.equal(ny.baked,true);assert.ok(ny.footprints>100&&ny.serviceRoads>0&&ny.mapOnlyRoads>0);assert.match(ny.source,/OSM detail/);
 console.log('✓ Manhattan: retained baked building slots and enriched actual roads',JSON.stringify(ny));
 const atlas=async()=>{
  await p.evaluate(()=>{const g=__meridian;if(g.ui.open!=='map')g.ui.setOpen('map');const d=document.querySelector('#local-road-atlas').closest('details');d.open=true;});
  await p.waitForFunction(()=>document.querySelector('#local-road-report')?.textContent.includes('service'));
  const r=await p.$eval('#local-road-report',e=>e.textContent);
  assert.match(r,/map-only/);return r;
 };
 console.log('✓ phone atlas',await atlas());
 if(process.env.ROAD_SCREENSHOT)await p.screenshot({path:process.env.ROAD_SCREENSHOT});
 for(const [name,lat,lon] of [['Chicago',41.8781,-87.6298],['Tokyo',35.68124,139.76714],['Nairobi',-1.286389,36.817223]]){
  await p.evaluate((lat,lon)=>{const g=__meridian;g.ui.setOpen(null);g.teleport(lat,lon,50);},lat,lon);
  await p.waitForFunction((lat,lon)=>{const g=__meridian;for(let i=0;i<4;i++)g.step(.04);const r=g.stream.tileAt(lat,lon)[0];return !!r&&r.tile.stats.serviceRoads>0&&r.tile.stats.roads>0;},{timeout:90000,polling:150},lat,lon);
  const row=await p.evaluate((lat,lon)=>{const g=__meridian,r=g.stream.tileAt(lat,lon)[0];return {source:r.tile.stats.roadFeatures,service:r.tile.stats.serviceRoads,extra:r.tile.stats.mapOnlyRoads,restricted:r.tile.stats.restrictedRoads,buildings:r.blk.n};},lat,lon);
  console.log('✓ '+name+' '+JSON.stringify(row)+' · '+await atlas());
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();server.close();}
