import assert from 'node:assert/strict';import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';import {resolve} from 'node:path';import puppeteer from 'puppeteer-core';
const root=resolve('dist/web'),manifest=JSON.parse(await readFile(root+'/data/starter-map/manifest.json','utf8')),index=manifest.globalArrival;
assert.ok(index.coverage.length===260&&index.coverage.filter(a=>a.ready).length>=250);
const sw=await readFile(root+'/sw.js','utf8');assert.ok(!index.added.some(key=>sw.includes('data/starter-map/'+key+'.')),'world tiles must not be automatic precache');
const svr=createServer(async(req,res)=>{try{const path=new URL(req.url,'http://localhost').pathname,f=resolve(root,'.'+(path==='/'?'/index.html':path));if(!f.startsWith(root+'/'))throw Error();res.setHeader('Content-Type',f.endsWith('.html')?'text/html':f.endsWith('.json')?'application/json':f.endsWith('.js')?'text/javascript':'application/octet-stream');res.end(await readFile(f));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>svr.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+svr.address().port;
const b=await puppeteer.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{const p=await b.newPage(),errors=[];await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});p.on('pageerror',e=>errors.push(e.message));await p.setRequestInterception(true);p.on('request',r=>r.url().startsWith(origin)||!/^https?:/.test(r.url())?r.continue():r.abort());await p.goto(origin+'/?touch=1');await p.waitForFunction('window.__meridian?.city',{timeout:90000});await p.evaluate(()=>{const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.terrain.drape.aerial=false;g.weather.useLive=false;g.director.nextSpawn=1e9;g.ui.setOpen(null)});
for(const name of ['Majuro','Koror','South Tarawa','Adamstown','Port-aux-Français','Nouméa','Monrovia','Cotonou']){
 const row=index.coverage.find(r=>r.name.endsWith('/ '+name)&&r.ready);assert.ok(row,name);
 await p.evaluate(({lat,lon})=>{const g=__meridian;g.teleport(lat,lon,40);g.ui.setOpen(null);g.clock.lon=lon;g.clock.setLocalHour(13);},row);
 const ekey=row.terrain.slice('terrain/'.length);
 await p.waitForFunction(({lat,lon,ekey})=>{const g=__meridian;for(let i=0;i<4;i++)g.step(.033);const c=g.stream.coverageAt(lat,lon);return c.roads>0&&c.buildings>0&&g.elev.tiles.get(ekey)?.state==='ready';},{timeout:40000,polling:150},{...row,ekey});
 const stats=await p.evaluate(({lat,lon})=>{const g=__meridian;g.ui.placeT=0;g.ui.update(.033,{});return {coverage:g.stream.coverageAt(lat,lon),label:g.ui.areaS.textContent,finite:Number.isFinite(g.env.groundAt(g.fs.x,g.fs.z)),errors:g.guard.total};},row);
 assert.ok(stats.finite&&!stats.errors);console.log(name,JSON.stringify(stats));
}
assert.deepEqual(errors,[]);
}finally{await b.close();svr.close();}
