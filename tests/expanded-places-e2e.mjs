// Serve the exact production Pages output locally and use the real touch-sized
// World Map. Set MERIDIAN_URL to repeat against the deployed site.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import puppeteer from 'puppeteer-core';
const dir=resolve('dist/web');
const server=createServer(async(req,res)=>{
 try{
  const uri=new URL(req.url,'http://localhost').pathname;
  const path=resolve(dir,'.'+(uri==='/'?'/index.html':uri));
  if(!path.startsWith(dir+'/'))throw Error();
  const data=await readFile(path);
  if(path.endsWith('.html'))res.setHeader('Content-Type','text/html');
  else if(path.endsWith('.json'))res.setHeader('Content-Type','application/json');
  else if(path.endsWith('.js'))res.setHeader('Content-Type','text/javascript');
  res.end(data);
 }catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-certificate-errors'];
if(process.env.MERIDIAN_URL&&process.env.HTTPS_PROXY)args.push('--proxy-server='+new URL(process.env.HTTPS_PROXY).origin);
const browser=await puppeteer.launch({executablePath:process.env.CHROME??'/usr/bin/chromium',args});
try{
 const p=await browser.newPage(),errors=[],shards=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.url().includes('places-v1'))shards.push(r.url());});
 await p.setViewport({width:390,height:680,isMobile:true,hasTouch:true});
 const url=process.env.MERIDIAN_URL??('http://127.0.0.1:'+server.address().port+'/');
 await p.goto(url+'?touch=1',{waitUntil:'domcontentloaded'});
 await p.waitForFunction('window.__meridian?.ui',{timeout:90000});
 assert.deepEqual(shards,[],'extended names must not be a startup dependency');
 await p.evaluate(()=>{const g=__meridian;cancelAnimationFrame(g._raf);g.ui.setOpen('map');});
 const query=(s)=>p.evaluate(s=>{
  const f=document.querySelector('[aria-label="Find a place or coordinates"]');
  f.value=s;f.dispatchEvent(new Event('input',{bubbles:true}));
 },s);
 for(const [q,label] of [
  ['Llanberis Wales','Llanberis, Wales'],
  ['Biei Hokkaido','Biei, Hokkaido'],
  ['Gunjur Gambia','Gunjur, Western'],
  ['Yungay Peru','Yungay, Ancash'],
 ]){
  await query(q);
  await p.waitForFunction(label=>[...document.querySelectorAll('button')].some(b=>b.textContent.startsWith(label)),{timeout:16000},label);
 }
 // A response from a previous search may not replace a newer coordinate destination.
 await query('Tafraout Morocco');
 await query('29.72, -8.97');
 await p.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='Travel to 29.72, -8.97'));
 await query('Biei Hokkaido');
 await p.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent.startsWith('Biei, Hokkaido')));
 await p.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.startsWith('Biei, Hokkaido')).click());
 const loc=await p.evaluate(()=>[__meridian.state.hero.lat,__meridian.state.hero.lon]);
 assert.deepEqual(loc,[43.58444,142.45972]);
 await p.setOfflineMode(true);await p.evaluate(()=>__meridian.ui.setOpen('map'));
 await query('سيدي بوزيد');
 await p.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='Reviewed spot: Central Sidi Bouzid'));
 assert.ok(shards.length>=5);
 assert.deepEqual(errors,[]);
 console.log('Phone-sized Map: four extended towns, exact Biei travel, offline alias and no startup name downloads.');
}finally{await browser.close();server.close();}
