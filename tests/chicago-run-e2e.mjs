import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:process.env.CHROME??'/usr/bin/chromium',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const p=await b.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(/Shader Error|VALIDATE_STATUS|WebGLProgram/.test(e.text()))errors.push(e.text());});
 await p.setViewport({width:430,height:740,isMobile:true,hasTouch:true});
 await p.setRequestInterception(true);p.on('request',r=>/^https?:/.test(r.url())?r.abort():r.continue());
 await p.goto(pathToFileURL(resolve(process.argv[2]??'dist/meridian.html')).href+'?touch=1');
 await p.waitForFunction('window.__meridian?.city',{timeout:90000});
 await p.evaluate(()=>{const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.director.ladder=null;g.director.nextSpawn=1e8;g.ui.setOpen('menu');});
 await p.click('#chicago-rescue');
 await p.evaluate(()=>__meridian.clock.setLocalHour(13));
 await p.waitForFunction(()=>{
  const g=__meridian;for(let k=0;k<4;k++)g.step(.035);
  return !!g._bridgeSite&&!!g.dusable.layout;
 },{timeout:45000,polling:120});
 const approach=await p.evaluate(()=>{
  const g=__meridian,s=g._bridgeSite,start=Math.hypot(g.fs.x-s.x,g.fs.z-s.z);
  for(let i=0;i<900;i++){
   const f=g.fs,dx=s.x-f.x,dz=s.z-f.z,d=Math.hypot(dx,dz);
   if(d<2&&f.hSpeed<.7)break;
   g.aim.yaw=Math.atan2(dx,-dz);g.aim.pitch=0;
   g.input.touch.throttle=Math.min(.82,d/30);
   g.step(1/30);
  }
  g.input.touch.throttle=0;
  return {start,here:g.frame.toLL(g.fs.x,g.fs.z),hit:g.buildings.raycast(g.fs.x,g.fs.y,g.fs.z,s.x,g.fs.y,s.z),end:Math.hypot(g.fs.x-s.x,g.fs.z-s.z),height:g.fs.y-s.gy,tracked:g.ui.trackedRescue===g._chicagoRun.id,goal:g.ui.objGoal.textContent, deck:s.gy};
 });
 assert.ok(approach.start>220&&approach.end<4&&approach.height>30&&approach.tracked,JSON.stringify(approach));
 const cd=await p.createCDPSession();
 const press=async(label,n)=>{
  const pt=await p.evaluate(label=>{
   const el=[...document.querySelectorAll('#mtouch b')].find(x=>x.textContent===label);
   const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};
  },label);
  await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pt]});
  for(let i=0;i<n;i+=30)await p.evaluate(k=>{for(let j=0;j<k;j++)__meridian.step(1/30);},Math.min(30,n-i));
  await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 };
 await press('Down',220);
 const landed=await p.evaluate(()=>{
  const g=__meridian,s=g._bridgeSite;return {y:g.fs.y,top:s.gy,ground:g.fs.grounded,goal:g.ui.objGoal.textContent,loc:g.frame.toLL(g.fs.x,g.fs.z),dist:Math.hypot(g.fs.x-s.x,g.fs.z-s.z),floor:g.env.groundAt(g.fs.x,g.fs.z),roof:g.buildings.topAt(g.fs.x,g.fs.z),wet:g.env.waterColumn(g.fs.x,g.fs.z),mode:g.fs.mode,actors:g.director.rt.get(g._chicagoRun.id).objects.length};
 });
 assert.ok(landed.ground&&Math.abs(landed.y-landed.top-1)<.24&&landed.actors===2,JSON.stringify(landed));
 assert.match(landed.goal,/secure/);
 await press('Rescue',490);
 const out=await p.evaluate(()=>{
  const g=__meridian,i=g.director.active().find(x=>x.id===g._chicagoRun.id),s=g._bridgeSite;
  g.camera.position.set(s.x+7,s.gy+6,s.z+15);g.camera.lookAt(s.x,s.gy+.9,s.z);
  g.gfx.render(g.sky.uniforms.uNight.value);
  const L=g.dusable.layout;
  return {detail:g.dusable.root.visible,meshes:g.dusable.root.children.length,edges:L.limits,saved:i?.saved,status:i?.status,headline:g.news[0]?.text, stats:g.state.stats.saved, competing:g.director.active().filter(c=>c.type!=='bridge').length, bridge:g.traffic.roadNear(s.x,s.z,s.gy)};
 });
 assert.ok(out.detail);assert.equal(out.meshes,2);assert.equal(out.saved,4);assert.equal(out.status,'success');assert.equal(out.stats,4);assert.equal(out.competing,0);assert.match(out.headline,/all four people are safe/);
 await p.screenshot({path:'/tmp/meridian-chicago-rescue.png'});
 await p.evaluate(()=>{
  const g=__meridian,L=g.dusable.layout,a=L.a;
  g.ui.hud.hidden=true;const touch=document.querySelector('#mtouch');if(touch)touch.style.display='none';
  g.camera.position.set(a.x+L.nx*59+L.tx*5,a.gy+21,a.z+L.nz*59+L.tz*5);
  g.camera.lookAt(a.x,a.gy+.9,a.z);g.gfx.render(g.sky.uniforms.uNight.value);
 });
 await p.screenshot({path:'/tmp/meridian-dusable-over-river.png'});
 assert.deepEqual(errors,[]);console.log({approach,landed,out});
}finally{await b.close();}
