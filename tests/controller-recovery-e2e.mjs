// Simulated standard browser Gamepad; actual rendered game and touch/keyboard remain the same InputMap.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
const browser=await puppeteer.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
try{
  const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setViewport({width:900,height:600});
  await page.goto(pathToFileURL(resolve(process.argv[2]||'dist/meridian.html')).href);
  await page.waitForFunction('window.__meridian?.ui && window.__meridian.buildings.count>0',{timeout:120000});
  const result=await page.evaluate(()=>{
    const g=window.__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.director.nextSpawn=1e9;
    // An actual gamepad right-stick manual look should cancel route autopilot.
    const pad={connected:true,index:0,id:'Test controller',axes:[0,0,.8,-.3],buttons:Array.from({length:16},()=>({pressed:false,value:0}))};
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]});
    g.nav.set('Philadelphia',39.9526,-75.1652,true);
    const start=g.aim.yaw;g.step(1/60);
    const steer={auto:g.nav.auto,change:Math.abs(g.aim.yaw-start),finite:Number.isFinite(g.fs.y)};
    // A controller with a missing right stick must not inject NaN into the camera.
    pad.axes=[0,0];g.step(1/60);
    const limited=Number.isFinite(g.aim.yaw)&&Number.isFinite(g.aim.pitch);
    // A release after focus loss must not leave an old grab or fire action queued.
    pad.connected=false;g.input.hold('KeyW','Space');g.input.tap('KeyQ');g.input.mouse.buttons=1;
    dispatchEvent(new Event('blur'));
    const s=g.input.snapshot();
    return {steer,limited,throttle:s.throttle,jump:s.jump,grab:s.grab,fire:s.fire1};
  });
  assert.equal(result.steer.auto,false);assert.ok(result.steer.change>.001);assert.equal(result.steer.finite,true);assert.equal(result.limited,true);
  assert.deepEqual([result.throttle,result.jump,result.grab,result.fire],[0,false,false,false]);
  assert.deepEqual(errors,[]);
  console.log('✓ Controller manual aim cancels autopilot; missing axes stay finite; focus loss clears stale actions');
}finally{await browser.close();}
