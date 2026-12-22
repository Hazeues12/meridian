import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import puppeteer from 'puppeteer-core';
const dir=process.env.SHOTS??'/tmp/audit-regions';mkdirSync(dir,{recursive:true});
const browser=await puppeteer.launch({executablePath:process.env.CHROME??'/usr/bin/chromium',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const places=[['Tokyo',35.68124,139.76714],['London',51.5074,-.1278],['Nairobi',-1.286389,36.817223],['SaoPaulo',-23.5505,-46.6333],['Sydney',-33.8688,151.2093],['Saguache',38.087,-106.142],['Chicago',41.88019,-87.63195]];
try{
 const p=await browser.newPage(),errors=[],sampled=[];await p.emulate({viewport:{width:390,height:844,deviceScaleFactor:1,isMobile:true,hasTouch:true},userAgent:'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'});
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(/Shader Error|VALIDATE_STATUS|WebGLProgram/i.test(m.text()))errors.push(m.text().slice(0,250));});
 await p.setRequestInterception(true);p.on('request',r=>/^https?:/.test(r.url())?r.abort():r.continue());
 await p.goto(pathToFileURL(resolve(process.argv[2]??'dist/meridian.html')).href+'?touch=1');await p.waitForFunction('window.__meridian?.city',{timeout:90000});
 await p.evaluate(()=>{const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.director.nextSpawn=1e9;g.weather.useLive=false;g.ui.setOpen(null);});
 for(const [name,lat,lon] of places){
  await p.evaluate(([lat,lon])=>{const g=__meridian;g.teleport(lat,lon,32);g.clock.lon=lon;g.clock.setLocalHour(13);g.step(.033);},[lat,lon]);
  try{await p.waitForFunction(()=>{const g=__meridian;for(let i=0;i<3;i++)g.step(.033);return g.traffic.names?.some(Boolean)&&g.stream.near(g.fs.x,g.fs.z,300).some(r=>g.city.recs.get(r.key)?.cell?.roads);},{timeout:25000,polling:200});}catch(e){console.log(name,'map geometry unavailable',e.message);continue;}
  const r=await p.evaluate(()=>{
    const g=__meridian,f=g.fs,T=g.traffic;for(let i=0;i<130;i++)g.step(.033);
    const h=(x,z)=>g.terrain.surfaceAt(x,z)??g.terrain.groundAt(x,z);let best=null;
    for(let v=0;v<T.segPoly.length-1;v++){const i=2*v,p=T.segPoly[v];if(v+1>=T.vs[p+1]||T.cls[p]>5||T.flags[p])continue;
     const dx=T.rv[i+2]-T.rv[i],dz=T.rv[i+3]-T.rv[i+1],D=Math.hypot(dx,dz);if(D<20)continue;
     const x=T.rv[i]+dx*.32,z=T.rv[i+1]+dz*.32,y=h(x,z),d=Math.hypot(x-f.x,z-f.z);if(d>300||best&&d>=best.d||g.buildings.containsAt(x,y+3,z)>=0)continue;
     best={x,y,z,d,dx:dx/D,dz:dz/D,road:T.names[p]};
    }
    if(!best)return {error:'no road viewpoint'};
    g.camera.position.set(best.x,best.y+3.6,best.z);g.camera.lookAt(best.x+best.dx*43,best.y+3.0,best.z+best.dz*43);g.gfx.render(g.sky.uniforms.uNight.value);
    const urban=g.canvas.toDataURL().split(',')[1];
    g.camera.position.set(f.x+65,h(f.x,f.z)+90,f.z+70);g.camera.lookAt(f.x,h(f.x,f.z),f.z);g.gfx.render(g.sky.uniforms.uNight.value);
    const overview=g.canvas.toDataURL().split(',')[1];const controls=[...document.querySelectorAll('#mtouch b')].every(n=>{const a=n.getBoundingClientRect();return a.left>=-1&&a.top>=-1&&a.right<=innerWidth+1&&a.bottom<=innerHeight+1;});
    return {urban,overview,road:best.road,people:T.peds.length,cars:T.cars.length,webglLost:g.renderer.getContext().isContextLost(),controls};
  });
  if(r.error){console.log(name,r);continue}
  for(const kind of ['urban','overview']){writeFileSync(dir+'/'+name+'-'+kind+'.png',Buffer.from(r[kind],'base64'));delete r[kind];}
  sampled.push(name);console.log(name,JSON.stringify(r));assert.equal(r.webglLost,false);assert.equal(r.controls,true);
 }
 console.log('Page errors',errors);assert.deepEqual(errors,[]);assert.equal(sampled.length,places.length,'all sampled places must render a mapped road view');
}finally{await browser.close()}
