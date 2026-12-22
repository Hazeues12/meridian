import assert from 'node:assert/strict';import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';import {mkdirSync,writeFileSync} from 'node:fs';import {resolve} from 'node:path';import puppeteer from 'puppeteer-core';
import sa from '../src/data/local/south-africa-arrivals.json' with {type:'json'};
const root=resolve(process.env.MERIDIAN_BUILD_ROOT??'dist/web'),shots=process.env.SHOTS??'/tmp/sa-views';mkdirSync(shots,{recursive:true});
const server=createServer(async(req,res)=>{try{const path=new URL(req.url,'http://localhost').pathname,f=resolve(root,'.'+(path==='/'?'/index.html':path));if(!f.startsWith(root+'/'))throw Error();res.setHeader('Content-Type',f.endsWith('.html')?'text/html':f.endsWith('.json')?'application/json':f.endsWith('.js')?'text/javascript':'application/octet-stream');res.end(await readFile(f));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port,origin=process.env.MERIDIAN_URL??base;
const b=await puppeteer.launch({executablePath:process.env.CHROME??'/usr/bin/chromium',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-certificate-errors',...(origin!==base&&process.env.HTTPS_PROXY?['--proxy-server='+new URL(process.env.HTTPS_PROXY).origin]:[])]});
const cases=[['Winburg',sa.town.lat,sa.town.lon,'Free State','De Villiers Street · R709',true],['Sandton',sa.city.lat,sa.city.lon,'Gauteng','Maude Street',true],['Nairobi',-1.2814,36.81471,'Kenya',null,false]];
try{
 const p=await b.newPage(),errors=[];await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(/Shader Error|VALIDATE_STATUS|WebGLProgram/i.test(m.text()))errors.push(m.text().slice(0,500));});
 await p.setRequestInterception(true);p.on('request',r=>r.url().startsWith(origin)||!/^https?:/.test(r.url())?r.continue():r.abort());
 const manifest=await (await fetch(base+'/data/starter-map/manifest.json')).json();
 if(origin===base){assert.equal(manifest.southAfrica.corridor.status,'connected');assert.ok(manifest.southAfrica.corridor.tileCount>=5);assert.ok(manifest.southAfrica.corridor.maxJoinStep<.1);assert.equal(manifest.southAfrica.failures.length,0);}
 await p.goto(origin+'/?touch=1');await p.waitForFunction('window.__meridian?.ui',{timeout:90000});await p.evaluate(()=>{const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.terrain.drape.aerial=false;g.weather.useLive=false;g.director.nextSpawn=1e9;g.ui.setOpen(null);});
 for(const [name,lat,lon,area,road,rich] of cases){
  await p.evaluate(({name})=>{const g=__meridian;g.ui.setOpen('map');const i=document.querySelector('input[aria-label="Find a place or coordinates"]');i.value=name;i.dispatchEvent(new Event('input',{bubbles:true}));const btn=[...document.querySelectorAll('button')].find(b=>b.textContent.startsWith(name+','));if(!btn)throw Error(name+' search failed');btn.click();g.clock.lon=g.state.hero.lon;g.clock.setLocalHour(12);},{name});
  await p.waitForFunction(({lat,lon,area,rich,road})=>{const g=__meridian;for(let j=0;j<6;j++)g.step(.033);g.ui.placeT=0;g.ui.update(.033,{});const c=g.stream.coverageAt(lat,lon),r=g.stream.tileAt(lat,lon)[0];return c.roads>0&&c.buildings>0&&Number.isFinite(g.elev.sample(lat,lon))&&g.ui.areaS.textContent.includes(area)&&(!rich||r?.extra?.blk?.n>=100)&&g.traffic.names?.some(n=>road?n===road:!!n);},{timeout:65000,polling:140},{lat,lon,area,rich,road});
  const r=await p.evaluate(({name,lat,lon,road,rich})=>{
   const g=__meridian,T=g.traffic,q=g.stream.tileAt(lat,lon)[0],center=g.frame.toLocal(lat,lon);
   let closest=null;for(let v=0;v<T.segPoly.length-1;v++){const i=v*2,pi=T.segPoly[v];if(v+1>=T.vs[pi+1]||T.flags[pi]||road&&T.names[pi]!==road||!T.names[pi])continue;
    const x=(T.rv[i]+T.rv[i+2])/2,z=(T.rv[i+1]+T.rv[i+3])/2,L=Math.hypot(T.rv[i+2]-T.rv[i],T.rv[i+3]-T.rv[i+1]),dist=Math.hypot(x-center.x,z-center.z);if(L<12||dist>1400||closest&&dist>closest.dist)continue;
    const y=g.env.groundAt(x,z);if(T.roadNear(x,z,y+1)!==T.names[pi])continue;closest={v,pi,x,z,y,dist,dx:(T.rv[i+2]-T.rv[i])/L,dz:(T.rv[i+3]-T.rv[i+1])/L,name:T.names[pi]};}
   if(!closest)return {error:'Missing road',name,label:g.ui.areaS.textContent,roadNames:T.names.filter(Boolean).slice(0,30)};
   const a=closest;Object.assign(g.fs,{x:a.x,z:a.z,y:a.y+1,mode:'ground',vx:0,vy:0,vz:0,depth:0});Object.assign(g.state.hero,g.frame.toLL(a.x,a.z));g.ui.placeT=0;g.ui.update(.033,{});
   const observed=g.ui.roadS.textContent,area=g.ui.areaS.textContent;const veh=T.spawn('car',a.v),d=T.dir?.[a.pi]||1;T._place(veh,a.v,.5,d);T.cars.unshift(veh);g._toggleCar();const v=g.driving?.veh;let moved=0;if(v){const x=v.x,z=v.z;for(let j=0;j<25;j++)g._driveCar(.033,{throttle:1});moved=Math.hypot(x-v.x,z-v.z);}
   const crowds={cars:T.cars.length,pedestrians:T.peds?.length??T.walkers?.length??null};g.camera.position.set(a.x-a.dx*8-a.dz*4,a.y+5,a.z-a.dz*8+a.dx*4);g.camera.lookAt(a.x+a.dx*50,a.y+2,a.z+a.dz*50);g.gfx.render(g.sky.uniforms.uNight.value);
   return {expected:a.name,observed,area,moved,extra:q?.extra?.blk?.n??0,coverage:g.stream.coverageAt(lat,lon),crowds,guard:g.guard.total,png:g.canvas.toDataURL().split(',')[1]};
  },{name,lat,lon,road,rich});
  if(r.png){writeFileSync(shots+'/'+name+'.png',Buffer.from(r.png,'base64'));delete r.png;}console.log(name,JSON.stringify(r));assert.ok(!r.error&&r.observed===r.expected&&r.area.includes(area)&&r.moved>.1&&!r.guard,JSON.stringify(r));if(rich)assert.ok(r.extra>=100);
 }
 // Rural motorway is deliberately outside the town center. On the actual
 // hosted graph the N1 ground label survives the direction/terrain filtering.
 await p.evaluate(({lat,lon})=>{const g=__meridian;g.ui.setOpen('map');const i=document.querySelector('input[aria-label="Find a place or coordinates"]');i.value=lat+','+lon;i.dispatchEvent(new Event('input',{bubbles:true}));const btn=[...document.querySelectorAll('button')].find(b=>b.textContent.startsWith('Travel to '));if(!btn)throw Error('Coordinate travel unavailable');btn.click();},{lat:sa.highway[0],lon:sa.highway[1]});
 await p.waitForFunction(({lat,lon})=>{const g=__meridian;for(let j=0;j<5;j++)g.step(.033);return g.stream.coverageAt(lat,lon).roads>0&&g.traffic.names?.includes('N1')&&Number.isFinite(g.elev.sample(lat,lon));},{timeout:40000,polling:180},{lat:sa.highway[0],lon:sa.highway[1]});
 const n1=await p.evaluate(()=>{const g=__meridian,t=g.traffic;
  for(let v=0;v<t.segPoly.length-1;v++){const i=2*v,k=t.segPoly[v];if(v+1>=t.vs[k+1]||t.names[k]!=='N1'||t.flags[k])continue;const x=(t.rv[i]+t.rv[i+2])/2,z=(t.rv[i+1]+t.rv[i+3])/2,y=g.env.groundAt(x,z);if(Math.hypot(x-g.fs.x,z-g.fs.z)>800||t.roadNear(x,z,y+1)!=='N1')continue;Object.assign(g.fs,{x,z,y:y+1,mode:'ground',vx:0,vy:0,vz:0});Object.assign(g.state.hero,g.frame.toLL(x,z));g.ui.placeT=0;g.ui.update(.033,{});return {road:g.ui.roadS.textContent,area:g.ui.areaS.textContent,guard:g.guard.total};}
  return {error:'ground N1 not found'};
 });
 console.log('Winburg N1',JSON.stringify(n1));assert.equal(n1.road,'N1');assert.match(n1.area,/Free State(?: Province)?, South Africa/);assert.equal(n1.guard,0);
 assert.deepEqual(errors,[]);
}finally{await b.close();server.close();}
