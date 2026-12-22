// Hosted GeoNames index: fetch only the small name buckets a query can use.
import {normalizePlace} from './place-search.js';

export function placeBucket(word) {
 const chars=[...word];
 return chars.slice(0,2).map(c=>c.codePointAt(0).toString(16)).join('-');
}
const wordsOf=s=>normalizePlace(s).split(' ').filter(w=>w.length>=2);
const prefixes=s=>new Set(wordsOf(s).map(placeBucket));
export function placeBuckets(name,ascii='') {
 return [...new Set([...prefixes(name),...prefixes(ascii)])].filter(Boolean);
}
export function expandedMatches(rows,raw,limit=12) {
 const key=normalizePlace(raw),words=key.split(' ').filter(Boolean), found=new Map();
 if(key.length<3)return [];
 for(const row of rows){
  const [id,name,ascii,region,country,lat,lon,pop]=row;
  if(found.has(id)||!name||!Number.isFinite(lat)||!Number.isFinite(lon))continue;
  const a=normalizePlace(name),b=normalizePlace(ascii),placeWords=[...a.split(' '),...b.split(' ')];
  const tokens=[...placeWords,...normalizePlace(region+' '+country).split(' ')];
  if(!words.every(w=>tokens.some(t=>t.startsWith(w)))||!words.some(w=>placeWords.some(t=>t.startsWith(w))))continue;
  const score=key===a||key===b?4:a.startsWith(key)||b.startsWith(key)?3:words.every(w=>placeWords.includes(w))?2:1;
  found.set(id,{name,region,country,lat,lon,pop,score});
 }
 return [...found.values()].sort((a,b)=>b.score-a.score||b.pop-a.pop||a.name.localeCompare(b.name)).slice(0,limit);
}
export function mergeExpandedPlaces(local,extra,raw='',limit=12) {
 const key=normalizePlace(raw);
 const preferred=local.filter(a=>a.spot||normalizePlace(a.name)===key);
 const rest=local.filter(a=>!preferred.includes(a));
 const joined=[];
 const combined=[...preferred,...extra.filter(a=>a.score===4),...rest,...extra];

 for(const p of combined){
  if(joined.length>=limit)break;
  if(joined.some(a=>Math.abs(a.lat-p.lat)<.035&&Math.abs(a.lon-p.lon)<.045&&normalizePlace(a.name)===normalizePlace(p.name)))continue;
  joined.push(p);
 }
 return joined;
}
export function createExpandedSearch({base,fetcher=globalThis.fetch}={}) {
 if(!base)return async()=>null;
 let root;
 try{root=new URL('data/places-v1/',base);if(!/^https?:$/.test(root.protocol))return async()=>null;}catch{return async()=>null;}
 const buckets=new Map();let catalog=null;
 const read=async name=>{
  const r=await fetcher(new URL(name,root),{signal:AbortSignal.timeout(4500)});
  if(!r.ok)throw Error('Place index unavailable');
  return r.json();
 };
 const lookup=k=>{
  if(!buckets.has(k)){
   buckets.set(k,read(k+'.json').catch(e=>{buckets.delete(k);throw e;}));
   if(buckets.size>16)buckets.delete(buckets.keys().next().value);
  }
  return buckets.get(k);
 };
 return async raw=>{
  const key=normalizePlace(raw);
  if(key.length<3||key.length>120)return null;
  const p=catalog??=read('manifest.json').then(m=>{
   if(!Array.isArray(m.keys)||!Number.isInteger(m.count))throw Error('Bad place index');
   return {keys:new Set(m.keys),count:m.count};
  }).catch(e=>{catalog=null;throw e;});
  try{
   const c=await p, keys=[...prefixes(raw)].filter(k=>c.keys.has(k)).slice(0,3);
   const results=await Promise.allSettled(keys.map(lookup));
   if(results.some(v=>v.status==='rejected')&&!results.some(v=>v.status==='fulfilled'))return null;
   return {count:c.count,places:expandedMatches(results.flatMap(v=>v.status==='fulfilled'?v.value:[]),raw)};
  }catch{return null;}
 };
}
