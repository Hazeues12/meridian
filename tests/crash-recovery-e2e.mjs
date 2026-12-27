// Exercise the actual loss/restoration events, normal reload, and diagnostic log.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import puppeteer from 'puppeteer-core';
const root=resolve(process.env.MERIDIAN_TEST_ROOT||'dist/local');
const server=createServer(async(req,res)=>{
 try{
  const f=resolve(root,'.'+(new URL(req.url,'http://localhost').pathname==='/'?'/index.html':new URL(req.url,'http://localhost').pathname));
  if(!f.startsWith(root+'/'))throw Error();
  res.setHeader('Content-Type',f.endsWith('.html')?'text/html':f.endsWith('.js')?'text/javascript':'application/octet-stream');
  res.end(await readFile(f));
 }catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 const flags=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'];
 if(process.env.TEST_PROXY)flags.push('--proxy-server='+process.env.TEST_PROXY);
 browser=await puppeteer.launch({executablePath:process.env.CHROME??'/usr/bin/chromium',args:flags,protocolTimeout:180000});
 const p=await browser.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
 const url=process.argv[2]||'http://127.0.0.1:'+server.address().port+'/';
 const base=new URL(url).origin;
 await p.setRequestInterception(true);
 p.on('request',r=>/^https?:/.test(r.url())&&!r.url().startsWith(base+'/')?r.abort():r.continue());
 await p.goto(url+(url.includes('?')?'&':'?')+'touch=1&nocreator&light=1',{waitUntil:'domcontentloaded',timeout:150000});
 await p.waitForFunction('window.__meridian?.crashWatch && window.__meridian?.guard',{timeout:150000});
 await p.evaluate(()=>{
  const g=__meridian;g.online.stop();g.ui.setOpen(null);g.crashWatch.started=Date.now()-20000;
  window.lossExt=g.renderer.getContext().getExtension('WEBGL_lose_context');
  if(!lossExt)throw Error('Context loss extension unavailable');
  lossExt.loseContext();
 });
 await p.waitForFunction('window.__meridian._contextLost',{timeout:30000});
 const lost=await p.evaluate(()=>JSON.parse(localStorage.getItem('meridian.session')));
 assert.equal(lost.failure,'webgl-context-lost');
 await p.evaluate(()=>lossExt.restoreContext());
 await p.waitForFunction('!window.__meridian._contextLost',{timeout:60000});
 const recovered=await p.evaluate(()=>{
  const g=__meridian;cancelAnimationFrame(g._raf);
  const log=JSON.parse(localStorage.getItem('meridian.crashes')||'[]');
  return {failure:g.crashWatch.failure??null,recorded:log.length,recovered:log.at(-1)?.recovered??false,tier:g.stability.tier};
 });
 console.log(JSON.stringify({lost:lost.failure,recovered,errors}));
 assert.equal(recovered.failure,null);assert.equal(recovered.recorded,1);assert.equal(recovered.recovered,true);assert.equal(recovered.tier,2);
 await p.reload({waitUntil:'domcontentloaded',timeout:150000});
 await p.waitForFunction('window.__meridian?.crashWatch && window.__meridian?.guard',{timeout:150000});
 const next=await p.evaluate(()=>({crash:!!__meridian.crashWatch.crash,log:JSON.parse(localStorage.getItem('meridian.crashes')||'[]').length,light:localStorage.getItem('meridian.light')}));
 console.log(JSON.stringify({next,errors}));
 assert.deepEqual(next,{crash:false,log:1,light:'1'});assert.deepEqual(errors,[]);
}finally{await browser?.close();server.close();}
