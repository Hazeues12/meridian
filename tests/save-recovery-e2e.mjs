// Exercise real menu actions and reload lifecycle events, not only the save helper.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import puppeteer from 'puppeteer-core';
import { defaultState, exportCode, SAVE_KEY, SAVE_BACKUP_KEY } from '../src/core/save.js';
const browser = await puppeteer.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
try {
  const page=await browser.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
  const url=pathToFileURL(resolve(process.argv[2]||'dist/meridian.html')).href;
  const ready=()=>page.waitForFunction('window.__meridian?.ui',{timeout:120000});
  const options=()=>page.evaluate(()=>{const g=window.__meridian; if(g.ui.open!=='menu')g.ui.setOpen('menu');g.ui.tab='options';g.ui.renderMenu();});
  const click=label=>page.evaluate(label=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent===label);if(!b)throw Error('Missing '+label);b.click();},label);
  const load=()=>page.waitForNavigation({timeout:120000,waitUntil:'domcontentloaded'});
  await page.goto(url); await ready();
  await page.evaluate(()=>{const g=window.__meridian;g.state.stats.saved=11;g.state.character.name='First Hero';if(!g.save())throw Error('Initial save failed');g.state.stats.saved=29;if(!g.save())throw Error('Second save failed');});
  await options();
  const imported=defaultState(); imported.character.name='Imported Hero'; imported.character.created=true; imported.stats.saved=77;
  const code=await exportCode(imported);
  await page.evaluate(code=>{document.querySelector('textarea[placeholder="Paste a save code from another device"]').value=code;window.__oldSet=Storage.prototype.setItem;Storage.prototype.setItem=function(){throw Error('quota');};},code);
  await click('Load pasted code');
  await page.waitForFunction(()=>/Could not load/.test(window.__meridian.ui.toastEl.textContent));
  assert.equal(await page.evaluate(()=>window.__meridian.state.stats.saved),29);
  assert.equal(await page.evaluate(()=>!!window.__meridian._reloadingSave),false);
  await page.evaluate(()=>Storage.prototype.setItem=window.__oldSet);
  const navigation=load(); await click('Load pasted code'); await navigation; await ready();
  assert.deepEqual(await page.evaluate(()=>[window.__meridian.state.character.name,window.__meridian.state.stats.saved]),['Imported Hero',77]);
  console.log('✓ Import survives pagehide, and failed import does not claim success');
  await options(); await click('Restore previous save'); await click('Confirm restore previous save');
  await ready(); // Wait for the actual navigation as the old document is still alive during toast delay.
  await page.waitForFunction(()=>window.__meridian?.state?.stats?.saved===29,{timeout:120000});
  console.log('✓ Restore the last good snapshot via the mobile menu');
  // Simulate corrupt primary left by a killed/wedged browser, prevent the departing tab from writing.
  await page.evaluate(k=>{const g=window.__meridian;g._reloadingSave=true;localStorage.setItem(k,'{damaged');},SAVE_KEY);
  await page.reload({waitUntil:'domcontentloaded'}); await ready();
  assert.equal(await page.evaluate(()=>window.__meridian.state.stats.saved),77);
  assert.match(await page.evaluate(()=>window.__meridian.notice),/Recovered/);
  console.log('✓ Corrupt primary recovered automatically with a visible notice');
  await options();
  await click('Reset save');
  const reset=load(); await click('Click again to erase both local saves'); await reset; await ready();
  const result=await page.evaluate(keys=>({saved:window.__meridian.state.stats.saved,slots:keys.map(k=>localStorage.getItem(k))}),[SAVE_KEY,SAVE_BACKUP_KEY]);
  assert.equal(result.saved,0); assert.deepEqual(result.slots,[null,null]);
  assert.deepEqual(errors,[]);
  console.log('✓ Reset clears both saves and does not resurrect the departing session');
}finally{await browser.close();}
