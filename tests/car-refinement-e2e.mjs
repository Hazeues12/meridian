// Actual game test in mapped Chicago: body/trim/wheel instances, driving, ordinary car
// contact, braking lights and cockpit. Headless touch viewport, not physical iPhone.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
import puppeteer from 'puppeteer-core';
const browser=await puppeteer.launch({executablePath:process.env.CHROME??'/usr/bin/chromium',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
try{
 const p=await browser.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(/Shader Error|VALIDATE_STATUS|WebGLProgram|mergeGeometries/i.test(e.text()))errors.push(e.text())});
 await p.emulate({viewport:{width:390,height:844,deviceScaleFactor:1,isMobile:true,hasTouch:true},userAgent:'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'});
 await p.setRequestInterception(true);p.on('request',r=>/^https?:/.test(r.url())?r.abort():r.continue());
 await p.goto(pathToFileURL(resolve(process.argv[2]??'dist/meridian.html')).href+'?touch=1');
 await p.waitForFunction('window.__meridian?.city',{timeout:90000});
 await p.evaluate(()=>{const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.director.nextSpawn=1e8;g.teleport(41.88019,-87.63195,30);g.clock.setLocalHour(19.9);});
 await p.waitForFunction(()=>{const g=__meridian;g.step(.033);return g.traffic.names?.some(Boolean)&&g.stream.near(g.fs.x,g.fs.z,300).some(r=>g.city.recs.get(r.key)?.cell?.roads);},{timeout:90000,polling:160});
 const r=await p.evaluate(async()=>{
   const g=__meridian,T=g.traffic,R=T.rv;let best=null;
   for(let v=0;v<T.segPoly.length-1;v++){
    const p=T.segPoly[v],i=v*2;if(T.cls[p]<2||T.cls[p]>4||T.flags[p]||v+1>=T.vs[p+1]||!T.names[p])continue;
    const dx=R[i+2]-R[i],dz=R[i+3]-R[i+1],L=Math.hypot(dx,dz);
    if(L<50)continue;
    const x=R[i]+dx*.42,z=R[i+1]+dz*.42,d=Math.hypot(x-g.fs.x,z-g.fs.z);
    if(d>500||best&&d>=best.d)continue;
    best={v,p,x,z,dx:dx/L,dz:dz/L,L,d};
   }
   if(!best)return {error:'No mapped surface road'};
   // Isolate this game test from unrelated background NPC traffic. Real mapped road, actual production driving code.
   for(const a of T.cars)if(a.body)g.physics.remove(a.body);
   T.cars.length=0;T.peds.length=0;T.maxCars=0;
   const sedan=g.crowd.carModels.find(c=>c.m.id==='sedan').m,dir=T.dir?.[best.p]||1;
   const a=T.spawn('car',best.v);a.car={model:sedan,paint:0x3155a0};T._place(a,best.v,.42,dir);a.speed=0;T.cars.push(a);
   g.fs.x=a.x;g.fs.z=a.z;g.fs.y=a.y+.2;g.fs.mode='walk';g._toggleCar();
   const v=g.driving?.veh;if(!v)return {error:'Entering car failed'};
   const old={x:v.x,z:v.z};
   g.audio.unlock();
   for(let i=0;i<28;i++){g._driveCar(.033,{throttle:1});g.crowd.update(.033,g.fs);}
   const distance=Math.hypot(v.x-old.x,v.z-old.z),roll=a.wheelRoll,rendered=g.crowd.carById.get('sedan').wheelUnit.count;
   // Place a stopped car along this actual heading and close slowly enough to verify contact.
   const [hx,hz]=v.heading,o={id:9001,kind:'car',x:v.x+hx*7,y:v.y+.75,z:v.z+hz*7,hx,hz,speed:0,deadT:0,detached:true,car:{model:sedan,paint:0xb64c29}};
   T.cars.push(o);v.v=10;
   const initial=v.hp;
   for(let i=0;i<22;i++){g._driveCar(.033,{throttle:0});g.crowd.update(.033,g.fs);if(v.hp<initial)break;}
   const impact=v.hp<initial&&v.v<10&&(o.integrity??100)<100;
   g.crowd.night=1;g._driveCar(.033,{throttle:0,brake:true});g.crowd.update(.033,g.fs);
   const lampCount=g.crowd.carLampMesh.count;
   g.camera.position.set(v.x-hx*7+hz*4,v.y+3.2,v.z-hz*7-hx*4);g.camera.lookAt(v.x,v.y+.8,v.z);g.gfx.render(1);
   const png=g.canvas.toDataURL().split(',')[1];
   g.audio.update(.033);
   if(!g.carInterior){g.cockpit=true;g.step(1/60);g.cockpit=false;}
   const cockpit=g.carInterior.eye(v,sedan.w,a.driverSide,sedan);
   return {distance,roll,rendered,impact,remainingHp:v.hp,otherIntegrity:o.integrity,lampCount,trim:g.crowd.carById.get('sedan').trim.count+g.crowd.carById.get('sedan').dentTrim.count,engine:!!g.audio.engineOsc,ctxState:g.audio.ctx?.state,cockpitFinite:cockpit.p.every(Number.isFinite),contextLost:g.renderer.getContext().isContextLost(),png};
 });
 console.log({...r,png:undefined});
 assert.ok(!r.error);assert.ok(r.distance>.35,JSON.stringify({...r,png:undefined}));
 assert.ok(Math.abs(r.roll)>.1&&r.rendered>=4);
 assert.ok(r.impact&&r.remainingHp<100);assert.ok(r.lampCount>=4&&r.trim>=2);
 assert.ok(r.engine&&r.cockpitFinite&&!r.contextLost);assert.deepEqual(errors,[]);
 writeFileSync('/tmp/meridian-car-game-phone.png',Buffer.from(r.png,'base64'));
}finally{await browser.close();}
