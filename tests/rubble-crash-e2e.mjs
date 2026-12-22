// Regression for a phone session freezing after lifting a building: the
// follow-on impact can try to shatter a small piece with duplicate seeds.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import puppeteer from 'puppeteer-core';
const root=resolve('dist/web');
const server=createServer(async (req,res)=>{
 try {
  const path=new URL(req.url,'http://localhost').pathname;
  const file=resolve(root,'.'+(path==='/'?'/index.html':path));
  if(!file.startsWith(root+'/'))throw Error();
  const mime=file.endsWith('.html')?'text/html':file.endsWith('.json')?'application/json':file.endsWith('.js')?'text/javascript':'application/octet-stream';
  res.setHeader('Content-Type',mime);res.end(await readFile(file));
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
 const url=process.env.MERIDIAN_URL??'http://127.0.0.1:'+server.address().port+(process.env.MERIDIAN_PAGE??'/');
 await p.goto(url+'?touch=1',{waitUntil:'domcontentloaded'});
 await p.waitForFunction('window.__meridian?.ui',{timeout:90000});
 await p.evaluate(()=>{
  const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.director.nextSpawn=1e9;g.ui.setOpen(null);
  g.teleport(24.87319,66.98717,1); // Bihar Colony, Lyari
 });
 await p.waitForFunction(()=>{const g=__meridian;g.step(.033);return g.stream.near(g.fs.x,g.fs.z,120).some(r=>r.blk?.n>100);},{timeout:45000,polling:200});
 const result=await p.evaluate(()=>{
  const g=__meridian,I=g.buildings,{x,z}=g.fs;
  const y=g.terrain.groundAt(x,z)+2;
  let piece;
  for(let k=0;k<32&&!piece;k++){
   const angle=k*Math.PI/16;
   piece=g._liftHooks.lift([x,y,z],[Math.cos(angle),0,Math.sin(angle)]);
  }
  if(!piece)return {lifted:false};
  g.powers.heldBuilding=piece;g.step(1/60);
  g.powers._throwBuilding([0,.3,1],g.fs);
  // First a whole building breaks on impact. Then force a corner impact on a
  // small fragment using the worst-case duplicate sequence, in the same tick.
  piece.box.hitE=1e9;g.step(1/60);
  const small=g.debris.pieces.find(p=>p.box.data?.gen===1);
  if(!small)return {lifted:true,thrown:true,firstBreak:false};
  const {box}=small;
  box.half=[.08,.09,.07];box.m=100;box.hitAt=box.p.map(v=>v+5);box.hitE=1e9;
  const rng=g.debris.rng;g.debris.rng=()=>.5;
  try {g.step(1/60);} finally {g.debris.rng=rng;}
  for(let i=0;i<90;i++)g.step(1/60);
  g.gfx.render(g.sky.uniforms.uNight.value);
  return {lifted:true,thrown:true,firstBreak:true,shattered:g.debris.stats.shattered>0,
   finite:g.debris.pieces.every(p=>p.box.p.every(Number.isFinite)),
   stillPlaying:!g.paused,canvas:g.canvas.width>0};
 });
 console.log(result);
 assert.deepEqual(result,{lifted:true,thrown:true,firstBreak:true,shattered:true,finite:true,stillPlaying:true,canvas:true});
 assert.deepEqual(errors,[]);
}finally{await browser?.close();server.close();}
