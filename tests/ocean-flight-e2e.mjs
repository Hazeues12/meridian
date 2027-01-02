import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import puppeteer from 'puppeteer-core';
import {PNG} from 'pngjs';
const url=pathToFileURL(resolve(process.argv[2]??'dist/meridian.html')).href;
const browser=await puppeteer.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 for(const phone of [false,true]){
  const p=await browser.newPage(),errors=[];
  await p.setViewport(phone?{width:390,height:844,isMobile:true,hasTouch:true}:{width:860,height:550});
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(/WebGLProgram|THREE.*shader(?!_compile)|ERROR: 0:[0-9]+/i.test(m.text()))errors.push(m.text().slice(0,850))});
  await p.setRequestInterception(true);
  p.on('request',r=>/^https?:/.test(r.url())?r.abort():r.continue());
  await p.goto(url+(phone?'?touch=1':'?touch=0'));
  await p.waitForFunction('window.__meridian?.underwater',{timeout:90000});
  await p.evaluate(()=>{const g=window.__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.ui.setOpen('map');});
  const at='[data-ocean-flight=atlantic]';
  if(phone)await p.tap(at);else await p.click(at);
  await p.waitForFunction('window.__meridian.ui.open===null',{timeout:10000});
  const step=n=>p.evaluate(n=>{const g=window.__meridian;for(let k=0;k<n;k++)g.step(.033)},n);
  const touch=async(label)=>{
   const box=await p.evaluate(label=>{
     const b=[...document.querySelectorAll('#mtouch b')].find(el=>el.textContent===label),r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2];
   },label);
   await p.touchscreen.touchStart(...box);
  };
  if(phone)await touch('Down');else await p.keyboard.down('c');await step(65);
  if(phone)await p.touchscreen.touchEnd();else await p.keyboard.up('c');
  const dive=await p.evaluate(()=>{
   const g=window.__meridian;g.gfx.render(g.sky.uniforms.uNight.value);
   return {active:g.underwater.active,d:g.fs.depth,camera:g.camera.position.y,floor:g.env.oceanBed(g.fs.x,g.fs.z),png:g.canvas.toDataURL().split(',')[1]};
  });
  assert.ok(dive.active&&dive.d>5&&dive.camera<0&&dive.d<-dive.floor,JSON.stringify({...dive,png:undefined}));
  const shot=PNG.sync.read(Buffer.from(dive.png,'base64')),shades=new Set();
  for(let i=0;i<shot.data.length;i+=160)shades.add((shot.data[i]>>4)+16*(shot.data[i+1]>>4)+256*(shot.data[i+2]>>4));
  assert.ok(shades.size>8,'visible underwater frame');
  if(!phone)writeFileSync('/tmp/mer-ocean-dive-qa.png',Buffer.from(dive.png,'base64'));
  if(phone)await touch('Up');else await p.keyboard.down('Space');await step(115);
  if(phone)await p.touchscreen.touchEnd();else await p.keyboard.up('Space');
  assert.ok(await p.evaluate(()=>{const g=window.__meridian;return !g.underwater.active&&g.fs.depth===0&&g.fs.y>1}));
  if(!phone){
   const r=await p.evaluate(()=>{
    const g=window.__meridian;
    g.teleport(40.35,-73.72,27);g.fs.tier=4;g.fs.vy=-2200;g.aim.pitch=-1.2;
    g.input.hold('KeyW');g.step(.052);g.input.release('KeyW');
    const big=g.waterAction.pulses.some(q=>q.big);
    const depth=g.fs.depth;
    Object.assign(g.fs,{y:1.37,vx:0,vy:0,vz:-310,tier:2,mode:'fly'});
    g.aim.pitch=0;g.aim.yaw=0;
    g.input.hold('KeyW');g.step(.033);g.input.release('KeyW');
    const wake=g.waterAction.wakes.length, pulse=g.waterAction.pulses[0];
    g.camera.position.set(pulse.x+27,50,pulse.z+75);g.camera.lookAt(pulse.x,0,pulse.z);
    g.underwater.update(0,g.camera.position,g.state.hero,g.fs,g.water,g.env,g.waterAction);
    const capture=()=>{g.gfx.render(g.sky.uniforms.uNight.value);return g.canvas.toDataURL().split(',')[1]};
    const action=capture();
    g.waterAction.reset();g.water.playerResponse(g.waterAction,false);
    const calm=capture();
    return {big,depth,wake,action,calm};
   });
   assert.ok(r.big&&r.depth>0&&r.wake>0,JSON.stringify({big:r.big,depth:r.depth,wake:r.wake}));
   const act=PNG.sync.read(Buffer.from(r.action,'base64')),calm=PNG.sync.read(Buffer.from(r.calm,'base64'));
   let changed=0;for(let k=0;k<act.data.length;k+=20)if(Math.abs(act.data[k]-calm.data[k])+Math.abs(act.data[k+1]-calm.data[k+1])+Math.abs(act.data[k+2]-calm.data[k+2])>6)changed++;
   assert.ok(changed>60,`visible wave or wake: ${changed} changed pixels`);
   writeFileSync('/tmp/mer-ocean-impact-qa.png',Buffer.from(r.action,'base64'));
   console.log('Desktop ocean impact and channel:',JSON.stringify({big:r.big,depth:r.depth,wake:r.wake,changed}));
  }
  assert.deepEqual(errors,[]);
  console.log(phone?'Phone inputs':'Desktop inputs',JSON.stringify({...dive,png:undefined}));
  await p.close();
 }
}finally{await browser.close()}
