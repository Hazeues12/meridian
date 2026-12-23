import rows from './airport-directory.json' with {type:'json'};
const display=typeof Intl.DisplayNames==='function'?new Intl.DisplayNames(['en'],{type:'region',fallback:'code'}):null;
const normalized=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const countryName=code=>{try{return display?.of(code)??code}catch{return code}};
export const AIRPORT_DIRECTORY_COUNT=rows.length;
export const AIRPORT_COUNTRY_COUNT=new Set(rows.map(r=>r[3])).size;
const records=rows.map(([code,name,city,country,lat,lon,kind,icao])=>({
 code,name,city,country,lat,lon,kind,icao,countryName:countryName(country),
 key:normalized([code,icao,name,city,country,countryName(country)].join(' ')),
}));
export function searchAirports(query,limit=12){
 const q=normalized(query);if(!q)return [];
 const tokens=q.split(' ');if(q.length<2)return [];
 return records.filter(r=>tokens.every(t=>r.key.includes(t))).map(r=>{
  const code=normalized(r.code),icao=normalized(r.icao),city=normalized(r.city),name=normalized(r.name);
  const rank=q===code||q===icao?0:code.startsWith(q)?1:city===q?2:city.startsWith(q)||name.startsWith(q)?3:4;
  return {r,rank};
 }).sort((a,b)=>a.rank-b.rank||a.r.kind-b.r.kind||a.r.code.localeCompare(b.r.code)).slice(0,Math.max(0,Math.min(30,limit))).map(({r:{key,...row}})=>row);
}
