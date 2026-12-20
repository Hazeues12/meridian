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
