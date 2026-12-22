import test from 'node:test';import assert from 'node:assert/strict';import reviewed from '../src/data/reviewed-world-arrivals.json' with {type:'json'};
import {findPlaces} from '../src/data/place-search.js';import {regionAt} from '../src/data/world-regions.js';import arrivals from '../src/data/world-arrival-anchors.json' with {type:'json'};
test('all twelve reviewed arrivals have local search results, region identity and hosted anchor',()=>{
 const ids={'Nuuk':304,'Avarua':184,'Moroni':174,'McMurdo Station':10,'Cockburn Town':796,'Mata-Utu':876,'Saint-Pierre':666,'Yaren':520,'Hong Kong':344,'Macau':446,'Manama':48,'Bridgetown':52};
 for(const a of reviewed){
  assert.ok(a.nearbyBuildings>0,a.name);
  const hit=findPlaces(a.name+' '+a.country).find(p=>p.name===a.name);
  assert.ok(hit?.spot,a.name+' '+a.country);
  assert.equal(hit.spot.lat,a.lat);assert.equal(hit.spot.lon,a.lon);
  assert.ok(arrivals.some(r=>r.reviewed&&r.lat===a.lat&&r.lon===a.lon));
  assert.equal(regionAt(a.lat,a.lon).id,ids[a.name],a.name);
 }
});
test('old offshore Nuuk, Avarua and Moroni search destinations now use mapped land arrivals',()=>{
 for(const a of reviewed.filter(x=>['Nuuk','Avarua','Moroni'].includes(x.name))){
 const q=findPlaces(a.name+' '+a.country)[0];assert.equal(q.lat,a.lat);assert.equal(q.lon,a.lon);
 }
});
