// Uses real streamed world tiles and the same UI a player uses to travel.
// Build web first, or set MERIDIAN_URL to the hosted build.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import puppeteer from 'puppeteer-core';
const root=resolve('dist/web');
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,'http://localhost').pathname;
  const file=resolve(root,'.'+(path==='/'?'/index.html':path));
  if(!file.startsWith(root+'/'))throw Error();
  res.setHeader('Content-Type',file.endsWith('.html')?'text/html':file.endsWith('.json')?'application/json':file.endsWith('.js')?'text/javascript':'application/octet-stream');
  res.end(await readFile(file));
 }catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 const args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-certificate-errors'];
 if(process.env.HTTPS_PROXY)args.push('--proxy-server='+new URL(process.env.HTTPS_PROXY).origin);
 browser=await puppeteer.launch({executablePath:process.env.CHROME??'/usr/bin/chromium',args});
 const p=await browser.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.setViewport({width:390,height:720,isMobile:true,hasTouch:true});
 const url=process.env.MERIDIAN_URL??'http://127.0.0.1:'+server.address().port+'/';
 await p.goto(url+'?touch=1',{waitUntil:'domcontentloaded'});
 await p.waitForFunction('window.__meridian?.ui',{timeout:90000});
 await p.evaluate(()=>{
  const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.director.nextSpawn=1e9;g.ui.setOpen(null);g.terrain.drape.aerial=false;
 });
 for(const [name,lat,lon,area,knownRoad,viaSearch] of [
  ['Tórshavn',62.03002,-6.82003,'Streymoy',null,false],
  ['Geneva',46.21,6.14,'Canton of Geneva',null,false],
  ['Adamstown',-25.06597,-130.10147,'Pitcairn Islands','Big Ridge Road',true],
  ['Port-aux-Français',-49.34916,70.21937,'Kerguelen Islands',null,true],
  ['McMurdo Station',-77.84817,166.6685,'Antarctica','Main Street',true],
 ]){
  const expected=await p.evaluate(({name,lat,lon,viaSearch})=>{
   const g=__meridian;
   if(viaSearch){
    g.ui.setOpen('map');
    const input=document.querySelector('input[aria-label="Find a place or coordinates"]');
    input.value=name;input.dispatchEvent(new Event('input',{bubbles:true}));
    const button=[...document.querySelectorAll('button')].find(b=>b.textContent.startsWith(name+','));
    if(!button)throw Error('No bundled map result: '+name);
    button.click();
   }else{g.teleport(lat,lon,45);g.ui.setOpen(null);}
   return [g.state.hero.lat,g.state.hero.lon];
  },{name,lat,lon,viaSearch});
  assert.ok(Math.abs(expected[0]-lat)<1e-5&&Math.abs(expected[1]-lon)<1e-5,JSON.stringify({name,expected}));
  await p.waitForFunction(([a,b,area,road])=>{
   const g=__meridian;for(let i=0;i<4;i++)g.step(.033);
   g.ui.placeT=0;g.ui.update(.033,{});
   const r=g.stream.coverageAt(a,b);
   return r.roads>0&&r.buildings>0&&Number.isFinite(g.elev.sample(a,b))&&g.ui.areaS.textContent.includes(area)&&(!road||g.traffic.names?.some(n=>n===road));
  },{timeout:45000,polling:230},[lat,lon,area,knownRoad]);
  const r=await p.evaluate(([a,b,road])=>{
   const g=__meridian,h=g.ui.areaS,rect=h.getBoundingClientRect();
   const result={label:h.textContent,...g.stream.coverageAt(a,b),fits:rect.left>=0&&rect.right<=innerWidth};
   if(!road)return result;
   const t=g.traffic;const sampled=[];
   // Move the avatar to the midpoint of the actual mapped road and read the
   // player HUD, rather than treating a tile's name field as gameplay proof.
   for(let v=0;v<t.segPoly.length-1;v++){
    const pi=t.segPoly[v],i=2*v;
    if(v+1>=t.vs[pi+1]||t.names[pi]!==road)continue;
    const x=(t.rv[i]+t.rv[i+2])/2,z=(t.rv[i+1]+t.rv[i+3])/2,y=g.terrain.surfaceAt(x,z)??g.env.groundAt(x,z);
    const ll=g.frame.toLL(x,z);
    if(Math.hypot(ll.lat-a,(ll.lon-b)*Math.cos(a*Math.PI/180))>.026)continue;
    Object.assign(g.fs,{x,z,y:y+1,mode:'ground',vx:0,vy:0,vz:0,depth:0});
    Object.assign(g.state.hero,ll);
    g.ui.placeT=0;g.ui.update(.033,{});
    if(g.ui.roadS.textContent===road){result.road=road;break;}
    sampled.push([t.cls[pi],t.roadContext(x,z,y+1),g.ui.roadS.textContent,g._trafficAt?.frame===g.frame,g.space?.active]);
   }
   if(!result.road)result.trace=sampled.slice(0,6);
   return result;
  },[lat,lon,knownRoad]);
  assert.ok(r.fits,JSON.stringify(r));
  if(name==='Tórshavn')assert.ok(!r.label.includes('Eysturoy'),r.label);
  if(knownRoad)assert.equal(r.road,knownRoad,JSON.stringify(r));
  console.log(name,r);
 }
 assert.deepEqual(errors,[]);
}finally{await browser?.close();server.close();}
