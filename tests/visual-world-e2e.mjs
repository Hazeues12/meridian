import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import puppeteer from 'puppeteer-core';

const file=process.argv.slice(2).find(x=>!x.startsWith('--'))??'dist/meridian.html', baseline=process.argv.includes('--baseline');
const target=pathToFileURL(resolve(file)).href;
const dir=process.env.SHOTS??'/tmp/meridian-visual';mkdirSync(dir,{recursive:true});
const stages=[
 ['midtown-intersection',40.75545,-73.98550,13,[-15,5,21],[0,-1,-8]],
 ['central-park-edge',40.77271,-73.97728,18,[10,14,28],[-10,0,-8]],
 ['east-river-crossing',40.70414,-73.99598,35,[22,7,-10],[-28,8,12]],
 ['wales-hillside',52.4205,-3.5168,16,[-13,4,23],[5,-2,-16]],
];
const browser=await puppeteer.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 for(const touch of process.argv.includes('--desktop-only')?[false]:[false,true]){
  const p=await browser.newPage(),err=[];
  p.on('pageerror',e=>err.push(e.message));
  p.on('console',m=>{if(/WebGLProgram|THREE.*shader(?!_compile)|bus handler/i.test(m.text()))err.push(m.text().slice(0,300));});
  await p.setViewport(touch?{width:390,height:844,isMobile:true,hasTouch:true}:{width:960,height:620});
  await p.setRequestInterception(true);p.on('request',r=>/^https?:/.test(r.url())?r.abort():r.continue());
  await p.goto(target+'?touch='+(touch?1:0));
  await p.waitForFunction('window.__meridian?.city',{timeout:90000});
  await p.evaluate(()=>{const g=__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;});
  for(const [name,lat,lon,h,eye,look] of process.argv.includes('--wales-only')?stages.slice(-1):stages){
   await p.evaluate((lat,lon,h)=>{const g=__meridian;g.teleport(lat,lon,h);g.clock.lon=lon;g.clock.setLocalHour(13);g.step(.03);},lat,lon,h);
   await p.waitForFunction(()=>{const g=__meridian;g.step(.033);return g.stream.near(g.fs.x,g.fs.z,150).some(r=>g.city.recs.get(r.key)?.cell&&r.tile.arrays.r_class.length>0);},{timeout:20000,polling:100});
   // Arrival is progressive. Check that local elevation and refreshed city meshes
   // have actually finished before calling a view a final visual result.
   await p.waitForFunction(()=>{
    const g=__meridian;for(let i=0;i<4;i++)g.step(.033);
    const f=g.fs,near=[...g.city.recs.values()].filter(r=>Math.hypot(r.b.cx-f.x,r.b.cz-f.z)-r.b.r*.5<400);
    return near.length>0&&near.every(r=>r.cell&&!r.task&&!r.dirty)&&![...g.terrain.dirty].some(k=>k.startsWith('0:'))&&g.terrain.queue.every(q=>q.k!==0);
   },{timeout:85000,polling:170});
   const r=await p.evaluate((eye,look)=>{
    const g=__meridian,f=g.fs;for(let i=0;i<14;i++)g.step(.029);
    const y=g.terrain.groundAt(f.x,f.z),h=(x,z)=>g.terrain.surfaceAt?.(x,z)??g.terrain.groundAt(x,z);
    if(eye[1]===5||eye[1]===4){
      let best=null;const R=g.traffic.rv;
      for(let i=0;i+3<R.length;i+=2){
        const v=i/2,p=g.traffic.segPoly[v];if(v+1>=g.traffic.vs[p+1]||g.traffic.flags[p]===1||g.traffic.cls[p]>5)continue;
        const ax=R[i],az=R[i+1],dx=R[i+2]-ax,dz=R[i+3]-az,D=Math.hypot(dx,dz);if(D<12)continue;
        const x=ax+dx*.40,z=az+dz*.40,n=Math.hypot(x-f.x,z-f.z);
        if(n>250||best&&n>=best.n||g.buildings.containsAt(x,h(x,z)+4,z)>=0)continue;
        best={x,z,dx:dx/D,dz:dz/D,n};
      }
      if(best){eye=[best.x-f.x,h(best.x,best.z)+3.7-y,best.z-f.z];look=[eye[0]+best.dx*28,eye[1]-.46,eye[2]+best.dz*28];}
    }
    if(eye[1]===7){
      const T=g.traffic;let best=null;
      for(let i=0;i+3<T.rv.length;i+=2){
        const v=i/2,p=T.segPoly[v];if(T.flags[p]!==1||v+1>=T.vs[p+1]||T.cls[p]>4)continue;
        const R=T.rv,x=(R[i]+R[i+2])*.5,z=(R[i+1]+R[i+3])*.5,dist=Math.hypot(x-f.x,z-f.z),L=Math.hypot(R[i+2]-R[i],R[i+3]-R[i+1]),deck=(T.roadY[v]+T.roadY[v+1])*.5;
        if(L<8||deck<2.6||best&&best.dist<dist)continue;
        best={x,z,deck,dist,dx:(R[i+2]-R[i])/L,dz:(R[i+3]-R[i+1])/L};
      }
      if(best){eye=[best.x-f.x-best.dz*17,best.deck-y+1.2,best.z-f.z+best.dx*17];look=[best.x-f.x,best.deck-y,best.z-f.z];}
    }
    g.camera.position.set(f.x+eye[0],y+eye[1],f.z+eye[2]);g.camera.lookAt(f.x+look[0],y+look[1],f.z+look[2]);
    g.gfx.render(g.sky.uniforms.uNight.value);
    const png=g.canvas.toDataURL().split(',')[1],paint=[];
    let tops=0,walls=0,samples=0,maxDelta=0;
    for(const c of g.city.recs.values())if(c.cell){
      const m=c.cell.roads,q=m?.geometry.attributes.position.array;
      if(!q)continue; tops+=m.geometry.index.count/3;walls+=(c.cell.bridgeWalls?.geometry.index.count??0)/3;
      // Only at-grade components over the active high-resolution terrain, excluding elevated decks.
      const i=m.geometry.index.array;
      for(let k=0;k<i.length;k+=3){
        const A=[i[k]*3,i[k+1]*3,i[k+2]*3];const x=A.reduce((s,a)=>s+q[a]+c.b.cx,0)/3,z=A.reduce((s,a)=>s+q[a+2]+c.b.cz,0)/3;
        if(Math.hypot(x-f.x,z-f.z)>250)continue;
        const ly=A.reduce((s,a)=>s+q[a+1],0)/3,d=ly-h(x,z);
        if(d>1)continue;
        maxDelta=Math.max(maxDelta,Math.abs(d));samples++;
      }
    }
    return {png,tops,walls,samples,maxDelta};
   },eye,look);
   writeFileSync(dir+'/'+(touch?'touch-':'desktop-')+name+'.png',Buffer.from(r.png,'base64'));delete r.png;
   console.log(touch?'touch':'desktop',name,r);
   if(!baseline){
    assert.ok(r.tops>0);
    if(name==='midtown-intersection'||name==='wales-hillside'){assert.ok(r.samples>5);assert.ok(r.maxDelta<.25,JSON.stringify(r));}
    else if(name==='east-river-crossing')assert.ok(r.walls>30,'bridge fascia must render');
   }
  }
  assert.deepEqual(err,[]);
  await p.close();
 }
}finally{await browser.close();}
