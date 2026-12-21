import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import puppeteer from 'puppeteer-core';

const cities=JSON.parse(readFileSync(new URL('../src/data/offline-cities.json',import.meta.url)));
const towns=JSON.parse(readFileSync(new URL('../src/data/rural-corridors.json',import.meta.url)));
const stops=[...cities.map(c=>[c.name,c.lat,c.lon]),...towns.map(c=>[c.name,...c.town]),['Lower Columbia',46.1825,-123.19]];
const browser=await puppeteer.launch({executablePath:process.env.CHROME??'/usr/bin/chromium',
 args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const p=await browser.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',e=>{if(/Shader Error|VALIDATE_STATUS|WebGLProgram/.test(e.text()))errors.push(e.text());});
 await p.setViewport({width:390,height:710,isMobile:true,hasTouch:true});
 await p.setRequestInterception(true);p.on('request',r=>/^https?:/.test(r.url())?r.abort():r.continue());
 await p.goto(pathToFileURL(resolve(process.argv[2]??'dist/meridian.html')).href+'?touch=1');
 await p.waitForFunction('window.__meridian?.city',{timeout:90000});
 // Deliberately lose the only mobile map worker; bundled starter data must
 // still be usable, and places outside it must stay honest rather than freeze.
 const removed=await p.evaluate(()=>{
  const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.director.ladder=null;
  const n=g.net.workers.length;for(const w of [...g.net.workers])g.net._drop(w);
  return n;
 });
 assert.ok(removed>0);
 for(const [label,lat,lon] of stops){
  await p.evaluate((a,b)=>{const g=__meridian;g.teleport(a,b,45);g.ui.setOpen(null);g.director.nextSpawn=1e8;},lat,lon);
  await p.waitForFunction((a,b)=>{
   const g=__meridian;for(let i=0;i<6;i++)g.step(.048);
   const r=g.stream.tileAt(a,b)[0];
   return r&&g.city.recs.get(r.key)?.cell&&Number.isFinite(g.elev.sample(a,b));
  },{timeout:50000,polling:140},lat,lon);
  const report=await p.evaluate((a,b)=>{
   const g=__meridian,d=g.stream.coverageAt(a,b);
   return {...d,elevation:g.elev.sample(a,b),line:g.ui._mapDetail(),guard:g.guard.total};
  },lat,lon);
  assert.ok(['mapped','open'].includes(report.mode),label+' '+JSON.stringify(report));
  if(label!=='Lower Columbia')assert.ok(report.roads>0,label+' missing roads');
  if(cities.some(c=>c.name===label))assert.ok(report.buildings>20,label+' missing buildings');
  assert.equal(report.guard,0);
  console.log(label,report.mode,report.roads,report.buildings,Math.round(report.elevation));
 }
 await p.evaluate(()=>{const g=__meridian;g.teleport(61.2,-45,700);g.ui.setOpen(null);});
 await p.waitForFunction(()=>{
  const g=__meridian;for(let i=0;i<6;i++)g.step(.05);
  return g.stream.coverageAt(61.2,-45).mode==='overview';
 },{timeout:20000,polling:140});
 const flow=await p.evaluate(()=>{const g=__meridian;g.ui.setOpen('map');return g.ui.mapIn.textContent.includes('Current tile: global overview only');});
 assert.ok(flow,'missing local details must be disclosed in World Map');
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
