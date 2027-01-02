import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';

const dir=process.env.SHOTS??'/tmp/meridian-street-kit';mkdirSync(dir,{recursive:true});
const browser=await puppeteer.launch({executablePath:process.env.CHROME??'/usr/bin/chromium',
 args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const p=await browser.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(/Shader Error|VALIDATE_STATUS|WebGLProgram|mergeGeometries/.test(m.text()))errors.push(m.text());});
 await p.setViewport({width:430,height:740,isMobile:true,hasTouch:true});
 await p.setRequestInterception(true);p.on('request',r=>/^https?:/.test(r.url())?r.abort():r.continue());
 await p.goto(pathToFileURL(resolve(process.argv[2]??'dist/meridian.html')).href+'?touch=1');
 await p.waitForFunction('window.__meridian?.city',{timeout:90000});
 await p.evaluate(()=>{const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.director.nextSpawn=1e8;g.teleport(41.8811,-87.6316,22);});
 await p.waitForFunction(()=>{const g=__meridian;g.step(.033);return g.streetKit.stats.count>=10&&g.streetKit.stats.kinds>=3&&g.stream.near(g.fs.x,g.fs.z,220).some(r=>g.city.recs.get(r.key)?.cell?.roads);},{timeout:85000,polling:140});
 const info=await p.evaluate(()=>{
  const g=__meridian,k=g.streetKit;g.ui.hud.style.display='none';const t=document.querySelector('#mtouch');if(t)t.style.display='none';
  const small=k.rows.filter(q=>q.type!=='lamp');
  let pick=null;
  for(const q of k.rows.filter(p=>p.type==='lamp'))for(const v of small){
   const d=Math.hypot(q.x-v.x,q.z-v.z);if(d>11||pick?.d<=d)continue;
   const X=Math.sin(q.yaw),Z=Math.cos(q.yaw),eye=[q.x-X*4+Z*8,q.z-Z*4-X*8],gy=g.terrain.surfaceAt(...eye);
   if(g.buildings.containsAt(eye[0],gy+2,eye[1])>=0)continue;
   pick={q,v,d,eye,gy};
  }
  if(!pick)return null;window.__streetShot=pick;
  return {types:Object.fromEntries(Object.entries(k.batches).map(([x,m])=>[x,m.count])),count:k.stats.count,pair:[pick.q.type,pick.v.type],dist:pick.d};
 });
 assert.ok(info&&info.count<=70&&info.types.lamp===info.types.lens,JSON.stringify(info));
 for(const [name,hour] of [['day',13],['night',0]]){
  const check=await p.evaluate(hour=>{
   const g=__meridian,k=g.streetKit,{q,eye,gy}=window.__streetShot;
   g.clock.setLocalHour(hour);g.step(.033);
   g.camera.position.set(eye[0],gy+2.3,eye[1]);g.camera.lookAt(q.x,q.y+2.5,q.z);
   const h=g.state.hero;g.sky.update(g.camera.position,g.clock.hour,g.clock.sunElevation(h.lat),h.lat,h.alt);
   k.update(.65,g.camera.position,g.city,{ground:(x,z)=>g.terrain.surfaceAt(x,z),open:()=>true,water:()=>false});
   g.gfx.render(g.sky.uniforms.uNight.value);
   return {lit:k.stats.lit,emission:k.lens.color.r,visible:k.root.visible,spill:k.painted===false?k.lens.color.r>.9:k.spill.visible&&k.spill.count>0};
  },hour);
  assert.ok(check.visible&&check.lit===(hour===0),JSON.stringify(check));assert.ok(hour===0?check.emission>.9&&check.spill:check.emission<.5&&!check.spill,JSON.stringify(check));
  await p.screenshot({path:dir+'/'+name+'.png'});
 }
 assert.deepEqual(errors,[]);console.log(info);
}finally{await browser.close();}
