import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';

const browser=await puppeteer.launch({executablePath:process.env.CHROME??'/usr/bin/chromium',
 args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const route=[['Chicago',41.881,-87.632],['Los Angeles',34.0522,-118.2437],['Chicago return',41.881,-87.632]];
try{
 const p=await browser.newPage(),errors=[];
 p.on('error',e=>errors.push(e.message));p.on('pageerror',e=>errors.push(e.message));
 p.on('console',e=>{if(/Shader Error|VALIDATE_STATUS|WebGLProgram/.test(e.text()))errors.push(e.text());});
 await p.setViewport({width:390,height:710,isMobile:true,hasTouch:true});
 await p.setRequestInterception(true);p.on('request',r=>/^https?:/.test(r.url())?r.abort():r.continue());
 await p.goto(pathToFileURL(resolve(process.argv[2]??'dist/meridian.html')).href+'?touch=1');
 await p.waitForFunction('window.__meridian?.city',{timeout:90000});
 await p.evaluate(()=>{
  const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.director.nextSpawn=1e8;
  window.losses=0;g.canvas.addEventListener('webglcontextlost',()=>window.losses++);
 });
 for(const [name,lat,lon] of route){
  await p.evaluate((lat,lon)=>{const g=__meridian;g.teleport(lat,lon,35);g.ui.setOpen(null);},lat,lon);
  await p.waitForFunction(()=>{
   const g=__meridian;for(let i=0;i<5;i++)g.step(.04);
   return g.stream.near(g.fs.x,g.fs.z,350).some(r=>g.city.recs.get(r.key)?.cell?.roads);
  },{timeout:65000,polling:150});
  const r=await p.evaluate(()=>{
   const g=__meridian,first=g.state.stats.distance;
   g.input.touch.throttle=1;
   for(let i=0;i<60;i++)g.step(1/30);
   g.input.touch.throttle=0;
   g.gfx.render(g.sky.uniforms.uNight.value);
   return {chunks:g.terrain.chunks.size,inflight:g.terrain.drapeInflight,
    distance:g.state.stats.distance-first,losses,tiles:g.city.recs.size};
  });
  assert.ok(r.chunks>0&&r.tiles>0&&r.distance>15,JSON.stringify(r));
  assert.ok(r.inflight<=2,JSON.stringify(r));
  assert.equal(r.losses,0);
  console.log(name,r);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
