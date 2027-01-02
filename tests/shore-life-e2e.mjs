import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
import puppeteer from 'puppeteer-core';
import {PNG} from 'pngjs';
const url=pathToFileURL(resolve(process.argv[2]??'dist/meridian.html')).href;
const browser=await puppeteer.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 for(const phone of [false,true]){
  const p=await browser.newPage(), err=[];
  p.on('pageerror',e=>err.push(e.message));
  p.on('console',m=>{if(/WebGLProgram|THREE.*shader(?!_compile)|ERROR: 0:[0-9]+/i.test(m.text()))err.push(m.text().slice(0,1300))});
  await p.setViewport(phone?{width:390,height:844,isMobile:true,hasTouch:true}:{width:860,height:550});
  await p.setRequestInterception(true);p.on('request',r=>/^https?:/.test(r.url())?r.abort():r.continue());
  await p.goto(url+(phone?'?touch=1':'?touch=0'));await p.waitForFunction('window.__meridian?.shoreLife',{timeout:90000});
  await p.evaluate(()=>{const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;});
  for(const [id,type,n] of [['marsh','cattail',8],['reef-garden','tableCoral',8]]){
   await p.evaluate(()=>__meridian.ui.setOpen('map'));
   const selector='[data-water-watch='+id+']';if(phone)await p.tap(selector);else await p.click(selector);
   await p.waitForFunction((type,n)=>{const g=__meridian;g.clock.lon=g.state.hero.lon;g.clock.setLocalHour(12);g.step(.033);return g.shoreLife.stats.types[type]>=n;},{timeout:20000},type,n);
   if(id==='reef-garden')await p.evaluate(()=>{const g=__meridian;g.input.hold('KeyC');for(let i=0;i<115&&g.fs.depth<4.3;i++)g.step(.028);g.input.release('KeyC');g.aim.pitch=-.48;g.step(.028);});
   const r=await p.evaluate(()=>{
    const g=__meridian,s=g.shoreLife;
    for(let i=0;i<9;i++)g.step(.022);
    const shot=()=>{g.gfx.render(g.sky.uniforms.uNight.value);return g.canvas.toDataURL().split(',')[1];};
    const plot=shot();s.root.visible=false;const bare=shot();s.root.visible=true;
    return {stats:s.stats,mode:s.mode,d:g.fs.depth,plot,bare};
   });
   if(id==='reef-garden')assert.ok(r.d>1,r.d);
   const plot=PNG.sync.read(Buffer.from(r.plot,'base64')), bare=PNG.sync.read(Buffer.from(r.bare,'base64'));
   let diff=0;
   for(let i=0;i<plot.data.length;i+=4)if(Math.abs(plot.data[i]-bare.data[i])+Math.abs(plot.data[i+1]-bare.data[i+1])+Math.abs(plot.data[i+2]-bare.data[i+2])>17)diff++;
   assert.ok(diff>90,JSON.stringify({id,diff,r:{...r,plot:undefined,bare:undefined}}));
   if(!phone)writeFileSync('/tmp/mer-weeds-'+id+'.png',Buffer.from(r.plot,'base64'));
   console.log(phone?'Touch':'Desktop',id,r.stats,'visible pixels',diff);
  }
  assert.deepEqual(err,[]);
  await p.close();
 }
}finally{await browser.close()}
