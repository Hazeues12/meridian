import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import puppeteer from 'puppeteer-core';

const browser=await puppeteer.launch({executablePath:process.env.CHROME??'/usr/bin/chromium',
 args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const p=await browser.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.setViewport({width:390,height:690,isMobile:true,hasTouch:true});
 await p.setOfflineMode(true);
 await p.goto(pathToFileURL(resolve(process.argv[2]??'dist/meridian-claude.html')).href+'?touch=1');
 await p.waitForFunction('window.__meridian?.ui',{timeout:90000});
 await p.evaluate(()=>{
  const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.director.nextSpawn=1e9;
  for(const w of [...g.net.workers])g.net._drop(w);
 });
 const queries=[
  ['Saguache Colorado','Saguache, Colorado'],
  ['Llanidloes Wales','Llanidloes, Wales'],
  ['Murchison New Zealand','Murchison, Tasman, New Zealand'],
  ['Chamonix','Chamonix-Mont-Blanc'],
  ['ᐃᖃᓗᐃᑦ','Reviewed spot: Four Corners area'],
  ['سيدي بوزيد','Reviewed spot: Central Sidi Bouzid'],
 ];
 for(const [query,label] of queries){
  const labels=await p.evaluate(q=>{
   const g=__meridian;g.ui.setOpen('map');
   const input=document.querySelector('[aria-label="Find a place or coordinates"]');
   input.value=q;input.dispatchEvent(new Event('input',{bubbles:true}));
   return [...input.parentElement.parentElement.querySelectorAll('button')].map(b=>b.textContent);
  },query);
  assert.ok(labels.some(t=>t.includes(label)),query+' '+JSON.stringify(labels.slice(-5)));
 }
 await p.evaluate(()=>{
  const g=__meridian;g.ui.setOpen(null);g.ui.setOpen('map');
  const input=document.querySelector('[aria-label="Find a place or coordinates"]');
  input.value='Murchison New Zealand';input.dispatchEvent(new Event('input',{bubbles:true}));
  [...document.querySelectorAll('button')].find(b=>b.textContent==='Murchison, Tasman, New Zealand').click();
 });
 const spawn=await p.evaluate(()=>({lat:__meridian.state.hero.lat,lon:__meridian.state.hero.lon}));
 assert.deepEqual(spawn,{lat:-41.805558,lon:172.32797});
 await p.waitForFunction(()=>{
  const g=__meridian;g.step(.033);const r=g.stream.tileAt(-41.805558,172.32797)[0];
  return r?.tile.stats.addedFromLINZ&&g.city.recs.get(r.key)?.cell?.bMesh;
 },{timeout:50000,polling:100});
 const cover=await p.evaluate(()=>__meridian.stream.coverageAt(-41.805558,172.32797));
 assert.ok(cover.roads>0&&cover.localFootprints>0);
 console.log('Offline Map search and Murchison arrivals:',cover);
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
