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
  page.on('console',m=>{if(/WebGLProgram|THREE.*shader(?!_compile)|ERROR: 0:[0-9]+/i.test(m.text()))errors.push(m.text().slice(0,1300))});
  await page.setRequestInterception(true);page.on('request',r=>/^https?:/.test(r.url())?r.abort():r.continue());
  await page.goto(url+(phone?'?touch=1':'?touch=0'));await page.waitForFunction('window.__meridian?.underwater?.transition',{timeout:90000});
  await page.evaluate(()=>{const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.ui.setOpen('map');});
  const launch='[data-ocean-flight=atlantic]';
  if(phone)await page.tap(launch);else await page.click(launch);
  await page.evaluate(()=>{const g=__meridian;g.clock.lon=g.state.hero.lon;g.clock.setLocalHour(12);g.aim.pitch=-.12;g.step(.034);});
  const touch=async(label)=>{
   const xy=await page.evaluate(label=>{const b=[...document.querySelectorAll('#mtouch b')].find(x=>x.textContent===label),r=b.getBoundingClientRect();return [r.x+r.width*.5,r.y+r.height*.5]},label);
   await page.touchscreen.touchStart(...xy);
  };
  if(phone)await touch('Down');else await page.keyboard.down('c');
  const diving=await page.evaluate(()=>{
   const g=__meridian,s=g.underwater.transition,samples=[],stills={};let maxJump=0,last=g.camera.position.y;
   const frame=()=>{g.gfx.render(g.sky.uniforms.uNight.value);return g.canvas.toDataURL().split(',')[1];};
   stills.air=frame();
   for(let i=0;i<130&&g.fs.depth<7;i++){
    g.step(.025);
    samples.push([s.blend,g.camera.position.y,g.fs.depth,s.splash,g.avatar._swim]);
    if(Math.abs(g.camera.position.y)<4&&Math.abs(last)<6)maxJump=Math.max(maxJump,Math.abs(last-g.camera.position.y));last=g.camera.position.y;
    if(s.blend>.10&&s.blend<.86&&!stills.edge)stills.edge=frame();
   }
   stills.below=frame();
   return {samples,maxJump,stills,bed:g.underwater.column?.bed};
  });
  if(phone)await page.touchscreen.touchEnd();else await page.keyboard.up('c');
  assert.ok(diving.samples.filter(x=>x[0]>.025&&x[0]<.95).length>=4);
  assert.ok(diving.samples.at(-1)[2]>=7&&diving.samples.at(-1)[4]>.50,JSON.stringify(diving.samples.at(-1)));
  assert.ok(diving.maxJump<3.2,'camera step '+diving.maxJump);
  for(const k of ['air','edge','below']){
   assert.ok(diving.stills[k],k);
   const b=Buffer.from(diving.stills[k],'base64'),p=PNG.sync.read(b),colors=new Set();
   for(let j=0;j<p.data.length;j+=144)colors.add((p.data[j]>>4)+16*(p.data[j+1]>>4)+256*(p.data[j+2]>>4));
   assert.ok(colors.size>9,k+': '+colors.size);
   if(!phone)writeFileSync('/tmp/mer-motion-'+k+'.png',b);
  }
  const swim=await page.evaluate(()=>{
   const g=__meridian;g.input.hold('KeyW');for(let i=0;i<9;i++)g.step(.027);
   const a=g.avatar.legL.rotation.x;for(let i=0;i<8;i++)g.step(.027);
   g.input.release('KeyW');return [a,g.avatar.legL.rotation.x,g.avatar._swim];
  });
  assert.ok(Math.abs(swim[0]-swim[1])>.045&&swim[2]>.62);
  if(phone)await touch('Up');else await page.keyboard.down('Space');
  const exit=await page.evaluate(()=>{
   const g=__meridian,s=g.underwater.transition;let film=0,atExit=0;
   for(let i=0;i<190&&g.fs.y<6;i++){g.step(.028);film=Math.max(film,s.film);if(g.fs.depth===0)atExit=Math.max(atExit,s.blend);}
   return {film,atExit,active:g.underwater.active,y:g.fs.y};
  });
  if(phone)await page.touchscreen.touchEnd();else await page.keyboard.up('Space');
  assert.ok(exit.film>.46&&!exit.active&&exit.y>3,JSON.stringify(exit));
  assert.deepEqual(errors,[]);
  console.log(phone?'Touch':'Desktop','transition, swim cycle and exit film',diving.maxJump.toFixed(3),swim.map(x=>x.toFixed(3)),exit);
  await page.close();
 }
}finally{await browser.close()}
