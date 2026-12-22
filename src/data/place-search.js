import rows from './world-places.json' with { type: 'json' };

import { placeCorrections, countryAliases } from './place-corrections.js';

import { localPlaceRows, reviewedPlaces } from './local-places.js';

export const PLACE_COUNT = rows.length + localPlaceRows.length;
export function normalizePlace(value) {
  return value.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
let index;
export function findPlaces(query, limit = 12) {
  const key = normalizePlace(query);
  if (!key) return [];
  const words = key.split(' ');
  index ??= [...rows, ...localPlaceRows].map(([sourceName, sourceRegion, country, lat, lon, pop, aliases = '']) => {
    const fix = placeCorrections[country+'/'+sourceName];
    const name = fix?.name ?? sourceName, region = fix?.region ?? sourceRegion;
    const spot = reviewedPlaces[country+'/'+name];
    const names = [...new Set([name, sourceName, ...(fix?.aliases??'').split('|'), ...aliases.split(/[|;]/), ...(spot?.aliases??'').split('|')].map(normalizePlace).filter(Boolean))];
    return { name, region, country, lat:fix?.lat??lat, lon:fix?.lon??lon, pop, names, spot,
      all: [...names, normalizePlace(region), normalizePlace(country), normalizePlace(countryAliases[country]??'')].join(' ') };
  });
  const matched = [];
  for (const place of index) {
    if (!words.every(word => place.all.includes(word))) continue;
    const score = place.names.includes(key) ? 3
      : place.names.some(n => n.startsWith(key) || words.includes(n)) ? 2
      : place.names.some(n => n.includes(key)) ? 1 : 0;
    matched.push({ place, score });
  }
  matched.sort((a, b) => b.score - a.score || b.place.pop - a.place.pop || a.place.name.localeCompare(b.place.name));
  const seen = new Set(), result = [];
  for (const { place: { name, region, country, lat, lon, spot } } of matched) {
    const id = [normalizePlace(name), Math.round(lat * 100), Math.round(lon * 100)].join(':');
    if (seen.has(id)) continue;
    seen.add(id);
    result.push({ name, region, country, lat, lon, ...(spot ? {spot} : {}) });
    if (result.length === limit) break;
  }
  return result;
}

export function parseMapCoordinates(query) {
  const n = '[+-]?(?:\\d+(?:\\.\\d+)?|\\.\\d+)';
  const match = query.trim().match(new RegExp('^(' + n + ')\\s*,\\s*(' + n + ')$'));
  if (!match) return null;
  const lat = Number(match[1]), lon = Number(match[2]);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}

let proximity;
const zoneX=lon=>Math.floor((((lon+180)%360+360)%360));
const zoneY=lat=>Math.min(179,Math.floor(lat+90));
const zoneKey=(x,y)=>(((x%360+360)%360)+360*y);
// Point names can label an arrival or "near" a place, not a town boundary.
export function indexedPlaceNear(lat,lon,country='') {
 if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90)return null;
 if(!proximity){
  proximity=new Map();
  for(const [source,,country,a,o] of [...rows,...localPlaceRows]){
   const fix=placeCorrections[country+'/'+source],lat=fix?.lat??a,lon=fix?.lon??o;
   const key=zoneKey(zoneX(lon),zoneY(lat)),data=proximity.get(key)??[];
   data.push({name:fix?.name??source,country,lat,lon});
   proximity.set(key,data);
  }
 }
 const x=zoneX(lon),y=zoneY(lat),c=Math.cos(lat*Math.PI/180);
 let best=null,distance=2200;
 for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)for(const p of proximity.get(zoneKey(x+i,y+j))??[]){
  if(country&&p.country!==country)continue;
  const dl=(((p.lon-lon+180)%360+360)%360)-180;
  const d=Math.hypot((lat-p.lat)*111200,dl*c*111200);
  if(d<distance){best=p;distance=d;}
 }
 return best?{...best,distance}:null;
}
