import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import puppeteer from 'puppeteer-core';

const b=await puppeteer.launch({executablePath:process.env.CHROME??'/usr/bin/chromium',
 args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const p=await b.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',e=>{if(/Shader Error|VALIDATE_STATUS|WebGLProgram/.test(e.text()))errors.push(e.text());});
 await p.setViewport({width:390,height:710,isMobile:true,hasTouch:true});
 await p.setRequestInterception(true);p.on('request',r=>/^https?:/.test(r.url())?r.abort():r.continue());
 await p.goto(pathToFileURL(resolve(process.argv[2]??'dist/meridian.html')).href+'?touch=1');
 await p.waitForFunction('window.__meridian?.city',{timeout:90000});
 await p.evaluate(()=>{const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.director.ladder=null;});
 for(const [label,lat,lon,code] of [
  ['Chicago',41.8811,-87.6316,1],['London',51.5075,-.118,6],
  ['São Paulo',-23.550,-46.633,1],['Nairobi',-1.286,36.821,1],
  ['Sydney',-33.867,151.207,10],['Tokyo',35.6813,139.7671,2],
 ]){
  await p.evaluate((lat,lon)=>{const g=__meridian;g.teleport(lat,lon,35);g.ui.setOpen(null);g.director.nextSpawn=1e8;},lat,lon);
  await p.waitForFunction(code=>{
   const g=__meridian;for(let i=0;i<6;i++)g.step(.04);
   return [...g.city.recs.values()].some(r=>r.cell?.roads?.geometry.attributes.aRoadPaint?.array.some((n,i)=>i%4===2&&Math.floor(n)===code));
  },{timeout:70000,polling:120},code);
  const result=await p.evaluate(()=>{
   const g=__meridian;g.gfx.render(g.sky.uniforms.uNight.value);
   const names=g.stream.near(g.fs.x,g.fs.z,1500).flatMap(r=>r.tile.places).filter(p=>p.nativeName&&p.nativeName!==p.name);
   return {region:g.ui.regionS.textContent,bilingual:names.slice(0,3).map(p=>[p.nativeName,p.name])};
  });
  if(label==='Tokyo')assert.ok(result.bilingual.some(p=>/[\u3040-\u30ff\u3400-\u9fff]/u.test(p[0])),JSON.stringify(result));
  console.log(label,result);
 }
 assert.deepEqual(errors,[]);
}finally{await b.close();}
