// Launch the bundled game with every external network request blocked.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import puppeteer from 'puppeteer-core';
import { PNG } from 'pngjs';

const base=pathToFileURL(resolve(process.argv[2]??'dist/meridian.html')).href;
const browser=await puppeteer.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  for(const phone of [false,true]){
    const p=await browser.newPage();
    await p.setViewport(phone?{width:390,height:844,isMobile:true,hasTouch:true}:{width:900,height:560});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{if(/THREE.*(shader(?!_compile)|program|WebGLProgram)|ERROR: 0:[0-9]+/i.test(m.text()))errors.push(m.text().slice(0,1800))});
    await p.setRequestInterception(true);
    p.on('request',r=>/^https?:/.test(r.url())?r.abort():r.continue());
    await p.goto(base+(phone?'?touch=1':'?touch=0'));
    await p.waitForFunction('window.__meridian?.water', {timeout:90000});
    const aim = [[51.506,-.122], [41.8829,-87.6105], [40.475,-73.913]];
    for(const [i,site] of ['river','lake','ocean'].entries()){
      if(phone&&site==='lake') continue;
      await p.evaluate(()=>{const g=window.__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.ui.setOpen('map')});
      await p.click(`[data-water-watch=${site}]`);
      const stats=await p.evaluate(async ([lat,lon],site)=>{
        const g=window.__meridian;
        g.clock.lon=lon;g.clock.setLocalHour(12);
        for(let i=0;i<1200;i++){ if(i>=300&&(g.terrain.chunks.size&&site==='ocean'||[...g.city.recs.values()].some(r=>r.cell?.waterMesh)))break; // arrival now builds the ground progressively (terrain.prime): give it ~9 s to finish before judging the water
          g.step(.03);
          await new Promise(r=>setTimeout(r,30));
        }
        const types=new Set();
        for(const rec of g.city.recs.values()){
          const marks=rec.cell?.waterMesh?.geometry.getAttribute('aWater')?.array;
          for(let i=0;i<(marks?.length??0);i+=3)types.add(marks[i]);
        }
        const ocean=[...g.terrain.chunks.values()].reduce((n,m)=>n+(m.geometry.userData.oceanVertices??0),0);
        const ground=g.env.groundAt(g.fs.x,g.fs.z);
        g.camera.position.set(g.fs.x,ground+15,g.fs.z);
        g.camera.lookAt(g.fs.x,ground-5,g.fs.z-15);
        g.water.uniforms.uWaterRough.value=.65;
        const draw=(t)=>{g.water.uniforms.uWaterTime.value=t;g.gfx.render(g.sky.uniforms.uNight.value);return g.canvas.toDataURL().split(',')[1]};
        return {lat:g.state.hero.lat,lon:g.state.hero.lon,types:[...types],ocean,shotA:draw(1.1),shotB:draw(4.3)};
      },aim[i],site);
      assert.ok(Math.abs(stats.lat-aim[i][0])<.0001&&Math.abs(stats.lon-aim[i][1])<.0001);
      if(site==='river')assert.ok(stats.types.includes(2),JSON.stringify(stats.types));
      if(site==='lake')assert.ok(stats.types.includes(3),JSON.stringify(stats.types));
      if(site==='ocean')assert.ok(stats.ocean>200,stats.ocean);
      const a=PNG.sync.read(Buffer.from(stats.shotA,'base64')), b=PNG.sync.read(Buffer.from(stats.shotB,'base64'));
      let changing=0, seen=0;
      for(let y=Math.floor(a.height*.27);y<a.height*.72;y+=3) for(let x=Math.floor(a.width*.2);x<a.width*.8;x+=3){
        const k=(y*a.width+x)*4;
        if(Math.abs(a.data[k]-b.data[k])+Math.abs(a.data[k+1]-b.data[k+1])+Math.abs(a.data[k+2]-b.data[k+2])>4)changing++;
        seen++;
      }
      assert.ok(changing/seen>.015,`${site}: ${changing}/${seen} pixels changed`);
      console.log(`${phone?'Phone':'Desktop'} · ${site}: water types ${stats.types.join(',')} · ${stats.ocean} ocean vertices · ${Math.round(changing*100/seen)}% of sampled pixels animated`);
      assert.deepEqual(errors,[]);
    }
    await p.close();
  }
} finally{await browser.close()}
