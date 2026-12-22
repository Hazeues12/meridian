// Real public destination labels from the OpenMapTiles POI layer.
// Public institutions and attractions only; don't turn mapped businesses,
// private addresses or unnamed geometry into fabricated signboards.
const groups={
 railway:'Rail station',ferry_terminal:'Ferry terminal',museum:'Museum',theatre:'Theatre',library:'Library',
 attraction:'Attraction',monument:'Monument',town_hall:'Civic building',college:'University',park:'Park',garden:'Garden',
 place_of_worship:'Place of worship',stadium:'Stadium'
};
const extras={zoo:'Zoo',aquarium:'Aquarium',university:'University',museum:'Museum',townhall:'Civic building',memorial:'Memorial',monument:'Monument',park:'Park',garden:'Garden',stadium:'Stadium',theatre:'Theatre',library:'Library',bus_station:'Bus station',subway_entrance:'Station entrance',station:'Rail station',subway:'Rail station',ferry_terminal:'Ferry terminal',viewpoint:'Viewpoint',castle:'Historic site',archaeological_site:'Historic site',attraction:'Attraction'};
function clean(v){return typeof v==='string'?v.trim().replace(/[\x00-\x1f\x7f]/g,'').slice(0,100):'';}
export const publicPlaceNorm=s=>String(s).normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const priority={'Rail station':0,'Ferry terminal':0,'Civic building':1,Museum:1,Monument:1,'Historic site':1,Stadium:1,Attraction:2,Viewpoint:2,University:2,Theatre:2,Library:2,'Place of worship':3,Park:3,Garden:3,'Bus station':4,'Station entrance':4};
export function publicPlace(p){
 const kind=groups[p.class]??extras[p.subclass];
 if(!kind||(p.class==='library'&&p.subclass!=='library')||p.class==='railway'&& !['station','subway','halt','railway','train_station'].includes(p.subclass))return null;
 const native=clean(p.name),en=clean(p['name:en']??p.name_en);
 if(!native&&!en)return null;
 return {name:en||native,nativeName:native||en,kind,rank:priority[kind]??3};
}
export function labelOfPublicPlace(p){return p.name!==p.nativeName&&p.nativeName?p.nativeName+' · '+p.name:p.name;}
export function publicPlaceMatches(q,p){const s=publicPlaceNorm(q);if(s.length<2)return false;const names=[p.name,p.nativeName,p.kind];if(p.kind==='Rail station'){names.push(p.name+' station');if(/[\u3040-\u30ff\u3400-\u9fff]/.test(p.nativeName))names.push(p.nativeName+'駅');}return names.some(n=>publicPlaceNorm(n).includes(s));}
export function selectPublicPlaces(rows,limit=240){
 const out=[],seen=new Set(),cells=new Map();
 rows.sort((a,b)=>a.rank-b.rank||(a.sourceRank??999)-(b.sourceRank??999)||a.name.localeCompare(b.name));
 for(const p of rows){const id=publicPlaceNorm(p.nativeName)+'|'+p.kind+'|'+Math.round(p.lat*1e4)+'|'+Math.round(p.lon*1e4);
  if(seen.has(id))continue;const k=Math.floor(p.x/200)+','+Math.floor(p.z/200),n=cells.get(k)??0;
  if(n>=12)continue;seen.add(id);cells.set(k,n+1);out.push(p);
  if(out.length>=limit)break;
 }
 return out;
}
export function nearPublicPlaces(recs,x,z,max=1200,limit=12){
 const rows=[],seen=new Set();
 for(const r of recs)for(const p of r.tile?.pois??[]){const d=Math.hypot(p.x-x,p.z-z);if(d>max)continue;const id=publicPlaceNorm(p.name)+'|'+p.kind+'|'+Math.round(p.lat*1e4)+'|'+Math.round(p.lon*1e4);if(seen.has(id))continue;seen.add(id);rows.push({...p,d});}
 return rows.sort((a,b)=>a.d-b.d||a.rank-b.rank).slice(0,limit);
}

// Search is sharded by normalized two-character word prefixes, including
// non-Latin names. No worldwide startup download or external web API.
export function placeShard(word){const prefix=Array.from(publicPlaceNorm(word)).slice(0,2).join('');let h=0;for(const c of prefix)h=(Math.imul(h,31)+c.codePointAt(0))>>>0;return h%64;}
export function publicPlaceShards(p){return [...new Set([p.name,p.nativeName,p.kind].flatMap(s=>publicPlaceNorm(s).split(' ')).filter(Boolean).map(placeShard))];}
export function createPublicPlaceSearch(base,fetcher=globalThis.fetch){
 const cache=new Map();
 return async q=>{
  if(!base||!fetcher||q.trim().length<2)return [];
  const word=publicPlaceNorm(q).split(' ').find(Boolean);if(!word)return [];
  const shard=placeShard(word);let task=cache.get(shard);
  if(!task){task=(async()=>{const r=await fetcher(new URL('data/public-places-v1/'+shard+'.json',base),{signal:AbortSignal.timeout(5000)});if(!r.ok)throw Error('Public places unavailable');return r.json();})();cache.set(shard,task);if(cache.size>4)cache.delete(cache.keys().next().value);}
  try{const rows=await task;return rows.filter(p=>publicPlaceMatches(q,p)).slice(0,15);}catch{cache.delete(shard);return [];}
 };
}
