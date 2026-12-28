import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import puppeteer from 'puppeteer-core';
import {defaultState,SAVE_KEY} from '../src/core/save.js';
const state=defaultState();
state.character.created=true;state.character.name='Recovery Test';state.stats.saved=42;
const intact={id:11,template:'border',a:'A',b:'B',lat:12,lon:34,tension:20,age:10,resolved:false,outcome:null};
state.world.crises=[null,'junk',[],7,intact];state.world.flags=null;
const target=resolve(process.argv[2]||'dist/meridian.html');
const expectFailure=process.argv.includes('--baseline');
const browser=await puppeteer.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'],protocolTimeout:120000});
try {
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
  await page.evaluateOnNewDocument((key,state)=>{localStorage.setItem(key,JSON.stringify(state));},SAVE_KEY,state);
  await page.setRequestInterception(true);
  page.on('request',r=>/^https?:/.test(r.url())?r.abort():r.continue());
  await page.goto(pathToFileURL(target).href+'?touch=1&nocreator&light=1',{waitUntil:'domcontentloaded',timeout:120000});
  await page.waitForFunction(()=>window.__meridian?.ui||document.body.innerText.includes("Meridian couldn't start"),{timeout:120000});
  const result=await page.evaluate(()=>({started:!!window.__meridian,failed:document.body.innerText.includes("Meridian couldn't start"),message:document.body.innerText.slice(0,250),saved:window.__meridian?.state?.stats?.saved,hero:window.__meridian?.state?.character?.name,crises:window.__meridian?.state?.world?.crises?.map(c=>c.id),flags:window.__meridian?.state?.world?.flags,seq:window.__meridian?.crises?.seq}));
  console.log(JSON.stringify({result,errors}));
  if(expectFailure){assert.equal(result.started,false);assert.equal(result.failed,true);assert.match(result.message,/Cannot read properties of null/);}
  else{assert.equal(result.started,true);assert.equal(result.hero,'Recovery Test');assert.equal(result.saved,42);assert.deepEqual(result.crises,[11]);assert.deepEqual(result.flags,{});assert.equal(result.seq,12);assert.deepEqual(errors,[]);}
}finally{await browser.close();}
