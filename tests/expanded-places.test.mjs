import {test} from 'node:test';
import assert from 'node:assert/strict';
import {placeBuckets,expandedMatches,createExpandedSearch,mergeExpandedPlaces} from '../src/data/expanded-places.js';
import {constructGazetteer} from '../tools/bake-expanded-places.mjs';

const llan=[1,'Llanberis','','Wales','United Kingdom',53.11809,-4.12923,2032];
const yu=[2,'Yungay','','Ancash','Peru',-9.13833,-77.74361,5500];
test('hosted lookup requests only name shards, ranks towns with region, and caches a repeated query',async()=>{
 const requests=[];
 const root='https://example.test/meridian/';
 const search=createExpandedSearch({base:root,fetcher:async u=>{
  requests.push(u.href);
  const key=u.pathname.split('/').at(-1);
  return Response.json(key==='manifest.json'?{count:100001,keys:[...placeBuckets(llan[1]),...placeBuckets(yu[1])]}:key.startsWith('6c-6c')?[llan]:[yu]);
 }});
 assert.equal(await search('Ll'),null);
 assert.equal((await search('Llanberis Wales')).places[0]?.name,'Llanberis');
 assert.equal((await search('Wales Llanberis')).places[0]?.lat,llan[5]);
 assert.equal((await search('Yungay Peru')).places[0]?.country,'Peru');
 assert.equal(requests.length,3);
 assert.ok(requests.every(url=>url.startsWith(root+'data/places-v1/')));
 assert.equal(await createExpandedSearch({base:'file:///meridian.html'})('Llanberis Wales'),null);
});
test('explicit local review pins are preserved; exact extended matches beat unrelated local substrings',()=>{
 const sidi={name:'Sidi Bouzid',country:'Tunisia',region:'Sidi Bouzid',lat:35.03,lon:9.46,spot:{label:'Reviewed spot'}};
 assert.equal(mergeExpandedPlaces([sidi],[{...sidi,spot:undefined,score:4}],'Sidi Bouzid').length,1);
 const ext=expandedMatches([yu],'Yungay');
 assert.equal(mergeExpandedPlaces([{name:'Yungay Plata'}],ext,'Yungay')[0].name,'Yungay');
});
test('builder excludes historical or destroyed settlements and preserves diacritics and regional names',()=>{
 const raw=(id,name,ascii,fc,code)=>[id,name,ascii,'',35.3,136.9,fc,code,'JP','','03','','','',2200].join('\t');
 const {buckets,count}=constructGazetteer([raw(1,'Higashi Ōmi','Higashi Omi','P','PPL'),raw(2,'Lost Place','Lost Place','P','PPLQ'),raw(3,'Legend Mountain','Legend Mountain','T','MT')].join('\n'),
 'JP\tJPN\t392\tJA\tJapan','JP.03\tIwate\tIwate');
 assert.equal(count,1);
 assert.equal(expandedMatches(buckets.get('6f-6d'),'Omi Iwate')[0].name,'Higashi Ōmi');
});
