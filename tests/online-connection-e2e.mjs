// Local-only socket fixture in the real phone-width game UI. No public online traffic.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const browser=await puppeteer.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-dev-shm-usage',...(process.env.TEST_PROXY?['--proxy-server='+process.env.TEST_PROXY]:[])],protocolTimeout:180000});
try{
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
 const target=process.argv[2]||'dist/meridian.html';const url=new URL(target.startsWith('https:')?target:pathToFileURL(resolve(target)).href);url.searchParams.set('touch','1');url.searchParams.set('light','1');url.searchParams.set('nocreator','1');
 await page.goto(url.href,{timeout:120000});await page.waitForFunction('window.__meridian?.online && window.__meridian?.ui',{timeout:180000});
 await page.evaluate(()=>{const g=window.__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.online.stop();window.testSockets=[];g.online.Socket=class{constructor(){this.readyState=0;this.sent=[];this.closed=0;window.testSockets.push(this);}send(s){this.sent.push(JSON.parse(s));}close(){this.closed++;this.readyState=3;this.onclose?.({reason:''});}open(){this.readyState=1;this.onopen?.();}hear(m){this.onmessage?.({data:JSON.stringify(m)});}};g.ui.tab='online';g.ui.setOpen('menu');});
 const click=label=>page.evaluate(label=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent===label&&b.offsetWidth>0);if(!b)throw Error('Missing button '+label);b.click();},label);
 const has=s=>page.waitForFunction(s=>document.body.innerText.includes(s),{timeout:20000},s);
 await click('Join the shared world');await has('Joining…');
 // A response later than the former 1.5-second UI refresh still changes the visible menu.
 await page.evaluate(()=>window.testSockets[0].open());await new Promise(r=>setTimeout(r,1800));await page.evaluate(()=>window.testSockets[0].hear(['w','one','Test Codename']));
 await has('You are in the shared world as Test Codename.');
 await click('Who is playing?');await page.evaluate(()=>window.testSockets[0].hear(['r',[['two','Fixture friend',1,2,'paragon']]]));await has('Fixture friend');
 await click('Leave');await has('Join the shared world');
 await click('Join the shared world');await page.evaluate(()=>window.testSockets[1].open());await has('The shared world did not answer in time. Retrying automatically');
 await click('Cancel reconnect');await page.evaluate(()=>window.testSockets[1].hear(['w','stale','Old']));
 const out=await page.evaluate(()=>({state:window.__meridian.online.state,flag:window.__meridian.state.flags.online,sockets:window.testSockets.length,closed:window.testSockets.map(s=>s.closed),retry:!!window.__meridian.online.again,roster:window.__meridian.online.roster,frameErrors:window.__meridian.guard?.total??0}));
 console.log(JSON.stringify({out,errors}));assert.equal(out.state,'off');assert.equal(out.flag,false);assert.equal(out.sockets,2);assert.deepEqual(out.closed,[1,1]);assert.equal(out.retry,false);assert.equal(out.roster,null);assert.deepEqual(errors,[]);
}finally{await browser.close();}
