// Offline verification of the actual rendered observation mode and playable return.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {writeFileSync} from 'node:fs';
import puppeteer from 'puppeteer-core';
import {PNG} from 'pngjs';
const url=pathToFileURL(resolve(process.argv[2]??'dist/meridian.html')).href;
const browser=await puppeteer.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 for(const phone of (process.env.MARINE_PHONE_ONLY ? [true] : [false,true])){
  const p=await browser.newPage(),errors=[];
  await p.setViewport(phone?{width:390,height:844,isMobile:true,hasTouch:true}:{width:900,height:570});
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(/WebGLProgram|THREE.*shader(?!_compile)|ERROR: 0:[0-9]+/i.test(m.text()))errors.push(m.text().slice(0,800))});
  await p.setRequestInterception(true);
  p.on('request',r=>/^https?:/.test(r.url())?r.abort():r.continue());
  await p.goto(url+(phone?'?touch=1':'?touch=0'));
  await p.waitForFunction('window.__meridian?.marine',{timeout:90000});
  const rows=[];
  for(const id of phone?['reef','cape']:['reef','canyon','solimoes','negro','greatlakes','cape','kerama','peniche']){
   await p.evaluate(()=>{const g=window.__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.ui.setOpen('map')});
   if(phone)await p.tap(`[data-dive=${id}]`);else await p.click(`[data-dive=${id}]`);
   const r=await p.evaluate(()=>{
    const g=window.__meridian,m=g.marine,a=m.active;
    const cols=[a.scene.background.getHex(),a.scene.fog.density];
    const pos=g.fs.y;
    m.stepDive(.08,g.renderer);
    const first=a.rigs[0].r.root.position.toArray();
    const before=g.canvas.toDataURL().split(',')[1];
    m.stepDive(1.35,g.renderer);
    const second=a.rigs[0].r.root.position.toArray();
    const after=g.canvas.toDataURL().split(',')[1];
    return {id:a.site.id, species:[...new Set(a.rigs.map(r=>r.id))], count:a.rigs.length,cols,before,after,first,second,paused:g.paused,alt:pos};
   });
   assert.equal(r.id,id);
   assert.ok(r.count>0&&r.paused);
   assert.notDeepEqual(r.first,r.second);
   const a=PNG.sync.read(Buffer.from(r.before,'base64')), b=PNG.sync.read(Buffer.from(r.after,'base64'));
   let changed=0,contrast=new Set();
   for(let k=0;k<a.data.length;k+=24){
    contrast.add([a.data[k]>>4,a.data[k+1]>>4,a.data[k+2]>>4].join());
    if(Math.abs(a.data[k]-b.data[k])+Math.abs(a.data[k+1]-b.data[k+1])+Math.abs(a.data[k+2]-b.data[k+2])>7)changed++;
   }
   assert.ok(contrast.size>12 && changed>80,`${id}: ${contrast.size} / ${changed}`);
   if(id==='reef'&&!phone)writeFileSync('/tmp/mer-reef-qa.png',Buffer.from(r.after,'base64'));
   if(phone){
    const before=await p.evaluate(()=>window.__meridian.marine.heading);
    await p.touchscreen.touchStart(110,420);await p.touchscreen.touchMove(170,420);await p.touchscreen.touchEnd();
    const after=await p.evaluate(()=>window.__meridian.marine.heading);
    assert.ok(Math.abs(after-before)>.25,'touch drag moves the underwater camera');
    await p.tap('#surface-from-dive');
   }else await p.click('#surface-from-dive');
   await p.waitForFunction(()=>{const g=window.__meridian;return !g.marine.active&&!g.paused&&!g.ui.open},{timeout:5000});
   const palette=await p.evaluate(()=>{
     const g=window.__meridian;g.water.paletteAfter=0;g.step(.033);
     const u=g.water.uniforms;return [u.uMarineColor.value.getHex(),u.uRiverColor.value.getHex(),u.uLakeColor.value.getHex()];
   });
   rows.push({id,actors:r.count,species:r.species,changed,background:r.cols[0],palette});
  }
  assert.equal(new Set(rows.map(r=>r.background)).size,rows.length);
  if(!phone)assert.notEqual(rows.find(r=>r.id==='solimoes').palette[1],rows.find(r=>r.id==='negro').palette[1]);
  assert.deepEqual(errors,[]);
  console.log(phone?'Phone emulation':'Desktop',JSON.stringify(rows));
  await p.close();
 }
}finally{await browser.close()}
