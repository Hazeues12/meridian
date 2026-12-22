// Phone-size checks from the game itself, with genuine hosted administrative
// shards. Local offline fixtures supply road meshes in the Chicago driving test.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import puppeteer from 'puppeteer-core';
const root=resolve('dist/web');
const server=createServer(async(req,res)=>{
 try{
  const file=new URL(req.url,'http://localhost').pathname,path=resolve(root,'.'+(file==='/'?'/index.html':file));
  if(!path.startsWith(root+'/'))throw Error();
  const bytes=await readFile(path);
  if(path.endsWith('.html'))res.setHeader('Content-Type','text/html');
  if(path.endsWith('.json'))res.setHeader('Content-Type','application/json');
  res.end(bytes);
 }catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-certificate-errors'];
if(process.env.MERIDIAN_URL&&process.env.HTTPS_PROXY)args.push('--proxy-server='+new URL(process.env.HTTPS_PROXY).origin);
const browser=await puppeteer.launch({executablePath:process.env.CHROME??'/usr/bin/chromium',args});
try{
 const p=await browser.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.setViewport({width:390,height:690,isMobile:true,hasTouch:true});
 const url=process.env.MERIDIAN_URL??'http://127.0.0.1:'+server.address().port+'/';
 await p.goto(url+'?touch=1',{waitUntil:'domcontentloaded'});
 await p.waitForFunction('window.__meridian?.ui?.areaS',{timeout:90000});
 await p.evaluate(()=>{
  const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.director.nextSpawn=1e9;
  g.terrain.drape.aerial=false;g.elev.offline=true;
 });
 for(const [name,lat,lon,admin] of [
  ['Iqaluit',63.7473,-68.5172,'Nunavut'],['Sidi Bouzid',35.038,9.484,'Governorate'],
  ['Chamonix',45.923665,6.869431,'Haute-Savoie'],['London',51.5074,-.1278,'England'],
  ['Tokyo',35.68124,139.76714,'Tokyo Metropolis'],['Murchison',-41.805558,172.32797,'Tasman'],
 ]){
  await p.evaluate(({lat,lon})=>{const g=__meridian;g.teleport(lat,lon,90);g.ui.setOpen(null);g.ui.placeT=0;g.ui.update(.033,{});},{lat,lon});
  try{ await p.waitForFunction(k=>{
   const g=__meridian;g.ui.placeT=0;g.ui.update(.033,{});return g.ui.areaS.textContent.includes(k);
  },{timeout:18000,polling:150},admin); }catch(e){
   const diag=await p.evaluate(()=>{const g=__meridian;return {area:g.ui.areaS.textContent,lat:g.state.hero.lat,lon:g.state.hero.lon,c:g.ui._roadCountry,keys:[...g.ui.adminLabels.cells.keys()],retry:[...g.ui.adminLabels.retry.keys()],pending:[...g.ui.adminLabels.loading],url:g.ui.adminLabels.url?.href};});
   throw Error(name+' '+JSON.stringify(diag)+' '+errors.join('; '),{cause:e});
  }
  const v=await p.evaluate(()=>{
   const a=__meridian.ui,loc=a.areaS.getBoundingClientRect();
   return {area:a.areaS.textContent,road:a.roadS.hidden?'':a.roadS.textContent,left:loc.left,right:loc.right,screen:innerWidth};
  });
  if(name==='Murchison')assert.match(v.area,/Murchison/);
  assert.ok(v.left>=0&&v.right<=v.screen&&v.road==='',JSON.stringify(v));console.log(name,v.area);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();server.close();}
