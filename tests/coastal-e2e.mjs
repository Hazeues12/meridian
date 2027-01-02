import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import puppeteer from 'puppeteer-core';
import {PNG} from 'pngjs';
const url=pathToFileURL(resolve(process.argv[2]??'dist/meridian.html')).href;
const browser=await puppeteer.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
 for(const phone of [false,true]){
  const p=await browser.newPage(),errors=[];
  await p.setViewport(phone?{width:390,height:844,isMobile:true,hasTouch:true}:{width:840,height:530});
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(/WebGLProgram|THREE.*shader(?!_compile)|ERROR: 0:[0-9]+/i.test(m.text()))errors.push(m.text().slice(0,850))});
  await p.setRequestInterception(true);p.on('request',r=>/^https?:/.test(r.url())?r.abort():r.continue());
  await p.goto(url+(phone?'?touch=1':'?touch=0'));
  await p.waitForFunction('window.__meridian?.coastal',{timeout:90000});
  await p.evaluate(()=>{const g=window.__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.ui.setOpen('map');});
  if(phone)await p.tap('#harbor-surge-drill');else await p.click('#harbor-surge-drill');
  await p.waitForFunction('window.__meridian.coastal.grid',{timeout:10000});
  const stats=await p.evaluate(()=>{
   const g=window.__meridian,c=g.coastal;
   g.clock.lon=g.state.hero.lon;g.clock.setLocalHour(12);
   for(let j=0;j<185;j++)g.step(.1);
   const grid=c.grid;
   let best=-1,peak=0,high=0;
   for(let k=0;k<grid.size;k++)if(!grid.sea[k]){
    if(grid.depth[k]>peak){best=k;peak=grid.depth[k];}
    if(grid.floor[k]>6&&grid.depth[k]>.05)high++;
   }
   const x=grid.x0+(best%grid.n)*grid.cell,z=grid.z0+Math.floor(best/grid.n)*grid.cell;
   g.camera.position.set(x-62,57,z+81);g.camera.lookAt(x,1,z);
   const mesh=g.coastalView.mesh;
   const frame=()=>{g.gfx.render(g.sky.uniforms.uNight.value);return g.canvas.toDataURL().split(',')[1]};
   const on=frame();mesh.visible=false;const off=frame();mesh.visible=true;
   const firstWet=grid.wet,firstVolume=grid.volume;
   for(let j=0;j<740;j++)c.advance(.10,{x:0,z:0});
   const drained=c.grid?.volume??0;
   return {firstWet,peak,high,firstVolume,drained,on,off};
  });
  assert.ok(stats.firstWet>30&&stats.peak>1&&stats.high===0&&stats.drained<stats.firstVolume*.45);
  const a=PNG.sync.read(Buffer.from(stats.on,'base64')),b=PNG.sync.read(Buffer.from(stats.off,'base64'));
  let changed=0;for(let k=0;k<a.data.length;k+=28)if(Math.abs(a.data[k]-b.data[k])+Math.abs(a.data[k+1]-b.data[k+1])+Math.abs(a.data[k+2]-b.data[k+2])>6)changed++;
  assert.ok(changed>120,`visible coastal flood: ${changed} changed pixels`);
  if(!phone){
   writeFileSync('/tmp/mer-coastal-qa.png',Buffer.from(stats.on,'base64'));
   const action=await p.evaluate(()=>{
    const g=window.__meridian;g.teleport(40.68285,-74.0295,26);g.fs.tier=4;g.fs.vy=-2200;g.aim.pitch=-1.2;
    g.input.hold('KeyW');g.step(.047);g.input.release('KeyW');
    return {entered:g.impacts.some(e=>e.kind==='water-enter'),coast:g.coastal.event?.label,sea:g.coastal.grid?.seaCount};
   });
   assert.equal(action.entered,true,JSON.stringify(action));
   assert.equal(action.coast,'Impact surge',JSON.stringify(action));
  }
  assert.deepEqual(errors,[]);
  console.log(phone?'Phone coastal drill':'Desktop coastal drill',JSON.stringify({...stats,on:undefined,off:undefined,changed}));
  await p.close();
 }
}finally{await browser.close()}
