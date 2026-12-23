// Standalone offline browser regression: major cities vs rural paths, device crowd cap, and local hour.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import puppeteer from 'puppeteer-core';

const file = pathToFileURL(resolve(process.argv[2] ?? 'dist/meridian.html')).href;
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
try {
  for (const mobile of [false,true]) {
    const page = await browser.newPage();
    if (mobile) await page.emulate({viewport:{width:390,height:844,deviceScaleFactor:1,isMobile:true,hasTouch:true},userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'});
    const pageErrors=[];
    page.on('pageerror',err=>pageErrors.push(err.message));
    await page.setRequestInterception(true);
    page.on('request',request=>/^https?:/.test(request.url()) ? request.abort() : request.continue());
    await page.goto(file);
    await page.waitForFunction('window.__meridian?.populationDensity && window.__meridian.city', {timeout:60000});
    const sample = async ([name,lat,lon]) => {
      const stats=await page.evaluate(async (lat,lon) => {
        const g=window.__meridian;
        cancelAnimationFrame(g._raf); g.skipRender=true; g.teleport(lat,lon,60);
        g.clock.lon=lon;g.clock.setLocalHour(12);g.director.nextSpawn=9999;
        for(let i=0;i<32;i++){
          g.step(.033);
          await new Promise(r=>setTimeout(r,80));
          if(i>20&&g.traffic.cand.pedList?.length)break;
        }
        for(let i=0;i<360;i++) g.step(.033);
        const t=g.traffic, result={density:g.liveCrowds.lookup(lat,lon)?.density ?? g.populationDensity(lat,lon), census:g.liveCrowds.lookup(lat,lon)?.year ?? null, day:t.pedTarget,
          people:t.peds.length, drawn:g.crowd.pedMesh.count, cap:t.maxPeds,cars:t.cars.length,carDay:t.carTarget,carCap:t.maxCars,trafficSource:t.dataInfo?.source??'model',trafficMatched:t.dataInfo?.matched??0,
          footways:t.peds.filter(a=>t.foot[t.segPoly[a.v]]===2).length,
          invalid:t.peds.filter(a=>!t.foot[t.segPoly[a.v]]).length};
        g.clock.setLocalHour(3);t.cand.t=-1e9;g.step(.033);
        result.night=t.pedTarget;result.carNight=t.carTarget;
        return result;
      },lat,lon);
      console.log(mobile?'Phone':'Desktop',name,JSON.stringify(stats));
      assert.equal(stats.people,stats.drawn);
      assert.equal(stats.invalid,0);
      assert.ok(stats.people <= Math.max(stats.cap, 180));
      assert.ok(stats.cars<=stats.carCap+4);
      assert.ok(stats.carDay>=stats.carNight);
      return stats;
    };
    const city=await sample(['New York',40.758,-73.9855]);
    assert.ok(city.people > (mobile ? 65 : 120) && city.day >= city.night*2);
    assert.ok(city.cap > (mobile?119:99) && city.cap <= 180);
    assert.equal(city.census,2026);
    if (!mobile) {
      const tokyo=await sample(['Tokyo',35.68124,139.76714]);
      const rural=await sample(['Saguache',38.087,-106.142]);
      assert.ok(tokyo.people>35&&tokyo.footways>0&&tokyo.day>tokyo.night*2);
      assert.ok(city.day>2.5*Math.max(1,rural.day) && rural.people>0 && rural.people<75 && rural.carDay<city.carDay);
      for (const p of [['London',51.507,-.128],['Nairobi',-1.286,36.817],['São Paulo',-23.55,-46.633],['Sydney',-33.869,151.209]]){
        const regional=await sample(p);
        assert.equal(regional.census,2026);
        assert.ok(regional.people>10 && regional.day>regional.night*2,p[0]);
      }
    }
    assert.deepEqual(pageErrors, []);
    await page.close();
  }
} finally { await browser.close(); }
