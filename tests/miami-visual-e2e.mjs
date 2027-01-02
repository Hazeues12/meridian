import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {miamiFixture} from './miami-fixture.mjs';
import puppeteer from 'puppeteer-core';

const dir=process.env.SHOTS??'/tmp/miami-qa';
mkdirSync(dir,{recursive:true});
const tiles=await miamiFixture();
const browser=await puppeteer.launch({executablePath:process.env.CHROME??'/usr/bin/chromium',args:['--no-sandbox',...(process.env.HTTPS_PROXY?['--proxy-server='+process.env.HTTPS_PROXY]:[]),'--ignore-certificate-errors','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const p=await browser.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(/Shader Error|VALIDATE_STATUS|WebGLProgram/.test(m.text()))errors.push(m.text());});
 await p.setViewport({width:390,height:650,isMobile:true,hasTouch:true});
 await p.setOfflineMode(true);
 await p.goto(pathToFileURL(resolve(process.argv[2]??'dist/meridian.html')).href+'?touch=1');
 await p.waitForFunction('window.__meridian?.city',{timeout:90000});
 await p.evaluate(()=>{const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.director.nextSpawn=1e9;g.teleport(25.774,-80.179,274);g.clock.setLocalHour(10.5);});
 await p.evaluate(tiles=>{const g=__meridian;Object.assign(window.__MERIDIAN_INLINE_MAP__,tiles);g.net.get=g.net.getInline.bind(g.net);g.terrain.drape.aerial=false;g.elev.ready=async()=>{};},tiles);
 await p.waitForFunction(()=>{const g=__meridian; g.step(.033);return g.elev.stats.loaded>3&&[...g.city.recs.values()].filter(r=>r.cell?.roads).length>=2;},{timeout:100000,polling:100});
 const views = [
   ['bay-hover',[25.785,-80.173,165],[25.784,-80.142,8]],
   ['coast-8km',[25.794,-80.115,8427],[25.869,-80.110,5]],
   ['coast-20km',[25.851,-80.127,20503],[25.872,-80.13,0]],
   ['causeway',[25.780,-80.180,274],[25.783,-80.163,0]],
   ['port',[25.767,-80.177,274],[25.773,-80.151,0]],
   ['shoreline',[25.805,-80.119,110],[25.884,-80.121,0]],
   ['street',[25.775,-80.190,44],[25.772,-80.197,3]],
 ];
 for(const [name,eye,target] of process.argv.includes('--flight-only')?views.slice(0,3):views){
  await p.evaluate(eye=>__meridian.teleport(...eye),eye);
  await p.waitForFunction((name)=>{const g=__meridian;g.step(.033);return [...g.city.recs.values()].filter(r=>r.cell?.roads).length>=(name==='coast-20km'?0:name==='causeway'||name==='street'?1:2);},{timeout:150000,polling:100},name);
  const r=await p.evaluate((eye,target)=>{
   const g=__meridian;
   for(let i=0;i<55;i++)g.step(.033);
   const a=g.frame.toLocal(...eye),b=g.frame.toLocal(...target);
   g.camera.position.set(a.x,eye[2],a.z);g.camera.lookAt(b.x,target[2],b.z);
   g.ui.toastEl.style.opacity=0;g.ui.hintEl.style.opacity=0;g.ui.placeEl.style.opacity=0;
   let fight=null;
   if(eye[2]===44){
    // Seed only the HUD state to keep the copy test independent of random road dispatch.
    const d=g.director,active=d.active,guide=d.guideTo,rescue=d.rescueAt;
    const task={type:'brawl',status:'open',place:'Miami',timer:50,civilians:7,saved:0,hazard:100};
    d.active=()=>[task];d.guideTo=()=>({x:a.x+200,z:a.z});d.rescueAt=()=>null;
    g.ui._objective();fight=g.ui.objGoal.textContent;
    task.type='joyride';task.civilians=0;g.ui._objective();
    d.active=active;d.guideTo=guide;d.rescueAt=rescue;
   }
   g.gfx.render(g.sky.uniforms.uNight.value);
   const goal=document.querySelector('#mhud .goal');
   return {elevation:g.elev.stats.loaded,tiles:[...g.city.recs.values()].filter(r=>r.cell?.roads).length,
    fight,pose:g.avatar.root.rotation.x,hudSelectable:getComputedStyle(document.querySelector('#mhud .attr')).userSelect,coast:g.terrain.coast?.mesh?.visible&&g.water.uniforms.uCoastEnabled.value===1,goal:goal?.textContent,goalFits:goal?.scrollHeight<=goal?.clientHeight+1, goalSize:[goal?.scrollHeight,goal?.clientHeight,getComputedStyle(goal).webkitLineClamp]};
  },eye,target);
  console.log(name,r);
  if(!process.argv.includes('--baseline')){assert.equal(r.coast,true,'precision water mesh must be active');assert.equal(r.hudSelectable,'none','mobile attribution should not initiate native text selection');if(name==='bay-hover')assert.ok(Math.abs(r.pose)<.23,'hero settles into an upright hover');}
  if(!process.argv.includes('--baseline')&&name==='street'){assert.match(r.fight,/Hold Rescue to send people home/);assert.match(r.goal,/Heat hurts the driver/);assert.ok(r.goalFits||r.goalSize[2]==='none'&&r.goalSize[0]-r.goalSize[1]<=3,JSON.stringify(r));}
  await p.screenshot({path:dir+'/'+name+'.png'});
 }
 if(!process.argv.includes('--baseline')){
  const cdp=await p.createCDPSession();
  await cdp.send('Emulation.setPageScaleFactor',{pageScaleFactor:1.85});
  await p.waitForFunction(()=>window.visualViewport.scale>1.8&&document.getElementById('mtouch').style.transform.startsWith('scale('),{timeout:5000});
  const fit=await p.evaluate(()=>{
   const v=window.visualViewport;
   return [...document.querySelectorAll('#mtouch b')].every(n=>{
    const r=n.getBoundingClientRect();
    return r.left>=v.offsetLeft-.5&&r.right<=v.offsetLeft+v.width+.5&&r.top>=v.offsetTop-.5&&r.bottom<=v.offsetTop+v.height+.5;
   });
  });
  assert.equal(fit,true,'all 18 buttons remain visible after pinch magnification');
  await p.screenshot({path:dir+'/zoomed-controls.png'});
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
