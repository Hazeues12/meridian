import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import puppeteer from 'puppeteer-core';
const root=resolve('dist/web');
const server=createServer(async(req,res)=>{
 try{const path=new URL(req.url,'http://localhost').pathname,file=resolve(root,'.'+(path==='/'?'/index.html':path));
 if(!file.startsWith(root+'/'))throw Error();
 res.setHeader('Content-Type',file.endsWith('.html')?'text/html':file.endsWith('.json')?'application/json':file.endsWith('.js')?'text/javascript':'application/octet-stream');res.end(await readFile(file));
 }catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 const args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-certificate-errors'];
 if(process.env.HTTPS_PROXY)args.push('--proxy-server='+new URL(process.env.HTTPS_PROXY).origin);
 browser=await puppeteer.launch({executablePath:process.env.CHROME??'/usr/bin/chromium',args});
 const url=process.env.MERIDIAN_URL??'http://127.0.0.1:'+server.address().port+'/';
 for(const mobile of [false,true]){
  const p=await browser.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(/Shader Error|VALIDATE_STATUS|WebGLProgram/.test(e.text()))errors.push(e.text())});
  await p.setViewport(mobile?{width:390,height:720,isMobile:true,hasTouch:true}:{width:1060,height:630});
  await p.goto(url+'?touch='+Number(mobile),{waitUntil:'domcontentloaded'});
  await p.waitForFunction('window.__meridian?.ui',{timeout:90000});
  await p.evaluate(()=>{
   const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.director.nextSpawn=1e9;g.ui.setOpen(null);g.terrain.drape.aerial=false;g.weather.useLive=false;
   g.teleport(62.00705,-6.7713,46);g.clock.lon=-6.7713;g.clock.setLocalHour(13);
  });
  await p.waitForFunction(()=>{
   const g=__meridian;for(let i=0;i<4;i++)g.step(.035);
   const c=g.stream.coverageAt(62.00705,-6.7713);
   return c.roads>0&&Number.isFinite(g.elev.sample(62.00705,-6.7713));
  },{timeout:30000,polling:200});
  const d=await p.evaluate(()=>{
   const g=__meridian,f=g.fs;for(let i=0;i<50;i++)g.step(.035);
   const a=g.frame.toLocal(62.00705,-6.7713);
   g.camera.position.set(a.x,13,a.z);g.camera.lookAt(a.x+31,2,a.z);
   g.avatar.root.visible=false;document.querySelector('#mhud').style.display='none';
   g.gfx.render(g.sky.uniforms.uNight.value);
   return {map:g.terrain.coast.active,enabled:g.water.uniforms.uCoastEnabled.value,
    shore:[[62.00705,-6.7713],[62.0069,-6.7663],[62.02,-6.78]].map(([a,b])=>[g.hf.heightAt(a,b),g.hf.isLand(a,b)]),
    calls:g.renderer.info.render.calls};
  });
  assert.equal(d.map,'torshavn');assert.equal(d.enabled,1);
  assert.ok(d.shore[0][0]<0&&!d.shore[0][1]&&d.shore[1][0]<0&&!d.shore[1][1]&&d.shore[2][0]>.5&&d.shore[2][1]);
  const path='/tmp/torshavn-'+(mobile?'phone':'desktop')+'.png';
  await p.screenshot({path});
  // Switching to the previously fixed Miami shore must not reuse the Faroese mask.
  const next=await p.evaluate(()=>{const g=__meridian;g.teleport(25.78,-80.17,46);g.step(.033);return g.terrain.coast.active;});
  assert.equal(next,'miami');assert.deepEqual(errors,[]);console.log(mobile?'Phone':'Desktop',d,path);
  await p.close();
 }
}finally{await browser?.close();server.close();}
