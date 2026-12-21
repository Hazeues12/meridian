import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import puppeteer from 'puppeteer-core';
const base=pathToFileURL(resolve(process.argv[2]??'dist/meridian.html')).href;
const browser=await puppeteer.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 for(const phone of [false,true]){
  const p=await browser.newPage(),errors=[];
  await p.setViewport(phone?{width:390,height:844,isMobile:true,hasTouch:true}:{width:860,height:550});
  p.on('pageerror',e=>errors.push(e.message));
  await p.setRequestInterception(true);p.on('request',r=>/^https?:/.test(r.url())?r.abort():r.continue());
  await p.goto(base+(phone?'?touch=1':'?touch=0'));
  await p.waitForFunction('window.__meridian?.underwater',{timeout:90000});
  await p.evaluate(()=>{const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;});
  for(const [id,type,source,min,max] of [['hudson','river','CUDEM',9,23],['michigan','lake','NOAA',.3,22],['mariana','sea','ETOPO',9200,11000],['baikal','lake','ETOPO',820,960],['columbia','river','CUDEM',12,27],['thames','river',null,1,5]]){
   await p.evaluate(()=>__meridian.ui.setOpen('map'));
   if(phone)await p.tap('[data-ocean-flight='+id+']');else await p.click('[data-ocean-flight='+id+']');
   let sampled;
   try {
    await p.waitForFunction((type,source)=>{
      const g=__meridian;g.clock.lon=g.state.hero.lon;g.clock.setLocalHour(12);g.step(.033);
      const c=g.env.waterColumn(g.fs.x,g.fs.z);
      return c?.type===type&&(source?c.source?.includes(source):c.estimated);
    },{timeout:18000},type,source);
   } catch(e){
    sampled=await p.evaluate(()=>{const g=__meridian;return {col:g.env.waterColumn(g.fs.x,g.fs.z),stats:g.stream.stats}});
    throw new Error(id+' '+JSON.stringify(sampled)+' '+e.message);
   }
   const got=await p.evaluate(()=>{
    const g=__meridian;
    const f=g.fs,c=g.env.waterColumn(f.x,f.z);
    g.input.hold('KeyC');for(let i=0;i<115&&g.fs.depth<5;i++)g.step(.033);g.input.release('KeyC');
    if(g.underwater.active)g.gfx.render(g.sky.uniforms.uNight.value);
    const actual=g.underwater.column;
    return {col:c,active:g.underwater.active,actual,depth:f.depth,hud:g.ui.speedS.textContent};
   });
   const depth=got.col.surface-got.col.bed;
   assert.ok(got.active&&depth>=min&&depth<=max&&got.depth>0,JSON.stringify({id,got}));
   assert.ok(source?got.hud.includes('NOAA bed'):got.hud.includes('Estimated bed'),got.hud);
   console.log(phone?'Touch':'Desktop',id,depth.toFixed(2),got.hud);
  }
  assert.deepEqual(errors,[]);
  await p.close();
 }
}finally{await browser.close()}
