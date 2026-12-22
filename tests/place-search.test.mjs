import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLACE_COUNT, findPlaces, parseMapCoordinates } from '../src/data/place-search.js';

test('offline gazetteer finds real small and remote places in several regions', () => {
  assert.equal(PLACE_COUNT, 7357);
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

test('local place rows and official alternate scripts work without changing town arrivals',()=>{
 for(const [q,name,coords] of [
  ['Saguache Colorado','Saguache',[38.0875,-106.1417]],
  ['Llanidloes Wales','Llanidloes',[52.448866,-3.540156]],
  ['Murchison New Zealand','Murchison',[-41.805558,172.327970]],
  ['Chamonix','Chamonix-Mont-Blanc',[45.923665,6.869431]],
  ['سيدي بوزيد','Sidi Bouzid',[35.01670,9.50000]],
  ['ᐃᖃᓗᐃᑦ','Iqaluit',[63.75046,-68.50019]],
 ]){
  const p=findPlaces(q)[0];assert.equal(p?.name,name,q);assert.deepEqual([p.lat,p.lon],coords);
 }
 assert.match(findPlaces('Springfield Illinois')[0]?.region,/Illinois/);
 assert.ok(findPlaces('Springfield').length>1);
});
test('reviewed spot selection exposes exact tested tiles, separate from normal town travel',()=>{
 for(const [q,coords] of [
  ['Sidi Bouzid Tunisia',[35.038,9.484]],
  ['Iqaluit Four Corners',[63.7473,-68.5172]],
  ['Ushuaia waterfront',[-54.8079,-68.3098]],
 ]){
  const p=findPlaces(q)[0];assert.ok(p.spot?.label,q);
  assert.deepEqual([p.spot.lat,p.spot.lon],coords);
  assert.notDeepEqual([p.lat,p.lon],coords);
 }
});

test('arrival-area lookup uses bundled rural points and refuses a distant or foreign town',async()=>{
 const {indexedPlaceNear}=await import('../src/data/place-search.js');
 assert.equal(indexedPlaceNear(-41.805558,172.32797,'New Zealand')?.name,'Murchison');
 assert.equal(indexedPlaceNear(-41.805558,172.32797,'Australia'),null);
 assert.equal(indexedPlaceNear(-41.87,172.46,'New Zealand'),null);
});

test('small Pacific arrivals are searchable from the bundled index',()=>{
 for(const [query,country] of [['Majuro','Marshall Islands'],['Koror','Palau'],['Bairiki','Kiribati']]){
  assert.equal(findPlaces(query)[0]?.country,country,query);
 }
});

test('remote settlement and station searches land at the inhabited coordinates',()=>{
 for(const [q,country,lat,lon] of [
  ['Adamstown','Pitcairn Islands',-25.06597,-130.10147],
  ['Port aux Francais','French Southern and Antarctic Lands',-49.34916,70.21937],
  ['McMurdo Station','Antarctica',-77.84817,166.6685],
 ]){
  const first=findPlaces(q)[0];
  assert.deepEqual([first.country,first.lat,first.lon],[country,lat,lon]);
 }
});
