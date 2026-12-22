// Phone-width arrivals at places the old low-resolution country map missed.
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
  const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.director.nextSpawn=1e9;g.ui.setOpen(null);
  g.terrain.drape.aerial=false;
 });
 for(const [place,lat,lon,id,label] of [
  ['Geneva',46.21,6.14,756,/Switzerland/], ['Vaduz',47.134,9.517,438,/Liechtenstein/],
  ['Apia',-13.842,-171.739,882,/Samoa/], ['Port Vila',-17.733,168.317,548,/Vanuatu/],
  ['Tórshavn',62.03002,-6.82003,234,/Faroe Islands|Faeroe Islands|Denmark/],
  ['Hagåtña',13.470,144.750,316,/Guam/],
  ['Brazzaville',-4.25724,15.28274,178,/Congo/],
  ['Jamestown',-15.9251,-5.7178,654,/Saint Helena|St\. Helena/],
  ['Majuro',7.08971,171.38027,584,/Marshall Islands/],
  ['Koror',7.33978,134.47326,585,/Palau/],
  ['South Tarawa',1.3278,172.97696,296,/Kiribati/],
 ]){
  await p.evaluate(([a,b])=>{const g=__meridian;g.teleport(a,b,45);g.ui.setOpen(null);},[lat,lon]);
  await p.waitForFunction(([a,b])=>{
   const g=__meridian;for(let i=0;i<3;i++)g.step(.033);
   return g.stream.coverageAt(a,b).roads>0&&Number.isFinite(g.elev.sample(a,b));
  },{timeout:27000,polling:200},[lat,lon]);
  const r=await p.evaluate(([a,b])=>{
   const g=__meridian;g.ui.placeT=0;g.ui.update(.033,{});
   const rect=g.ui.areaS.getBoundingClientRect();
   return {id:g.ui._roadCountry,location:g.ui.areaS.textContent,...g.stream.coverageAt(a,b),fits:rect.left>=0&&rect.right<=innerWidth};
  },[lat,lon]);
  assert.equal(r.id,id,place+' '+JSON.stringify(r));assert.match(r.location,label);assert.ok(r.fits);assert.ok(r.roads>0);
  assert.ok(r.buildings>0,place+' '+JSON.stringify(r));console.log(place,r.location,r.roads,r.buildings);
 }
 assert.deepEqual(errors,[]);
}finally{await browser?.close();server.close();}
