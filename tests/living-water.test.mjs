import test from 'node:test';
import assert from 'node:assert/strict';
import {shelfCell} from '../src/world/water-shelf.js';
import { Weather } from '../src/sim/weather.js';

test('water detail keeps dry corners and different water levels out of the same cell',()=>{
 const lake={type:'lake',surface:175}, river={type:'river',surface:175};
 assert.ok(shelfCell(lake,lake,lake,lake));
 assert.ok(!shelfCell(lake,null,lake,lake));
 assert.ok(!shelfCell(lake,lake,river,lake));
 assert.ok(!shelfCell(lake,lake,{...lake,surface:178},lake));
});
test('AllWeatherJS moving front changes rain and wind, then restores live weather',()=>{
 const w=new Weather(()=>.37);w.live={kind:'clear',source:'live provider',rain:0,snow:0,cloud:.2,fog:0,windSpeed:3,temp:18};
 w.startFront(10,4,240);let wet=0,gust=0,thunder=0,p0=null;
 for(let i=0;i<400;i++){
  w.update(.05,{x:10,z:4});
  wet=Math.max(wet,w.wet);gust=Math.max(gust,w.windSpeed);thunder+=w.fired.length;
  if(i===250)p0=w.passage.rain;
 }
 assert.ok(p0>.15&&wet>.48&&gust>14);
 assert.ok(thunder>0);
 assert.equal(w.source,'weather demo');
 for(let i=0;i<405;i++)w.update(.05,{x:10,z:4});
 assert.equal(w.front,null);assert.equal(w.source,'live provider');assert.ok(w.useLive);
});
