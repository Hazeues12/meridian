import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
import puppeteer from 'puppeteer-core';
const url=pathToFileURL(resolve(process.argv[2]??'dist/meridian.html')).href;
const browser=await puppeteer.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 for(const phone of [false,true]){
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/bus handler|WebGLProgram|THREE.*shader(?!_compile)|ERROR: 0:[0-9]+|mergeGeometries/i.test(m.text()))errors.push(m.text());});
  await page.setViewport(phone?{width:390,height:844,isMobile:true,hasTouch:true}:{width:920,height:610});
  await page.setRequestInterception(true);page.on('request',r=>/^https?:/.test(r.url())?r.abort():r.continue());
  await page.goto(url+(phone?'?touch=1':'?touch=0'));
  await page.waitForFunction('window.__meridian?.breakables',{timeout:90000});
  await page.evaluate(()=>{const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.ui.setOpen('map');});
  if(phone)await page.tap('#break-yard');else await page.click('#break-yard');
  await page.waitForFunction(()=>{const g=__meridian;g.step(.016);return g.stream.near(g.fs.x,g.fs.z,150).some(r=>r.tile.arrays.p_cls.length>0);},{timeout:30000,polling:100});
  const state=await page.evaluate(()=>{
   const g=__meridian,b=g.breakables;
   const shot=()=>{g.gfx.render(g.sky.uniforms.uNight.value);return g.canvas.toDataURL().split(',')[1];};
   for(let i=0;i<39;i++)g.step(1/60);
   const before=shot(), yard=g.traffic.cars.filter(a=>a.yard).map(a=>({id:a.id,y:a.y,x:a.x,z:a.z}));
   let maxRaise=0,maxShift=0,rot=0,shotAfter;
   for(let i=0;i<265;i++){
    g.step(1/60);
    for(const a of g.traffic.cars.filter(a=>a.yard&&!a.dead)){
     const c=yard.find(o=>o.id===a.id);
     if(c){maxRaise=Math.max(maxRaise,a.y-c.y);maxShift=Math.max(maxShift,Math.hypot(a.x-c.x,a.z-c.z));rot=Math.max(rot,Math.abs(a.body?.roll||0)+Math.abs(a.body?.pitch||0));}
    }
    if(i===147)shotAfter=shot();
   }
   const result={yard:yard.length,maxRaise,maxShift,rot,breaks:b.yard.plants.filter(p=>p.broken).map(p=>p.kind),types:[...new Set(b.parts.map(p=>p.type))],
    valid:b.parts.every(p=>p.b.p.every(Number.isFinite)&&p.b.q.every(Number.isFinite)),nonYard:b.plants.filter(p=>!p.id.startsWith('yard')).length};
   g.teleport(41.88,-87.63,22);g.step(1/60);result.reset=b.yard===null&&b.parts.length===0;
   return {result,before,after:shotAfter};
  });
  console.log(phone?'Touch':'Desktop',state.result);
  assert.equal(state.result.yard,3);assert.ok(state.result.maxRaise>1);assert.ok(state.result.maxShift>3);
  assert.ok(state.result.rot>.14);
  assert.ok(state.result.breaks.includes('brush')&&state.result.breaks.some(k=>k!=='brush'));
  for(const k of ['trunk','twig','hood','door-left','wheel','bumper','chassis','glass'])assert.ok(state.result.types.includes(k),k);
  assert.ok(state.result.valid&&state.result.reset);
  assert.ok(state.result.nonYard>0,"mapped parks also grow vegetation");
  assert.deepEqual(errors,[]);
  if(!phone){for(const k of ['before','after'])writeFileSync('/tmp/mer-yard-'+k+'.png',Buffer.from(state[k],'base64'));}
  await page.close();
 }
}finally{await browser.close();}
