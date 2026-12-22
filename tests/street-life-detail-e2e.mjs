import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import puppeteer from 'puppeteer-core';
const root=resolve('dist/web'),hosted=process.argv[2],shots=process.env.SHOTS||'/tmp/meridian-life-shots';
await mkdir(shots,{recursive:true});
const server=createServer(async(req,res)=>{try{
 const pathname=new URL(req.url,'http://localhost').pathname;
 const f=resolve(root,'.'+(pathname==='/'?'/index.html':pathname));if(!f.startsWith(root+'/'))throw Error();
 res.setHeader('Content-Type',f.endsWith('.html')?'text/html':f.endsWith('.json')?'application/json':'application/octet-stream');res.end(await readFile(f));
}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url=hosted||'http://127.0.0.1:'+server.address().port+'/',args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'];
if(hosted&&process.env.TEST_PROXY)args.push('--proxy-server='+process.env.TEST_PROXY,'--ignore-certificate-errors');
const browser=await puppeteer.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args});
try{
 const p=await browser.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(/Shader Error|VALIDATE_STATUS|WebGLProgram/.test(m.text()))errors.push(m.text());});
 await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
 await p.goto(url,{waitUntil:'domcontentloaded'});
 await p.waitForFunction('window.__meridian?.town&&window.__meridian.buildings.count>0',{timeout:120000});
 await p.evaluate(()=>{const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.director.nextSpawn=1e8;g.weather.useLive=false;g.ui.setOpen(null);});
 for(const [name,lat,lon] of [['NYC',40.758,-73.9855],['Tokyo',35.6595,139.7005]]){
  await p.evaluate((lat,lon)=>{const g=__meridian;g.teleport(lat,lon,16);g.clock.lon=lon;g.clock.setLocalHour(20);},lat,lon);
  await p.waitForFunction(()=>{const g=__meridian;for(let i=0;i<4;i++)g.step(.08);
   const b=g.town.signs.signs; const hasCity=[...g.city.recs.values()].some(r=>r.cell?.bMesh&&r.cell?.roads&&r.b.x0<=g.fs.x&&r.b.x1>=g.fs.x&&r.b.z0<=g.fs.z&&r.b.z1>=g.fs.z);return hasCity&& g.town.signalView.crossingCount>0&&b.mesh.count>5&&g.town.signs.posts.count>0&&Array.from({length:b.mesh.count},(_,i)=>b.attr.array[i*4+3]).includes(2);
  },{timeout:120000,polling:150});
  const row=await p.evaluate(()=>{
   const g=__meridian,S=g.town.signs,V=g.town.signalView,verts=V.crossings.geometry.attributes.position;
   const data=S.signs.attr.array,modes={};for(let i=0;i<S.signs.mesh.count;i++){const k=data[i*4+3];modes[k]=(modes[k]||0)+1;}
   const finite=Array.from(verts.array).every(Number.isFinite);
   let anchored=true;for(let i=0;i<verts.count;i++)if(!g.city.renderedRoad(verts.array[3*i],verts.array[3*i+2])){anchored=false;break;}
   return {crossings:V.crossingCount,verts:verts.count,finite,anchored,signs:S.signs.mesh.count,screenCount:S.ads.mesh.count,supports:S.posts.count,modes,peds:g.traffic.peds.length,lights:g.town.signals.list.length};
  });assert.ok(row.finite&&row.anchored&&row.crossings<=100&&row.modes[2]>0&&row.supports<=220,JSON.stringify(row));
  console.log(name,JSON.stringify(row));
  await p.evaluate(()=>{
   const g=__meridian,j=g.town.signals.list.filter(j=>g.city.renderedRoad(j.x,j.z)).sort((a,b)=>Math.hypot(a.x-g.fs.x,a.z-g.fs.z)-Math.hypot(b.x-g.fs.x,b.z-g.fs.z))[0];
   const y=g.terrain.surfaceAt(j.x,j.z);g.camera.position.set(j.x+10,y+52,j.z+12);g.camera.lookAt(j.x,y,j.z);
   g.ui.hud.style.display='none';const t=document.querySelector('#mtouch');if(t)t.style.display='none';
   const h=g.state.hero;g.sky.update(g.camera.position,g.clock.hour,g.clock.sunElevation(h.lat),h.lat,h.alt);g.gfx.render(g.sky.uniforms.uNight.value);
  });
  await p.screenshot({path:shots+'/'+name+'-crossing.png'});
  const sign=await p.evaluate(()=>{
   const g=__meridian,S=g.town.signs,B=g.buildings;
   const row=S.near(g.stream,g.fs.x,g.fs.z,S.R).find(([,s])=>s.at&&s.blade&&B.alive[s.at.i]&&g.city.renderedBuilding(s.at.i)&&S.signs.of.has(s.name+'|blade|'+s.cat+(s.blade.tall?'|v':'')));
   if(!row)return null;const s=row[1],a=s.at,b=s.blade;
   const x=b.x+a.nx*10+a.nz*5,z=b.z+a.nz*10-a.nx*5,y=g.terrain.surfaceAt(x,z);
   g.camera.position.set(x,y+2.3,z);g.camera.lookAt(b.x,b.y,b.z);
   const h=g.state.hero;g.sky.update(g.camera.position,g.clock.hour,g.clock.sunElevation(h.lat),h.lat,h.alt);g.gfx.render(g.sky.uniforms.uNight.value);
   return {name:s.name,tall:b.tall};
  });console.log(name,'blade',JSON.stringify(sign));
  if(sign)await p.screenshot({path:shots+'/'+name+'-sign.png'});
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();server.close();}
