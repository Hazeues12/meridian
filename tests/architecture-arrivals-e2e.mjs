import assert from 'node:assert/strict';import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';import {mkdirSync,writeFileSync} from 'node:fs';import {resolve} from 'node:path';import puppeteer from 'puppeteer-core';import {lon2tx,lat2ty} from '../src/core/tiles.js';
const root=resolve('dist/web'),shots=process.env.SHOTS??'/tmp/architecture-game';mkdirSync(shots,{recursive:true});
const server=createServer(async(req,res)=>{try{const path=new URL(req.url,'http://localhost').pathname,f=resolve(root,'.'+(path==='/'?'/index.html':path));if(!f.startsWith(root+'/'))throw Error();res.setHeader('Content-Type',f.endsWith('.html')?'text/html':f.endsWith('.json')?'application/json':f.endsWith('.js')?'text/javascript':'application/octet-stream');res.end(await readFile(f));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const local='http://127.0.0.1:'+server.address().port,origin=process.env.MERIDIAN_URL??local;
const b=await puppeteer.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-certificate-errors',...(process.env.HTTPS_PROXY&&origin!==local?['--proxy-server='+new URL(process.env.HTTPS_PROXY).origin]:[])]});
const samples=[['Vienna',48.210874,16.357069,100],['Paris',48.861311,2.340566,100],['Barcelona',41.388669,2.167979,10],['Tokyo_Station',35.6812,139.7671,10],['Hong_Kong',22.281389,114.158231,50],['New_York',40.758,-73.9855,500],['Sydney',-33.8688,151.2093,50]];
try{const p=await b.newPage(),errors=[];await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(/Shader Error|VALIDATE_STATUS|WebGLProgram/i.test(m.text()))errors.push(m.text().slice(0,500));});await p.setRequestInterception(true);p.on('request',r=>r.url().startsWith(origin)||!/^https?:/.test(r.url())?r.continue():r.abort());await p.goto(origin+'/?touch=1');await p.waitForFunction('window.__meridian?.city',{timeout:90000});await p.evaluate(()=>{const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.terrain.drape.aerial=false;g.weather.useLive=false;g.director.nextSpawn=1e9;g.ui.setOpen(null)});
for(const [name,lat,lon,min]of samples){
 const key='14/'+lon2tx(lon,14)+'/'+lat2ty(lat,14);
 await p.evaluate(({lat,lon})=>{const g=__meridian;g.ui.setOpen('map');const input=document.querySelector('input[aria-label="Find a place or coordinates"]');input.value=lat+', '+lon;input.dispatchEvent(new Event('input',{bubbles:true}));const go=[...document.querySelectorAll('button')].find(x=>x.textContent.startsWith('Travel to '));if(!go)throw Error('No coordinate button');go.click();g.clock.lon=lon;g.clock.setLocalHour(12);g.step(.033);},{lat,lon});
 await p.waitForFunction(({key,min})=>{const g=__meridian;for(let i=0;i<4;i++)g.step(.033);const r=g.stream.recs.get(key),I=g.stream.index;if(!r?.blk||r.state!=='ready')return false;let count=0;for(let i=r.blk.start;i<r.blk.start+r.blk.n;i++)if(I.architecture.has(i))count++;return count>=min&&g.city.recs.get(key)?.cell?.bMesh;},{timeout:65000,polling:200},{key,min});
 const v=await p.evaluate(({key,lat,lon})=>{const g=__meridian,f=g.fs,I=g.stream.index,r=g.stream.recs.get(key);for(let j=0;j<24;j++)g.step(.033);
 let count=0,plans=0,hit=false,focus=null;
 for(let i=r.blk.start;i<r.blk.start+r.blk.n;i++){
  if(I.architecture.has(i))count++;const a=I.roofPlans.get(i);if(!a)continue;plans++;
  if(!hit)for(const t of a.triangles){const x=(t[0]+t[3]+t[6])/3,z=(t[2]+t[5]+t[8])/3,y=(t[1]+t[4]+t[7])/3;if(Math.abs(I.topAt(x,z)-y)>.01)continue;
    const h=I.raycast(x,y+10,z,x,y-5,z);if(h?.i===i&&Math.abs(h.y-y)<.01){hit=true;focus={x,z,y};break;}}
 }
 const q=focus??{x:f.x,z:f.z,y:g.terrain.surfaceAt(f.x,f.z)};g.camera.position.set(q.x+65,q.y+100,q.z+72);g.camera.lookAt(q.x,q.y,q.z);g.gfx.render(g.sky.uniforms.uNight.value);
 return {count,plans,hit,coverage:g.stream.coverageAt(lat,lon),guard:g.guard.total,png:g.canvas.toDataURL().split(',')[1]};
 },{key,lat,lon});writeFileSync(shots+'/'+name+'.png',Buffer.from(v.png,'base64'));delete v.png;console.log(name,JSON.stringify(v));
 assert.ok(v.count>=min&&v.plans>0&&v.hit&&!v.guard,name+' '+JSON.stringify(v));
}
assert.deepEqual(errors,[]);
}finally{await b.close();server.close();}
