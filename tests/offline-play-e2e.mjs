// Hosted browser build: real service-worker install, failed install + retry,
// explicit repair of evicted files, offline reload, local map and save isolation.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import puppeteer from 'puppeteer-core';
const root=resolve(process.env.BUILD_DIR||'dist/web');
let failFile=true;
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,'http://localhost').pathname;
  if(failFile && path==='/tex/earth-night.jpg'){res.statusCode=503;res.end('test interruption');return;}
  const file=resolve(root,'.'+(path==='/'?'/index.html':path));
  if(!file.startsWith(root+'/'))throw Error('outside build');
  res.setHeader('Content-Type',file.endsWith('.html')?'text/html':file.endsWith('.js')?'text/javascript':file.endsWith('.json')?'application/json':file.endsWith('.jpg')?'image/jpeg':file.endsWith('.png')?'image/png':'application/octet-stream');
  res.end(await readFile(file));
 }catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const hosted=process.argv[2],url=hosted||'http://127.0.0.1:'+server.address().port+'/',scope=new URL(url).origin;
const args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'];
if(hosted&&process.env.TEST_PROXY)args.push('--proxy-server='+process.env.TEST_PROXY,'--ignore-certificate-errors');
const browser=await puppeteer.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args});
try{
 const p=await browser.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
 await p.setRequestInterception(true);
 p.on('request',r=>{void ((!/^https?:/.test(r.url())||new URL(r.url()).origin===scope)?r.continue():r.abort()).catch(()=>{});});
 const ready=()=>p.waitForFunction('window.__meridian?.ui&&window.__meridian.buildings.count>0',{timeout:120000});
 const click=label=>p.evaluate(label=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent===label&&x.getClientRects().length);if(!b)throw Error('Missing '+label);b.click();},label);
 const openMap=()=>p.evaluate(()=>{const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.director.nextSpawn=1e9;if(g.ui.open!=='map')g.ui.setOpen('map');});
 const remap=async()=>{await p.evaluate(()=>__meridian.ui.setOpen(null));await openMap();};
 const readyOffline=()=>p.waitForFunction(()=>[...document.querySelectorAll('button')].some(x=>x.textContent==='Offline pack ready'&&x.disabled),{timeout:210000});
 await p.goto(url+'?creator',{waitUntil:'domcontentloaded'});await ready();
 // Real first launch: name survives character rerender, touch-specific copy and training.
 assert.match(await p.$eval('#mcreate .sub',e=>e.textContent),/left stick/);
 await p.locator('#mcname').fill('A&B <Rin>');
 await p.locator('#mcreate [data-build="heavy"]').click();
 assert.equal(await p.$eval('#mcname',e=>e.value),'A&B <Rin>');
 await p.locator('#mcreate .go').click();
 assert.equal(await p.evaluate(()=>__meridian.state.character.name),'A&B <Rin>');
 assert.match(await p.evaluate(()=>__meridian.ui.toastEl.textContent),/Menu → Controls/);
 await openMap();
 if(!hosted){
  await click('Download for offline play');
  await p.waitForFunction(()=>window.__meridian.ui.mapIn.innerText.includes('Offline download wasn’t verified'),{timeout:210000});
  assert.equal(await p.evaluate(async()=> (await caches.keys()).filter(k=>k.startsWith('meridian-shell-')).length),0);
  failFile=false;
  console.log('✓ interrupted initial install did not promote an incomplete pack');
 }
 await click('Download for offline play');await readyOffline();
 const shell=await p.evaluate(async()=>{const key=(await caches.keys()).find(k=>k.startsWith('meridian-shell-'));const c=await caches.open(key),files=(await c.keys()).map(k=>k.url);return {key,count:files.length,street:files.find(k=>k.includes('/street/')),planet:files.find(k=>k.endsWith('/tex/earth-night.jpg'))};});
 assert.ok(shell.street&&shell.planet&&shell.count>100);
 console.log('✓ offline pack verified',shell.count,'files including street and planet data');
 // Delete one optional-looking but required file from the actual browser cache.
 await p.evaluate(async s=>(await caches.open(s.key)).delete(s.planet),shell);
 await remap();await p.waitForFunction(()=>[...window.__meridian.ui.mapIn.querySelectorAll('button')].some(b=>b.textContent==='Repair offline pack'&&!b.disabled),{timeout:15000});
 await click('Repair offline pack');await readyOffline();
 assert.ok(await p.evaluate(async s=>!!(await(await caches.open(s.key)).match(s.planet)),shell));
 console.log('✓ missing file detected and repaired without reinstalling game progress');
 // Real offline reload in the same browser, not a synthetic fetch-only test.
 await p.setOfflineMode(true);await p.goto(url,{waitUntil:'domcontentloaded'});await ready();await openMap();
 assert.equal(await p.evaluate(()=>__meridian.state.character.name),'A&B <Rin>');
 assert.equal(await p.evaluate(()=>navigator.onLine),false);
 assert.deepEqual(await p.evaluate(async s=>Promise.all([s.street,s.planet].map(u=>fetch(u).then(r=>r.ok))),shell),[true,true]);
 await click('Tokyo');
 await p.waitForFunction(()=>{const g=__meridian;for(let i=0;i<3;i++)g.step(.033);const r=g.stream.coverageAt(35.68124,139.76714);return r.roads>0&&r.buildings>20;},{timeout:60000,polling:160});
 console.log('✓ offline reload retains hero and Tokyo road/building data');
 // Six continents, selected built-in city centers; not an exhaustive world claim.
 for(const [name,lat,lon] of [['Chicago',41.8781,-87.6298],['London',51.5074,-0.1278],['Nairobi',-1.286389,36.817223],['São Paulo',-23.55052,-46.633308],['Sydney',-33.8688,151.2093]]){
  await openMap();await click(name);
  await p.waitForFunction((lat,lon)=>{const g=__meridian;for(let i=0;i<3;i++)g.step(.033);const r=g.stream.coverageAt(lat,lon);return r.roads>0&&r.buildings>20;},{timeout:60000,polling:160},lat,lon);
  console.log('✓ offline mapped city center:',name);
 }
 await openMap();await click('Tokyo');await p.waitForFunction(()=>{const g=__meridian;for(let i=0;i<3;i++)g.step(.033);return g.stream.coverageAt(35.68124,139.76714).roads>0;},{timeout:60000});
 await openMap();
 // Save genuinely available local tiles, even with the network unavailable.
 await click('Save current area');
 await p.waitForFunction(()=>/Saved \d+ of \d+ tiles|Area ready:/.test(window.__meridian.ui.mapIn.innerText),{timeout:120000});
 const pinned=await p.evaluate(async()=> (await(await caches.open('meridian-saved-areas-v1')).keys()).length);
 assert.ok(pinned>0,'expected actual bundled/cached tiles');
 console.log('✓ pinned '+pinned+' real available local tiles offline');
 // Verify map cache clearing is confirmation-gated and never touches the shell or hero.
 await remap();await p.waitForFunction(n=>window.__meridian.ui.mapIn.innerText.includes(n+' / 120 pinned map tiles'),{},pinned);
 await click('Clear saved areas');assert.ok(await p.evaluate(()=>window.__meridian.ui.mapIn.innerText.includes('Confirm clear saved map areas')));
 assert.equal(await p.evaluate(async()=> (await(await caches.open('meridian-saved-areas-v1')).keys()).length),pinned);
 await click('Confirm clear saved map areas');await p.waitForFunction(()=>window.__meridian.ui.mapIn.innerText.includes('Pinned map areas cleared'));
 assert.equal(await p.evaluate(async()=> (await(await caches.open('meridian-saved-areas-v1')).keys()).length),0);
 assert.equal(await p.evaluate(()=>__meridian.state.character.name),'A&B <Rin>');
 assert.ok(await p.evaluate(async s=>!!(await(await caches.open(s.key)).match(s.planet)),shell));
 console.log('✓ confirmed clearing of pinned maps retained hero and base offline pack');
 assert.deepEqual(errors,[]);
}finally{await browser.close();server.close();}
