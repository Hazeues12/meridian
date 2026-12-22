import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import puppeteer from 'puppeteer-core';
const title=process.env.SHOTS??'/tmp/mer-road-drive';
mkdirSync(title,{recursive:true});
const browser=await puppeteer.launch({executablePath:process.env.CHROME??'/usr/bin/chromium',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const p=await browser.newPage(),err=[];
 p.on('pageerror',e=>err.push(e.message));
 p.on('console',e=>{if(/Shader Error|VALIDATE_STATUS|WebGLProgram/.test(e.text()))err.push(e.text());});
 await p.setViewport({width:420,height:760,isMobile:true,hasTouch:true});
 await p.setRequestInterception(true);p.on('request',r=>/^https?:/.test(r.url())?r.abort():r.continue());
 await p.goto(pathToFileURL(resolve(process.argv[2]??'dist/meridian.html')).href+'?touch=1');
 await p.waitForFunction('window.__meridian?.city',{timeout:90000});
 await p.evaluate(()=>{const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.director.nextSpawn=1e8;g.teleport(41.88019,-87.63195,36);g.clock.setLocalHour(13);});
 await p.waitForFunction(()=>{const g=__meridian;g.step(.033);return g.traffic.names?.some(Boolean)&&g.stream.near(g.fs.x,g.fs.z,300).some(r=>g.city.recs.get(r.key)?.cell?.roads);},{timeout:90000,polling:170});
 const r=await p.evaluate(()=>{
   const g=__meridian,T=g.traffic,R=T.rv;
   let best=null;
   for(let v=0;v<T.segPoly.length-1;v++){
    const p=T.segPoly[v],i=v*2;
    if(T.cls[p]<2||T.cls[p]>4||T.flags[p]||v+1>=T.vs[p+1]||!T.names[p])continue;
    const dx=R[i+2]-R[i],dz=R[i+3]-R[i+1],L=Math.hypot(dx,dz);
    if(L<55)continue;
    const x=R[i]+dx*.38,z=R[i+1]+dz*.38,dist=Math.hypot(x-g.fs.x,z-g.fs.z);
    if(dist>800||best&&dist>=best.dist)continue;
    const y=g.env.groundAt(x,z);if(T.roadNear(x,z,y+1)!==T.names[p])continue;
    best={v,p,x,z,dx:dx/L,dz:dz/L,dist,name:T.names[p],y};
   }
   if(!best)return {error:'no eligible named surface road'};
   g.fs.x=best.x;g.fs.z=best.z;g.fs.y=best.y+1;g.fs.mode='walk';
   const a=T.spawn('car',best.v),dir=T.dir?.[best.p]||1;
   T._place(a,best.v,.38,dir);T.cars.unshift(a);
   g._toggleCar();
   const v=g.driving?.veh;
   let moved=0;
   if(v){const x=v.x,z=v.z;for(let i=0;i<25;i++)g._driveCar(.033,{throttle:1});moved=Math.hypot(v.x-x,v.z-z);}
   const label=T.roadNear(g.fs.x,g.fs.z,g.fs.y);
   for(let i=0;i<8;i++)g.step(.033);
   g.ui.placeT=0;g.step(.033);
   const domName=g.ui.roadS.hidden?'':g.ui.roadS.textContent;
   g.ui.toastEl.style.opacity=0;g.ui.hintEl.style.opacity=0;g.ui.placeEl.style.opacity=0;
   const D=dir*best.dx,Z=dir*best.dz;
   g.camera.position.set(best.x-D*4-Z*2,best.y+4,best.z-Z*4+D*2);
   g.camera.lookAt(best.x+D*27,best.y+.4,best.z+Z*27);
   g.gfx.render(g.sky.uniforms.uNight.value);
   const png=g.canvas.toDataURL().split(',')[1];
   const roads=[...g.city.recs.values()].filter(r=>r.cell?.roads?.geometry.attributes.aRoadPaint);
   const painted=roads.some(r=>r.cell.roads.geometry.attributes.aRoadPaint.array.some((n,i)=>i%4===2&&n>=1));
   return {png,painted,moved,label,domName,localStatus:g.ui.ext.line.textContent,expected:best.name};
 });
 assert.ok(r.painted,JSON.stringify({...r,png:undefined}));
 assert.ok(r.moved>.35,JSON.stringify({...r,png:undefined}));
 assert.equal(r.label,r.expected);
 assert.equal(r.domName,r.expected);
 // A streamed street can truthfully have only a nearby-city fallback when local place metadata is missing.
 assert.match(r.localStatus,/^(?:Near )?Chicago:/);
 writeFileSync(title+'/chicago-drive.png',Buffer.from(r.png,'base64'));delete r.png;
 await p.screenshot({path:title+'/chicago-phone.png'});
 assert.deepEqual(err,[]);
 console.log(r);
}finally{await browser.close();}
