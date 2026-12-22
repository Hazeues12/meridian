import assert from 'node:assert/strict';import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';import {mkdirSync,writeFileSync} from 'node:fs';import {resolve} from 'node:path';import puppeteer from 'puppeteer-core';
const root=resolve('dist/web'),shots=process.env.SHOTS??'/tmp/landmark-world';mkdirSync(shots,{recursive:true});
const server=createServer(async(req,res)=>{try{const path=new URL(req.url,'http://localhost').pathname,f=resolve(root,'.'+(path==='/'?'/index.html':path));if(!f.startsWith(root+'/'))throw Error();res.setHeader('Content-Type',f.endsWith('.html')?'text/html':f.endsWith('.json')?'application/json':f.endsWith('.js')?'text/javascript':'application/octet-stream');res.end(await readFile(f));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port,origin=process.env.MERIDIAN_URL??base;
const b=await puppeteer.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-certificate-errors',...(origin!==base&&process.env.HTTPS_PROXY?['--proxy-server='+new URL(process.env.HTTPS_PROXY).origin]:[])]});
const cases=[['nairobi-kicc','Kenyatta',105],['bogota-colpatria','Colpatria',196],['montevideo-salvo','Palacio Salvo',95]];
try{
 const p=await b.newPage(),errors=[];await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(/Shader Error|VALIDATE_STATUS|WebGLProgram/i.test(m.text()))errors.push(m.text().slice(0,500));});
 await p.setRequestInterception(true);p.on('request',r=>r.url().startsWith(origin)||!/^https?:/.test(r.url())?r.continue():r.abort());await p.goto(origin+'/?touch=1');await p.waitForFunction('window.__meridian?.landmarks',{timeout:90000});await p.evaluate(()=>{const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.terrain.drape.aerial=false;g.weather.useLive=false;g.director.nextSpawn=1e9;g.ui.setOpen(null);});
 // Global mapped POI search from initial New York, without needing a Colombia tile first.
 await p.evaluate(()=>{const g=__meridian;g.ui.setOpen('map');const i=document.querySelector('input[aria-label="Find a place or coordinates"]');i.value='Mirador Torre Colpatria';i.dispatchEvent(new Event('input',{bubbles:true}));});
 await p.waitForFunction(()=>[...document.querySelectorAll('button[data-public-place]')].some(x=>x.textContent.includes('Mirador Torre Colpatria')),{timeout:15000});
 console.log('Remote public destination lookup passed.');
 for(const [id,name,height]of cases){
  await p.evaluate(({id,name})=>{const g=__meridian;g.ui.setOpen('map');const i=document.querySelector('input[aria-label="Find a place or coordinates"]');i.value=name;i.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('[data-landmark="'+id+'"]').click();g.clock.lon=g.state.hero.lon;g.clock.setLocalHour(12);},{id,name});
  await p.waitForFunction(({id})=>{const g=__meridian;for(let j=0;j<4;j++)g.step(.033);const r=g.landmarks.live.get(id);if(!r?.blk)return false;const c=g.stream.coverageAt(r.L.lat,r.L.lon);return c.roads>0&&c.buildings>0&&r.suppressed?.size>0;},{timeout:65000,polling:160},{id});
  const v=await p.evaluate(({id})=>{const g=__meridian;for(let j=0;j<40;j++)g.step(.033);const r=g.landmarks.live.get(id),I=g.buildings;g.clock.lon=g.state.hero.lon;g.clock.setLocalHour(12);g.landmarks._reseat(r);g.landmarks._clearSite(r);
   const H=Math.max(...[...r.ids.keys()].map(i=>I.top[i]-I.base[i])),siteTop=r.g0+H;
   const ids=[...r.suppressed].map(([i,rec])=>rec.tile.arrays.b_id[i-rec.blk.start]);const genuine=ids.every(id=>r.L.sourceIds.includes(id));
   const nearby=[];I.queryRadius(r.x,r.z,120,i=>{const rec=g.city._recOf(i);if(rec&&!r.L.sourceIds.includes(rec.tile.arrays.b_id[i-rec.blk.start]))nearby.push(i);});
   const p=r.L.parts[0],partIndex=r.blk.start,xx=(I.bb[4*partIndex]+I.bb[4*partIndex+2])/2,zz=(I.bb[4*partIndex+1]+I.bb[4*partIndex+3])/2,solid=I.containsAt(xx,I.bot[partIndex]+(I.top[partIndex]-I.bot[partIndex])*.5,zz)>=0;
   let view=null;const target=[r.x,r.g0+H*.56,r.z];
   for(let k=0;k<12;k++){const a=k*Math.PI/6,D=Math.max(140,H*1.55),x=r.x+Math.sin(a)*D,z=r.z+Math.cos(a)*D,y=Math.max(r.g0+H*1.05+50,(Number.isFinite(I.topAt(x,z))?I.topAt(x,z):r.g0)+30);
    const h=I.raycast(x,y,z,...target);if(!h||r.ids.has(h.i)){view={x,y,z};break;}}
   view??={x:r.x+H*1.3,y:r.g0+H*1.7+70,z:r.z+H*1.5};
   g.camera.position.set(view.x,view.y,view.z);g.camera.lookAt(...target);g.gfx.render(g.sky.uniforms.uNight.value);
   return {id,H,suppressed:ids,genuine,nearby:nearby.length,solid,parts:r.ids.size,guard:g.guard.total,png:g.canvas.toDataURL().split(',')[1]};
  },{id});writeFileSync(shots+'/'+id+'.png',Buffer.from(v.png,'base64'));delete v.png;console.log(JSON.stringify(v));assert.ok(Math.abs(v.H-height)<.3&&v.genuine&&v.suppressed.length&&v.nearby&&v.solid&&!v.guard,id+' '+JSON.stringify(v));
 }
 assert.deepEqual(errors,[]);
}finally{await b.close();server.close();}
