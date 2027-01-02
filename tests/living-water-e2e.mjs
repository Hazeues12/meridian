import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import puppeteer from 'puppeteer-core';
import {PNG} from 'pngjs';
const url=pathToFileURL(resolve(process.argv[2]??'dist/meridian.html')).href;
const browser=await puppeteer.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 for(const phone of [false,true]){
  const page=await browser.newPage(),errors=[];
  await page.setViewport(phone?{width:390,height:844,isMobile:true,hasTouch:true}:{width:860,height:550});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/WebGLProgram|THREE.*shader(?!_compile)|ERROR: 0:[0-9]+/i.test(m.text()))errors.push(m.text().slice(0,1600))});
  await page.setRequestInterception(true);page.on('request',r=>/^https?:/.test(r.url())?r.abort():r.continue());
  await page.goto(url+(phone?'?touch=1':'?touch=0'));await page.waitForFunction('window.__meridian?.waterShelf',{timeout:90000});
  await page.evaluate(()=>{const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.ui.setOpen('map');});
  const open=async id=>{const s='[data-water-watch='+id+']';if(phone)await page.tap(s);else await page.click(s);};
  await open('shallows');
  await page.waitForFunction(()=>{const g=__meridian;g.clock.lon=g.state.hero.lon;g.clock.setLocalHour(12);g.step(.028);return g.waterShelf.fishOn>=2},{timeout:26000});
  const state=await page.evaluate(()=>{
   const g=__meridian,w=g.waterShelf,shot=()=>{g.gfx.render(g.sky.uniforms.uNight.value);return g.canvas.toDataURL().split(',')[1]};
   const a=shot(),pre=w.fish.find(f=>f.rig.root.visible)?.rig.root.position.clone();
   for(let i=0;i<36;i++)g.step(.022);
   const dist=pre.distanceTo(w.fish.find(f=>f.rig.root.visible).rig.root.position);
   const b=shot(),pass={cells:w.count,fish:w.fishOn,bed:w.bed.visible,dist,alpha:w.surface.material.transparent};
   w.fauna.visible=false;
   const noFish=shot();
   w.fauna.visible=true;return {a,b,noFish,pass};
  });
  assert.ok(state.pass.cells>400&&state.pass.fish>=2&&state.pass.dist>.2&&state.pass.bed&&state.pass.alpha,JSON.stringify(state.pass));
  const a=PNG.sync.read(Buffer.from(state.a,'base64')),b=PNG.sync.read(Buffer.from(state.b,'base64')),nf=PNG.sync.read(Buffer.from(state.noFish,'base64'));
  const changed=(u,v)=>{let n=0;for(let i=0;i<u.data.length;i+=4){if(Math.abs(u.data[i]-v.data[i])+Math.abs(u.data[i+1]-v.data[i+1])+Math.abs(u.data[i+2]-v.data[i+2])>15)n++;}return n;};
  const fishPixels=changed(b,nf),waves=changed(a,b);
  assert.ok(waves>1000&&fishPixels>=8,JSON.stringify({waves,fishPixels}));
  if(!phone)writeFileSync('/tmp/mer-shallows-visible.png',Buffer.from(state.b,'base64'));
  console.log(phone?'Touch':'Desktop','shallows',state.pass,{waves,fishPixels});
  await page.evaluate(()=>__meridian.ui.setOpen('map'));await open('swell');
  await page.evaluate(()=>{const g=__meridian;g.clock.lon=g.state.hero.lon;g.clock.setLocalHour(12);for(let i=0;i<10;i++)g.step(.03);g.ui.tab='options';g.ui.setOpen('menu');});
  const button='#weather-storm-front';
  await page.waitForSelector(button);
  if(phone)await page.tap(button);else await page.click(button);
  const storm=await page.evaluate(()=>{
   const g=__meridian,controller=g.weather;
   for(let i=0;i<151;i++)g.step(.1);
   g.gfx.render(g.sky.uniforms.uNight.value);
   const report={rain:controller.wet,wind:controller.windSpeed,roughness:g.water.roughness,preset:controller.source,active:g.waterShelf.active,
    before:g.canvas.toDataURL().split(',')[1]};
   for(let i=0;i<152;i++)g.step(.1);
   return {...report,ended:controller.front===null};
  });
  assert.ok(storm.active&&storm.rain>.35&&storm.wind>9&&storm.roughness>.55&&storm.preset==='weather demo'&&storm.ended,JSON.stringify({...storm,before:undefined}));
  if(!phone)writeFileSync('/tmp/mer-storm-swell.png',Buffer.from(storm.before,'base64'));
  console.log(phone?'Touch':'Desktop','storm',JSON.stringify({...storm,before:undefined}));
  assert.deepEqual(errors,[]);
  await page.close();
 }
}finally{await browser.close()}
