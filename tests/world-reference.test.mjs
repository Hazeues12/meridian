import test from 'node:test';
import assert from 'node:assert/strict';
import {worldReferenceAudit,worldReferenceFor,worldReferenceSearch,worldReferenceSummary,referenceURL} from '../src/data/world-reference.js';
import {correctCityAnchor} from '../src/data/place-corrections.js';
import {regionAt} from '../src/data/world-regions.js';
test('global reference inventory covers each distinct country and territory sample',()=>{
 assert.equal(worldReferenceSummary.total,241);
 assert.equal(worldReferenceSummary.renders,241);
 assert.equal(new Set(worldReferenceAudit.rows.map(r=>r.id)).size,241);
 for(const q of worldReferenceAudit.rows){assert.equal(regionAt(q.lat,q.lon).id,q.id,q.country);assert.ok(q.roads>=0&&q.buildings>=0);}
 assert.ok(worldReferenceSummary.photos>=190);assert.equal(worldReferenceSummary.reviewed,32);
});
test('country and native accent lookup returns the corrected audit location',()=>{
 assert.equal(worldReferenceSearch('curacao')[0].sample,'Willemstad');
 assert.equal(worldReferenceFor(462).sample,'Malé');
 assert.equal(worldReferenceFor(462).corrected,true);
 assert.equal(correctCityAnchor({name:'Moroni',country:'Comoros',lat:-11.704,lon:43.24}).lon,43.251868);
 assert.equal(correctCityAnchor({name:'Qaanaaq',country:'Greenland',lat:77.483,lon:-69.332}).lon,-69.23056);
 assert.equal(correctCityAnchor({name:'Stanley',country:'Australia',lat:1,lon:2}).lon,2);
});
test('reference URLs are limited to Wikimedia and eligible licence hosts; no injected HTML',()=>{
 assert.ok(referenceURL('https://commons.wikimedia.org/wiki/File:Road.jpg','file'));
 assert.ok(referenceURL('https://upload.wikimedia.org/wikipedia/commons/a/a.jpg','thumb'));
 for(const x of ['javascript:alert(1)','https://upload.wikimedia.org.attacker.example/a.png','https://upload.wikimedia.org@attacker.example/a.png','http://upload.wikimedia.org/a.png'])assert.equal(referenceURL(x,'thumb'),null);
 for(const r of worldReferenceAudit.rows.filter(r=>r.photo)){assert.ok(referenceURL(r.photo.url,'file'),r.country);assert.ok(r.photo.license);}
});
