// Standalone or hosted full game. Start an actual mission, switch to dispatch,
// navigate by coordinates, persist the new destination, and resume the story.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
const target=process.argv[2]||'dist/meridian.html',url=/^https?:/.test(target)?target:pathToFileURL(resolve(target)).href;
const args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'];
if(process.env.TEST_PROXY)args.push('--proxy-server='+process.env.TEST_PROXY,'--ignore-certificate-errors');
const browser=await puppeteer.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args});
try {
  const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
  const ready=async()=>{await page.waitForFunction('window.__meridian?.ui && window.__meridian.buildings.count>0',{timeout:120000});await page.evaluate(()=>{const g=window.__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.director.nextSpawn=1e9;g.kits.apply({archetype:'paragon',created:true});});};
  const menu=tab=>page.evaluate(tab=>{const g=window.__meridian;if(g.ui.open!=='menu')g.ui.setOpen('menu');g.ui.tab=tab;g.ui.renderMenu();},tab);
  const map=()=>page.evaluate(()=>{const g=window.__meridian;if(g.ui.open!=='map')g.ui.setOpen('map');});
  const clickText=text=>page.evaluate(text=>{const el=[...document.querySelectorAll('button')].find(e=>e.textContent===text&&e.getClientRects().length);if(!el)throw Error('missing visible button '+text);el.click();},text);
  const hud=()=>page.evaluate(()=>{const g=window.__meridian;g.ui._objective();return{title:g.ui.objTitle.textContent,goal:g.ui.objGoal.textContent,meta:g.ui.objMeta.textContent,bar:g.ui.objBar.wrap.style.visibility,route:g.nav.to,auto:g.nav.auto,tracked:g.ui.trackedRescue,arc:g.arcs.s.id,step:g.arcs.s.step};});
  await page.goto(url);await ready();
  await menu('missions');
  await page.evaluate(()=>{const start=[...document.querySelectorAll('button')].find(e=>e.textContent==='Start'&&e.getClientRects().length&&e.parentElement.textContent.includes('Rising Water'));if(!start)throw Error('Mission Start missing');start.click();});
  let r=await hud();assert.match(r.title,/Rising Water/);assert.equal(r.route.source,'story');assert.equal(r.bar,'hidden');assert.match(r.meta,/ETA/);
  // Request real local rescue while mission remains active; the selected route must turn off.
  await menu('dispatch');await page.locator('#request-rescue').click();
  await page.evaluate(()=>{const g=window.__meridian;for(let i=0;i<3;i++)g.step(.1);});
  r=await hud();assert.equal(r.arc,'undertow');assert.equal(r.route,null);assert.ok(r.tracked);assert.match(r.title,/Structural collapse/);assert.equal(r.bar,'visible');
  await map();
  await page.locator('input[aria-label="Find a place or coordinates"]').fill('48.85, 2.35');
  await clickText('Autopilot');
  r=await hud();assert.equal(r.tracked,null);assert.equal(r.route.source,'travel');assert.equal(r.auto,true);assert.match(r.title,/To 48.85, 2.35/);assert.equal(r.bar,'hidden');
  // An automatic new alert cannot take over the active route.
  await page.evaluate(()=>{const g=window.__meridian;g.ui.trackedRescue=g.director.active()[0]?.id;});
  r=await hud();assert.equal(r.tracked,null);assert.match(r.title,/To 48.85, 2.35/);
  await map();assert.match(await page.locator('#active-route').map(e=>e.textContent).wait(),/Autopilot destination/);
  await page.locator('#manual-route').click();assert.equal((await hud()).auto,false);
  // Restart while a waypoint is selected: destination stays, autopilot never restarts.
  await page.evaluate(()=>{const g=window.__meridian;g.nav.auto=true;g.save();});
  await page.reload({waitUntil:'domcontentloaded'});await ready();
  r=await hud();assert.equal(r.auto,false);assert.equal(r.route.source,'travel');assert.match(r.title,/To 48.85, 2.35/);assert.equal(r.arc,'undertow');
  await map();await page.locator('#cancel-route').click();
  r=await hud();assert.equal(r.route,null);assert.match(r.meta,/Show me the way/);
  await menu('missions');await clickText('Show me the way');r=await hud();assert.equal(r.route.source,'story');assert.match(r.title,/Rising Water/);
  await page.reload({waitUntil:'domcontentloaded'});await ready();
  r=await hud();assert.equal(r.route.source,'story');assert.match(r.title,/Rising Water/);
  await menu('missions');await clickText('Give up');
  assert.equal((await hud()).arc,'undertow');assert.ok(await page.evaluate(()=>[...document.querySelectorAll('button')].some(e=>e.textContent==='Confirm give up (progress lost)')));
  await clickText('Switch mission');
  assert.equal((await hud()).arc,'undertow'); // one accidental tap cannot replace the active quest
  await page.evaluate(()=>window.__meridian.ui.setOpen(null));
  console.log('✓ Start story → request rescue → coordinate autopilot → manual → reload → cancel → resume story → reload');
  // Fast travel does not resurrect a previous user-route autopilot.
  await page.evaluate(()=>{const g=window.__meridian;g.nav.set('Paris',48.85,2.35,true);g.teleport(40.758,-73.9855,260);});
  r=await hud();assert.equal(r.route,null);assert.equal(r.auto,false);assert.equal(r.arc,'undertow');
  console.log('✓ Fast travel cancels an unrelated route without abandoning the mission');
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
