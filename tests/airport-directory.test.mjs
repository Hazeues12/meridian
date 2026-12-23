import test from 'node:test';
import assert from 'node:assert/strict';
import rows from '../src/data/airport-directory.json' with {type:'json'};
import {AIRPORT_DIRECTORY_COUNT,AIRPORT_COUNTRY_COUNT,searchAirports} from '../src/data/airport-directory.js';
test('offline airport directory has unique valid codes and coordinate bounds',()=>{
 assert.equal(AIRPORT_DIRECTORY_COUNT,rows.length);
 assert.ok(rows.length>3500&&AIRPORT_COUNTRY_COUNT>190);
 assert.equal(new Set(rows.map(r=>r[0])).size,rows.length);
 for(const r of rows)assert.ok(/^[A-Z]{3}$/.test(r[0])&&Math.abs(r[4])<=90&&Math.abs(r[5])<=180);
});
test('exact codes, city names, and diacritics find actual airports with bounded search',()=>{
 for(const [query,code] of [['del','DEL'],['OMDB','DXB'],['Singapore','SIN'],['São Paulo','GRU'],['Mumbai','BOM'],['Nairobi','NBO']]){
  const results=searchAirports(query,12);assert.ok(results.some(r=>r.code===code),query);
  if(query==='del'||query==='OMDB')assert.equal(results[0].code,code);
 }
 assert.equal(searchAirports('zzzzzz',12).length,0);
 assert.equal(searchAirports('a').length,0);
 assert.ok(searchAirports('united',1000).length<=30);
});
