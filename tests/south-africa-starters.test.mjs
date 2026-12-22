import test from 'node:test';import assert from 'node:assert/strict';
import sa from '../src/data/local/south-africa-arrivals.json' with {type:'json'};
import anchors from '../src/data/world-arrival-anchors.json' with {type:'json'};
import {findPlaces} from '../src/data/place-search.js';
import {regionAt} from '../src/data/world-regions.js';
import {bundledAdmin} from '../src/data/admin-labels.js';
import {lon2tx,lat2ty} from '../src/core/tiles.js';
test('South African audited town and city have local searchable points and correct driving side',()=>{
 for(const [place,tiles] of [[sa.town,sa.corridorTiles],[sa.city,sa.cityTiles]]){
  const p=findPlaces(place.name+' South Africa')[0];assert.equal(p.name,place.name);assert.equal(p.region,place.region);
  assert.equal(regionAt(place.lat,place.lon).id,710);assert.equal(regionAt(place.lat,place.lon).side,-1);
  assert.equal(bundledAdmin(p.lat,p.lon,'South Africa').name,place.region);
  assert.ok(anchors.some(a=>a.reviewed&&a.lat===p.lat&&a.lon===p.lon));
  assert.ok(tiles.includes(lon2tx(p.lon,14)+'/'+lat2ty(p.lat,14)));
 }
 assert.equal(bundledAdmin(sa.town.lat,sa.town.lon,'Kenya'),null);
 assert.equal(bundledAdmin(-29,27.2,'South Africa'),null);
 assert.ok(sa.buildingTiles.every(k=>[...sa.corridorTiles,...sa.cityTiles].includes(k)));
});
