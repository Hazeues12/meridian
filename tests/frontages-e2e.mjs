import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import puppeteer from 'puppeteer-core';

const out=process.env.SHOTS??'/tmp/meridian-frontages';mkdirSync(out,{recursive:true});
const browser=await puppeteer.launch({executablePath:process.env.CHROME??'/usr/bin/chromium',
 args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const p=await browser.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(/Shader Error|VALIDATE_STATUS|WebGLProgram/.test(m.text()))errors.push(m.text());});
 await p.setViewport({width:430,height:740,isMobile:true,hasTouch:true});
 await p.setRequestInterception(true);p.on('request',r=>/^https?:/.test(r.url())?r.abort():r.continue());
 await p.goto(pathToFileURL(resolve(process.argv[2]??'dist/meridian.html')).href+'?touch=1');
 await p.waitForFunction('window.__meridian?.frontages',{timeout:90000});
 await p.evaluate(()=>{const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.director.nextSpawn=1e8;g.teleport(41.8811,-87.6316,22);});
 await p.waitForFunction(()=>{const g=__meridian;g.step(.033);return g.frontages.rows.some(q=>q.style==='shop'||q.style==='lobby');},{timeout:85000,polling:140});
 const info=await p.evaluate(()=>{
  const g=__meridian,k=g.frontages;g.clock.setLocalHour(13);g.step(.033);g.ui.hud.style.display='none';const t=document.querySelector('#mtouch');if(t)t.style.display='none';
  let pick=null;
  for(const q of k.rows.filter(q=>q.style==='shop'||q.style==='lobby')){
   const x=q.x+q.nx*7+q.tx*3,z=q.z+q.nz*7+q.tz*3,y=g.terrain.surfaceAt(x,z)+2;
   if(g.buildings.containsAt(x,y,z)>=0||g.buildings.raycast(x,y,z,q.x+q.nx*.4,q.y+1.7,q.z+q.nz*.4))continue;
   pick={q,x,y,z};break;
  }
  if(!pick)return null;
  window.__facadeShot=pick;
  const opts={ground:(x,z)=>g.terrain.surfaceAt(x,z),water:(x,z)=>!!g.env.waterColumn(x,z)};
  const {q,x,y,z}=pick;g.camera.position.set(x,y,z);g.camera.lookAt(q.x,q.y+1.7,q.z);
  k.update(1,g.camera.position,g.city,opts);
  const before={style:q.style,count:k.rows.length,budget:k.limit,batches:k.meshes?.map(m=>m.count)};
  k.update(1,g.camera.position,g.city,{...opts,hidden:true});before.hidden=!k.root.visible;
  k.update(1,g.camera.position,g.city,opts);
  g.gfx.render(g.sky.uniforms.uNight.value);
  return before;
 });
 assert.ok(info&&info.count>0&&info.count<=info.budget&&info.batches.every(n=>n>0)&&info.hidden,JSON.stringify(info));
 await p.screenshot({path:out+'/street-level.png'});
 const damage=await p.evaluate(()=>{
  const g=__meridian,k=g.frontages,{q}=window.__facadeShot;
  g.city.addHole([q.x,q.y+1.3,q.z],2.5);
  k.update(.01,g.camera.position,g.city,{ground:(x,z)=>g.terrain.surfaceAt(x,z),water:(x,z)=>!!g.env.waterColumn(x,z)});
  return !k.rows.some(x=>x.i===q.i);
 });
 assert.ok(damage,'breached façade must remove its decoration');
 assert.deepEqual(errors,[]);console.log(info);
}finally{await browser.close();}
