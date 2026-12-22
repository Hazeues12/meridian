import assert from 'node:assert/strict';
import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';import {mkdirSync,writeFileSync} from 'node:fs';import {resolve} from 'node:path';import puppeteer from 'puppeteer-core';
import sa from '../src/data/local/south-africa-arrivals.json' with {type:'json'};
const root=resolve(process.env.MERIDIAN_BUILD_ROOT??'dist/web'),shots=process.env.SHOTS??'/tmp/sa-mark-views';mkdirSync(shots,{recursive:true});
const server=createServer(async(req,res)=>{try{const path=new URL(req.url,'http://localhost').pathname,f=resolve(root,'.'+(path==='/'?'/index.html':path));if(!f.startsWith(root+'/'))throw Error();res.setHeader('Content-Type',f.endsWith('.html')?'text/html':f.endsWith('.json')?'application/json':'application/octet-stream');res.end(await readFile(f));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port,origin=process.env.MERIDIAN_URL??base;
const b=await puppeteer.launch({executablePath:process.env.CHROME??'/usr/bin/chromium',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-certificate-errors',...(origin!==base&&process.env.HTTPS_PROXY?['--proxy-server='+new URL(process.env.HTTPS_PROXY).origin]:[])]});
try{
 const p=await b.newPage(),errors=[];await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(/Shader Error|VALIDATE_STATUS|WebGLProgram/i.test(m.text()))errors.push(m.text().slice(0,500));});
 await p.setRequestInterception(true);p.on('request',r=>r.url().startsWith(origin)||!/^https?:/.test(r.url())?r.continue():r.abort());
 await p.goto(origin+'/?touch=1');await p.waitForFunction('window.__meridian?.ui',{timeout:90000});await p.evaluate(([lat,lon])=>{const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.terrain.drape.aerial=false;g.weather.useLive=false;g.director.nextSpawn=1e9;g.ui.setOpen('map');const input=document.querySelector('input[aria-label="Find a place or coordinates"]');input.value=lat+', '+lon;input.dispatchEvent(new Event('input',{bubbles:true}));const btn=[...document.querySelectorAll('button')].find(b=>b.textContent.startsWith('Travel to '));btn.click();g.clock.lon=lon;g.clock.setLocalHour(12);},sa.highway);
 await p.waitForFunction(marked=>{const g=__meridian;for(let i=0;i<6;i++)g.step(.033);const codes=[...g.city.recs.values()].flatMap(r=>Array.from(r.cell?.roads?.geometry.attributes.aRoadPaint?.array??[]).filter((x,i)=>i%4===2&&x>0).map(Math.floor));return g.traffic.names?.includes('N1')&&codes.length&&(!marked||codes.some(v=>v>=18&&v<=28));},{timeout:60000,polling:150},process.env.BASELINE!=='1');
 const r=await p.evaluate(()=>{
 const g=__meridian,T=g.traffic,codes=new Set(),q=[];
 for(const rec of g.city.recs.values()){const paint=rec.cell?.roads?.geometry.attributes.aRoadPaint?.array??[];for(let i=2;i<paint.length;i+=4)if(paint[i]>0)codes.add(Math.floor(paint[i]));}
 for(let v=0;v<T.segPoly.length-1;v++){const i=2*v,k=T.segPoly[v];if(T.names[k]!=='N1'||v+1>=T.vs[k+1]||T.flags[k])continue;const x=(T.rv[i]+T.rv[i+2])/2,z=(T.rv[i+1]+T.rv[i+3])/2,dx=T.rv[i+2]-T.rv[i],dz=T.rv[i+3]-T.rv[i+1],L=Math.hypot(dx,dz),y=g.env.groundAt(x,z);if(L<35||Math.hypot(x-g.fs.x,z-g.fs.z)>850||T.roadNear(x,z,y+1)!=='N1')continue;q.push({x,z,dx:dx/L,dz:dz/L,y,L,dir:T.dir[k]||1,oneWay:!!T.dir[k]});}
 q.sort((a,b)=>Number(b.oneWay)-Number(a.oneWay)||b.L-a.L);const a=q[0];if(!a)return {error:'No visible mapped N1 segment',codes:[...codes]};
 const dx=a.dx*a.dir,dz=a.dz*a.dir,lookX=a.x+dx*35,lookZ=a.z+dz*35,y=g.env.groundAt(a.x,a.z);
 Object.assign(g.fs,{x:a.x,z:a.z,y:y+1,mode:'ground',vx:0,vy:0,vz:0});Object.assign(g.state.hero,g.frame.toLL(a.x,a.z));g.ui.placeT=0;g.ui.update(.033,{});
 g.camera.position.set(a.x-dx*8,y+4.5,a.z-dz*8);g.camera.lookAt(lookX,g.env.groundAt(lookX,lookZ)+1.7,lookZ);g.gfx.render(g.sky.uniforms.uNight.value);
 return {codes:[...codes].sort((a,b)=>a-b),road:g.ui.roadS.textContent,area:g.ui.areaS.textContent,guard:g.guard.total,direction:a.dir,oneWay:a.oneWay,png:g.canvas.toDataURL().split(',')[1]};
 });
 if(r.png){writeFileSync(shots+'/'+(process.env.BASELINE==='1'?'before':'after')+'.png',Buffer.from(r.png,'base64'));delete r.png;}
 console.log(JSON.stringify(r));assert.equal(r.road,'N1');assert.match(r.area,/Free State(?: Province)?, South Africa/);assert.equal(r.guard,0);if(process.env.BASELINE!=='1')assert.ok(r.codes.some(n=>n===18||n===23||n===24||n===27||n===28));assert.deepEqual(errors,[]);
}finally{await b.close();server.close();}
