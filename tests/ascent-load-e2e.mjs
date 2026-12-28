import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import puppeteer from 'puppeteer-core';
const browser=await puppeteer.launch({executablePath:process.env.CHROME??'/usr/bin/chromium',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
 const p=await browser.newPage(),errors=[];
 p.on('error',e=>errors.push(e.message));p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(/Shader Error|VALIDATE_STATUS|WebGLProgram/.test(e.text()))errors.push(e.text())});
 await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
 await p.setRequestInterception(true);p.on('request',r=>/^https?:/.test(r.url())?r.abort():r.continue());
 await p.goto(pathToFileURL(resolve('dist/meridian.html')).href+'?touch=1&nocreator&light=1',{waitUntil:'domcontentloaded',timeout:150000});
 await p.waitForFunction('window.__meridian?.city && window.__meridian?.stability',{timeout:90000});
 const start=await p.evaluate(()=>{
  const g=__meridian;cancelAnimationFrame(g._raf);g.online.stop();g.ui.setOpen(null);g.skipRender=true;g.director.nextSpawn=1e8;
  g.fs.mode='fly';g.fs.tier=3;g.input.hold('Space');window.losses=0;g.canvas.addEventListener('webglcontextlost',()=>window.losses++);
  return {lat:g.state.hero.lat,lon:g.state.hero.lon,y:g.fs.y,queue:g.terrain.queue.length,inflight:g.stream.inflight,tiles:g.stream.recs.size};
 });
 assert.ok(Math.abs(start.lat-40.7)<1&&Math.abs(start.lon+74)<1,JSON.stringify(start));
 const samples=[];
 for(let i=0;i<22;i++){
  const s=await p.evaluate(()=>{
   const g=__meridian;for(let k=0;k<6;k++)g.step(1/30);
   if(g.ascentLoad){g.gfx.render(g.sky.uniforms.uNight.value);}
   return {height:g.fs.y-g.env.groundAt(g.fs.x,g.fs.z),gate:g.ascentLoad,base:g.stream.inflight,tiles:g.stream.stats.buildings,cells:g.city.stats.cells,terrain:g.terrain.chunks.size,gpu:g.renderer.info.memory.geometries,textures:g.renderer.info.memory.textures,losses,guard:g.guard.total};
  });samples.push(s);if(s.height>650)break;
 }
 assert.ok(samples.some(s=>s.gate),JSON.stringify(samples));
 assert.ok(samples.at(-1).height>100,JSON.stringify(samples.at(-1)));
 assert.ok(samples.some(s=>s.tiles>0),JSON.stringify(samples));
 const finish=await p.evaluate(()=>{
  const g=__meridian;g.input.release('Space');g.fs.vy=0;
  // Controlled low-altitude state to independently verify re-entry (not a claimed flight landing).
  g.fs.y=g.env.groundAt(g.fs.x,g.fs.z)+25;g.step(.033);
  return {gate:g.ascentLoad,base:g.stream.inflight,cells:g.city.stats.cells,losses,guard:g.guard.total};
 });
 console.log(JSON.stringify({start,samples,finish,errors},null,2));
 assert.equal(finish.gate,false);assert.equal(finish.losses,0);assert.equal(finish.guard,0);assert.deepEqual(errors,[]);
}finally{await browser.close();}
