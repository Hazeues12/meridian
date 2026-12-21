import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLACE_COUNT, findPlaces, parseMapCoordinates } from '../src/data/place-search.js';

test('offline gazetteer finds real small and remote places in several regions', () => {
  assert.equal(PLACE_COUNT, 7342);
  for (const [query, country, sign] of [
    ['Wasilla Alaska', 'United States of America', 1], ['Iqaluit Nunavut', 'Canada', 1],
    ['Ushuaia Argentina', 'Argentina', -1], ['Timbuktu Mali', 'Mali', 1],
    ['Colonia del Sacramento Uruguay', 'Uruguay', -1],
  ]) {
    const p = findPlaces(query)[0];
    assert.equal(p?.country, country, query);
    assert.equal(Math.sign(p.lat), sign);
    assert.ok(Math.abs(p.lon) <= 180);
  }
});
test('search ranks exact names first, accepts unaccented names, and handles no match', () => {
  assert.match(findPlaces('Sao Paulo')[0].name, /S[aã]o Paulo/);
  assert.deepEqual(findPlaces('NOT A REAL QUERY 123xyz'), []);
  assert.deepEqual(findPlaces(' '), []);
  assert.ok(findPlaces('Canada').length <= 12);
});
test('coordinate travel accepts signed decimals and rejects malformed or out-of-bounds inputs', () => {
  assert.deepEqual(parseMapCoordinates(' 61.58, -149.44 '), { lat: 61.58, lon: -149.44 });
  assert.deepEqual(parseMapCoordinates('-.5,+180'), { lat: -0.5, lon: 180 });
  for (const invalid of ['91,0', '0,181', '12 km, 30', 'Infinity,0', '0,0,0', '0x10,7']) {
    assert.equal(parseMapCoordinates(invalid), null);
  }
});
test('corrected cities match current names and stay searchable by older spellings', () => {
  for (const [q, name] of [
    ['Ahmedabad Gujarat', 'Ahmedabad'], ['Surat Gujarat', 'Surat'],
    ['Miercurea Ciuc Romania', 'Miercurea Ciuc'], ['Alba Lulia Romania', 'Alba Iulia'],
    ['Komotini Greece', 'Komotini'], ['Sidi Bouzid Tunisia','Sidi Bouzid'], ['Sao Paulo Brasil','São Paulo'],
    ['Seoul Special City','Seoul'],
  ]) assert.equal(findPlaces(q)[0]?.name,name,q);
});

test('every offline place round-trips in the travel frame and maps to a valid source tile',async()=>{
 const [{default:rows},{Frame,wrapLon},{lon2tx,lat2ty,wrapTileX}]=await Promise.all([
  import('../src/data/world-places.json',{with:{type:'json'}}),import('../src/core/geo.js'),import('../src/core/tiles.js')]);
 for(const [name,region,country,lat,lon,pop] of rows){
  assert.ok(name&&Number.isFinite(pop)&&pop>=0&&Math.abs(lat)<=90&&Math.abs(lon)<=180,name);
  // Offset the local origin across either hemisphere and sometimes the dateline.
  const f=new Frame(lat-0.1,lon+0.2),u=f.toLocal(lat,lon),p=f.toLL(u.x,u.z);
  assert.ok(Math.abs(p.lat-lat)<1e-8&&Math.abs(wrapLon(p.lon-lon))<1e-8,name);
  for(const z of [6,9,12,14]){
   const x=wrapTileX(lon2tx(p.lon,z),z),y=lat2ty(p.lat,z);
   assert.ok(x>=0&&x<2**z&&y>=0&&y<2**z,name);
  }
 }
});
