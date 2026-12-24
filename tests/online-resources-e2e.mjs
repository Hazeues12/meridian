// Render the actual game and replay local-only simulated presence messages.
// No shared server, real players or public room traffic.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const browser=await puppeteer.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-dev-shm-usage'],protocolTimeout:240000});
try {
 const p=await browser.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
 await p.goto(pathToFileURL(resolve(process.argv[2]||'dist/meridian.html')).href+'?nocreator&light=1&touch=1',{timeout:120000});
 await p.waitForFunction('window.__meridian?.online && window.__meridian?.traffic',{timeout:180000});
 const res=await p.evaluate(()=>{
  const g=window.__meridian,o=g.online;cancelAnimationFrame(g._raf);g.skipRender=true;
  o.stop(); const sizes=[],during=[],shared=g.avatar.torsoMesh.geometry;
  // Render the real player and remote avatar in the existing renderer; freeze background world simulation.
  const re=()=>g.renderer.render(g.scene,g.camera);
  for(let i=0;i<6;i++){
    const id='test-peer-'+i;
    o._hear(['j',id,'Local test hero',{archetype:'bastion',cape:true}]);
    const q=o.people.get(id),x=g.fs.x+2,z=g.fs.z-5,y=g.fs.y;
    q.s={x,y,z,agl:50,vy:0,vx:0,vz:0,yaw:0,pitch:0,roll:0,f:1};q.d=5;
    o._draw(q,1/60);g.camera.position.set(x+2,y+1.5,z-5);g.camera.lookAt(x,y,z);g.camera.updateMatrixWorld();re();
    during.push(g.renderer.info.memory.geometries);
    if(!q.av?.root.parent||!q.tag?.isConnected)throw Error('Peer not rendered');
    o._hear(['l',id]);if(o.people.size!==0||q.av||q.tag)throw Error('Peer not released');
    re();sizes.push(g.renderer.info.memory.geometries);
  }
  return {sizes,during,sharedIntact:g.avatar.torsoMesh.geometry===shared&&!!shared.attributes.position,people:o.people.size,frameErrors:g.guard?.total??0};
 });
 console.log(JSON.stringify({res,errors}));assert.equal(res.people,0);assert.ok(res.sharedIntact);assert.ok(res.during.every((n,i)=>n>res.sizes[i]),'owned GPU geometry must be released after departure');assert.ok(res.sizes.slice(2).every(n=>n===res.sizes[2]),'repeated departures must not grow GPU geometry count');assert.deepEqual(errors,[]);
}finally{await browser.close();}
