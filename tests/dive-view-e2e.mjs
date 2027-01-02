import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import puppeteer from 'puppeteer-core';
import {PNG} from 'pngjs';
const url=pathToFileURL(resolve(process.argv[2]??'dist/meridian.html')).href;
const browser=await puppeteer.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
for(const phone of [false,true]){
 const p=await browser.newPage(), errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(/WebGLProgram|THREE.*shader(?!_compile)|ERROR: 0:[0-9]+/i.test(m.text()))errors.push(m.text().slice(0,850))});
 await p.setViewport(phone?{width:390,height:844,isMobile:true,hasTouch:true}:{width:860,height:550});
 await p.setRequestInterception(true);p.on('request',r=>/^https?:/.test(r.url())?r.abort():r.continue());
 await p.goto(url+(phone?'?touch=1':'?touch=0'));await p.waitForFunction('window.__meridian?.underwater',{timeout:90000});
 await p.evaluate(()=>{const g=window.__meridian;cancelAnimationFrame(g._raf);g.skipRender=true});
 const touch=async(label)=>{
  const box=await p.evaluate(label=>{
   const b=[...document.querySelectorAll('#mtouch b')].find(el=>el.textContent===label),r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2];
  },label);await p.touchscreen.touchStart(...box);
 };
 for(const [name,type,species,murk] of [['thames','river','eel',true],['michigan','lake','perch',false],['reef','sea','clownfish',false]]){
  await p.evaluate(()=>window.__meridian.ui.setOpen('map'));
  if(phone)await p.tap('[data-ocean-flight='+name+']');else await p.click('[data-ocean-flight='+name+']');
  await p.waitForFunction(()=>{const g=window.__meridian;g.clock.lon=g.state.hero.lon;g.clock.setLocalHour(12);g.step(.033);return !!g.env.waterColumn(g.fs.x,g.fs.z)},{timeout:20000}).catch(async e=>{throw Error(name+' no loaded water: '+await p.evaluate(()=>JSON.stringify({stats:window.__meridian.stream.stats,hero:window.__meridian.state.hero}))+' '+e.message)});
  if(phone)await touch('Down');else await p.keyboard.down('c');
  await p.evaluate(()=>{const g=window.__meridian;for(let i=0;i<145&&g.fs.depth<6.2;i++)g.step(.033)});
  if(phone)await p.touchscreen.touchEnd();else await p.keyboard.up('c');
  const report=await p.evaluate(()=>{
    const g=window.__meridian,d=g.underwater;g.gfx.render(g.sky.uniforms.uNight.value);
    return {col:d.column,active:d.active,sensor:d.sensor,range:d.range,depth:g.fs.depth,camera:g.camera.position.y,nearby:d.nearby,
     rigs:d.agents.map(a=>({id:a.id,visible:a.rig.root.visible})),png:g.canvas.toDataURL().split(',')[1]};
  });
  assert.ok(report.active&&report.col.type===type&&report.camera<report.col.surface&&report.camera>report.col.bed,JSON.stringify({...report,png:undefined}));
  assert.ok(report.rigs.some(q=>q.id===species&&q.visible),JSON.stringify({...report,png:undefined}));
  if(murk)assert.ok(report.sensor);
  const png=Buffer.from(report.png,'base64'),im=PNG.sync.read(png),shades=new Set();
  for(let i=0;i<im.data.length;i+=160)shades.add((im.data[i]>>4)+16*(im.data[i+1]>>4)+256*(im.data[i+2]>>4));
  assert.ok(shades.size>7,JSON.stringify({name,shades:shades.size}));
  if(name==='thames'){
   if(phone){await touch('Camera');await p.touchscreen.touchEnd();}else await p.keyboard.press('z');
   assert.ok(await p.evaluate(()=>{const g=window.__meridian;g.step(.033);return g.underwater.active&&g.diveEyes&&!g.avatar.root.visible&&Math.abs(g.camera.position.x-g.fs.x)<.01}));
   if(phone){await touch('Camera');await p.touchscreen.touchEnd();}else await p.keyboard.press('z');
   await p.evaluate(()=>window.__meridian.step(.033));
  }
  if(!phone)writeFileSync('/tmp/mer-dive-'+name+'.png',png);
  console.log(phone?'Phone':'Desktop',name,{...report,png:undefined,shades:shades.size});
  if(phone)await touch('Up');else await p.keyboard.down('Space');
  await p.evaluate(()=>{const g=window.__meridian;for(let i=0;i<160;i++)g.step(.033)});
  if(phone)await p.touchscreen.touchEnd();else await p.keyboard.up('Space');
  assert.ok(await p.evaluate(()=>!window.__meridian.underwater.active));
 }
 assert.deepEqual(errors,[]);
 await p.close();
}
}finally{await browser.close()}
