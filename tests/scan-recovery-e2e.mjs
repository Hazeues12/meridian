// Real web build, real bundled images and actual WebGL uploads.
// No calls to public game servers or other sites.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import puppeteer from 'puppeteer-core';
const root=resolve(process.env.MERIDIAN_TEST_ROOT||'dist/web');
const local=createServer(async(req,res)=>{
 try{const f=resolve(root,'.'+(new URL(req.url,'http://localhost').pathname==='/'?'/index.html':new URL(req.url,'http://localhost').pathname));if(!f.startsWith(root+'/'))throw Error();res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':f.endsWith('.webp')?'image/webp':f.endsWith('.json')?'application/json':'application/octet-stream');res.end(await readFile(f));}catch{res.statusCode=404;res.end();}
});
await new Promise(r=>local.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+local.address().port;
let browser;
try{
 const flags=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'];
 if(process.env.TEST_PROXY)flags.push('--proxy-server='+process.env.TEST_PROXY);
 browser=await puppeteer.launch({executablePath:process.env.CHROME??'/usr/bin/chromium',args:flags,protocolTimeout:180000});
 const p=await browser.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
 const url=process.argv[2]||origin+'/';
 const base=new URL(url).origin;
 await p.setRequestInterception(true);
 let scans=0;
 p.on('request',r=>{if(r.url().startsWith(base+'/') && /\/scan\//.test(r.url()))scans++; /^https?:/.test(r.url())&&!r.url().startsWith(base+'/')?r.abort():r.continue();});
 await p.goto(url+(url.includes('?')?'&':'?')+'touch=1&nocreator&light=1',{waitUntil:'domcontentloaded',timeout:120000});
 await p.waitForFunction('window.__meridian?.scans',{timeout:120000});
 const result=await p.evaluate(async()=>{
  const g=__meridian;cancelAnimationFrame(g._raf);g.online.stop();g.skipRender=true;g.ui.setOpen(null);
  const sc=g.scans,wait=ms=>new Promise(r=>setTimeout(r,ms));
  sc.ease(2);while(sc.busy)await wait(20);
  const initial=sc.px;
  sc.ease(1);await sc.load(512);
  // Draw actual frame after loading so the dummy textures are no longer in use.
  g.gfx.render(g.sky.uniforms.uNight.value);
  const loaded={px:sc.px,textures:g.renderer.info.memory.textures};
  sc.ease(2);
  const freed={px:sc.px,textures:g.renderer.info.memory.textures};
  await sc.load(512);const deferred=sc.px;
  sc.ease(1);await sc.load(512);
  g.gfx.render(g.sky.uniforms.uNight.value);
  const reloaded={px:sc.px,textures:g.renderer.info.memory.textures};
  sc.ease(2);return {initial,loaded,freed,deferred,reloaded,failed:sc.failed||null,frameErrors:g.guard?.total??0};
 });
 console.log(JSON.stringify({result,scans,errors}));
 assert.equal(result.initial,0);assert.equal(result.loaded.px,512);assert.equal(result.freed.px,0);assert.equal(result.deferred,0);assert.equal(result.reloaded.px,512);assert.ok(result.loaded.textures-result.freed.textures>=2);assert.ok(result.reloaded.textures<=result.loaded.textures+2);assert.equal(result.failed,null);assert.deepEqual(errors,[]);assert.equal(result.frameErrors,0);
}finally{await browser?.close();local.close();}
