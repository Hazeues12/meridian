import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import puppeteer from 'puppeteer-core';
const root=resolve('dist/web'),live=process.argv[2];
const server=createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://localhost').pathname,p=resolve(root,'.'+(u==='/'?'/index.html':u));
 if(!p.startsWith(root+'/'))throw Error('path');
 res.setHeader('Content-Type',p.endsWith('.html')?'text/html':p.endsWith('.json')?'application/json':'application/octet-stream');res.end(await readFile(p));
}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
if(live&&process.env.TEST_PROXY)args.push('--proxy-server='+process.env.TEST_PROXY,'--ignore-certificate-errors');
const browser=await puppeteer.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args});
try{
 const p=await browser.newPage(),errors=[],photos=[];p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(/https:\/\/(thumb|upload)\.wikimedia\.org\//.test(r.url()))photos.push(r.url());});
 await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
 await p.goto(live||'http://127.0.0.1:'+server.address().port+'/',{waitUntil:'domcontentloaded'});
 await p.waitForFunction('window.__meridian?.ui&&window.__meridian?.stream',{timeout:120000});
 await p.evaluate(()=>{const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.director.nextSpawn=1e9;g.ui.setOpen('map');document.querySelector('#world-reference-audit').open=true;});
 await p.waitForSelector('#reference-detail #visit-reference');
 for(const [country,expected,lat,lon] of [['curacao','Willemstad',12.10614,-68.9342],['maldives','Malé',4.175,73.5083],['greenland','Qaanaaq',77.46667,-69.23056]]){
  await p.evaluate(country=>{const g=__meridian;if(g.ui.open!=='map')g.ui.setOpen('map');
   const panel=document.querySelector('#world-reference-audit');panel.open=true;
   // Render the lazily opened control before entering a query.
   panel.dispatchEvent(new Event('toggle'));const q=document.querySelector('#reference-query');q.value=country;q.dispatchEvent(new Event('input',{bubbles:true}));
  },country);
  await p.waitForFunction(expected=>document.querySelector('#reference-detail')?.textContent.includes(expected),{},expected);
  const state=await p.$eval('#reference-detail',e=>({text:e.textContent,overflow:e.scrollWidth-e.clientWidth}));
  assert.match(state.text,/Arrival point corrected/);assert.ok(state.overflow<2,JSON.stringify(state));assert.equal(photos.length,0,'no image request until explicit action');
  if(process.env.REF_SHOT&&country==='curacao')await p.screenshot({path:process.env.REF_SHOT});
  await p.click('#visit-reference');
  await p.waitForFunction(([lat,lon])=>{const g=__meridian;for(let i=0;i<4;i++)g.step(.04);
   const c=g.stream.coverageAt(lat,lon);return c.roads>0&&c.buildings>0&&Math.abs(g.state.hero.lat-lat)<.01&&Math.abs(g.state.hero.lon-lon)<.01;
  },{timeout:90000,polling:140},[lat,lon]);
  const info=await p.evaluate(([lat,lon])=>{const g=__meridian;return {...g.stream.coverageAt(lat,lon),lat:g.state.hero.lat,lon:g.state.hero.lon};},[lat,lon]);
  console.log(expected,JSON.stringify(info));
 }
 await p.evaluate(()=>{const g=__meridian;g.ui.setOpen('map');const panel=document.querySelector('#world-reference-audit');panel.open=true;panel.dispatchEvent(new Event('toggle'));const q=document.querySelector('#reference-query');q.value='yemen';q.dispatchEvent(new Event('input',{bubbles:true}));});
 await p.waitForSelector('#show-reference-photo');await p.click('#show-reference-photo');
 await p.waitForFunction('document.querySelector("#reference-photo-holder img") || document.querySelector("#reference-photo-holder").textContent.includes("unavailable")');
 console.log('Photo load explicitly requested, source link persists',await p.$eval('#reference-detail',e=>!!e.querySelector('a[href*="commons.wikimedia.org"]')));
 assert.deepEqual(errors,[]);
}finally{await browser.close();server.close();}
