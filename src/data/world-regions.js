// Geographic attribution: Natural Earth admin-0 (public domain) via world-atlas.
// Borders are generalized for the game; display not a political boundary claim.
import countries from 'world-atlas/countries-50m.json' with {type:'json'};
import {feature} from 'topojson-client';
import {continuousPolygon,polygonContains} from '../core/map-rings.js';
import pitcairn from './local/pitcairn-boundary.json' with {type:'json'};
import tarawa from './local/tarawa-boundary.json' with {type:'json'};
import {islandBoundaries} from './local/island-boundaries-10m.js';
import {wrapLon,haversine} from '../core/geo.js';
const numeric=s=>new Set(s.split(' ').map(Number));
// ISO 3166 numeric IDs with normal left-hand road traffic (not steering-wheel position).
const LEFT=numeric('028 036 044 050 052 060 064 072 086 090 092 096 136 162 166 184 196 212 238 242 308 831 328 344 356 360 372 833 388 392 832 404 296 426 446 454 458 462 480 500 508 516 520 524 554 570 574 586 598 612 654 659 662 670 690 702 710 144 740 748 834 764 776 780 796 798 800 826 850 882 894 716 626');
const REGION_TABLE=[
 ['North America','north','124 840 304 666'],
 ['Latin America & Caribbean','latin','032 044 052 068 076 084 092 136 152 170 188 192 212 214 218 222 238 254 308 312 320 328 332 340 388 474 484 500 531 533 534 535 558 591 600 604 630 652 659 660 662 663 670 740 780 796 850 858 862 028'],
 ['Europe','europe','008 020 040 056 070 100 112 191 196 203 208 233 234 248 246 250 276 292 300 336 348 352 372 380 383 428 438 440 442 470 492 498 499 528 578 616 620 642 643 674 688 703 705 724 744 752 756 804 807 826 831 832 833'],
 ['Africa','africa','012 024 072 086 108 120 132 140 148 174 175 178 180 204 226 231 232 262 266 270 288 324 384 404 426 430 434 450 454 466 478 480 504 508 516 562 566 624 638 646 654 678 686 690 694 706 710 716 728 729 732 748 768 788 800 818 834 854 894'],
 ['Asia','asia','004 031 048 050 051 064 096 104 116 144 156 158 268 344 356 360 364 368 376 392 398 400 408 410 414 417 418 422 446 458 462 496 512 524 275 586 608 626 634 682 702 704 760 762 764 784 792 795 860 887'],
 ['Oceania','pacific','016 036 090 162 166 184 242 258 296 316 520 540 548 554 570 574 580 583 584 585 598 612 772 776 798 876 882'],
 ['Antarctica','polar','010'],
];
const regional=new Map(REGION_TABLE.flatMap(([region,style,ids])=>[...numeric(ids)].map(id=>[id,{region,style}])));
const names=new Map();
const grid=new Map();
const idx=(x,y)=>((x%60+60)%60)+60*y;
const band=(x,y)=>[Math.floor((x+180)/6),Math.floor((y+90)/6)];
const points=(p)=>p.reduce((a,[x,y])=>[Math.min(a[0],x),Math.min(a[1],y),Math.max(a[2],x),Math.max(a[3],y)],[Infinity,Infinity,-Infinity,-Infinity]);
const aliases=new Map([
 ['Vatican','Vatican City'],['Cook Is.','Cook Islands'],['Marshall Is.','Marshall Islands'],['N. Mariana Is.','Northern Mariana Islands'],
 ['U.S. Virgin Is.','U.S. Virgin Islands'],['S. Geo. and the Is.','South Georgia and the South Sandwich Islands'],
 ['Br. Indian Ocean Ter.','British Indian Ocean Territory'],['Pitcairn Is.','Pitcairn Islands'],
 ['Turks and Caicos Is.','Turks and Caicos Islands'],['St. Pierre and Miquelon','Saint Pierre and Miquelon'],
 ['Wallis and Futuna Is.','Wallis and Futuna'],['St-Martin','Saint Martin'],['St-Barthélemy','Saint Barthélemy'],
 ['Fr. Polynesia','French Polynesia'],['Fr. S. Antarctic Lands','French Southern and Antarctic Lands'],['Eq. Guinea','Equatorial Guinea'],['Faeroe Is.','Faroe Islands'],
 ['Heard I. and McDonald Is.','Heard Island and McDonald Islands'],['Ashmore and Cartier Is.','Ashmore and Cartier Islands'],
 ['N. Cyprus','Northern Cyprus'],['Bosnia and Herz.','Bosnia and Herzegovina'],['Dominican Rep.','Dominican Republic'],
 ['Congo','Republic of the Congo'],['Dem. Rep. Congo','Democratic Republic of the Congo'],['Central African Rep.','Central African Republic'],
 ['Solomon Is.','Solomon Islands'],['Falkland Is.','Falkland Islands'],['S. Sudan','South Sudan'],
]);
const mapOnly=new Map([
 ['Kosovo',383],['Somaliland',1001],['N. Cyprus',1002],['Indian Ocean Ter.',1003],
 ['Siachen Glacier',1004],['Ashmore and Cartier Is.',1005],
]); // distinct map labels; non-ISO values are internal only
const localSide=new Map([[1001,1],[1002,-1],[1003,-1],[1004,null],[1005,null],[10,null],[239,null],[334,null],[86,null]]);
const regionalOverrides=new Map([[1001,706],[1002,196],[1003,36],[1004,356],[1005,36],[239,238],[334,36]]);
for(const f of feature(countries,countries.objects.countries).features){
 const sourceName=f.properties.name,id=mapOnly.get(sourceName)??Number(f.id);
 if(!id||!f.geometry)continue;
 names.set(id,{display:aliases.get(sourceName)??sourceName,sourceName});
 let polygons=islandBoundaries[id]??(f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates);
 // Natural Earth 1:10m, via world-atlas, for the thin Tarawa atoll.
 if(id===296)polygons=polygons.concat(tarawa);
 // The coarser source drops Pitcairn proper, including its only settlement.
 if(id===612)polygons=polygons.concat(pitcairn);
 for(const raw of polygons){
  const p=continuousPolygon(raw),b=points(p[0]);
  if(b[0]===b[2]||b[1]===b[3])continue;
  const [x,y]=band(b[0],b[1]),[u,v]=band(b[2],b[3]),row={id,b,p,precise:!!islandBoundaries[id]};
  for(let i=x;i<=u;i++)for(let j=y;j<=v;j++){const k=idx(i,j);if(!grid.has(k))grid.set(k,new Set());grid.get(k).add(row);}
 }
}
const OFFSHORE=Object.freeze({id:0,country:'Unmapped / open water',region:'Open water',style:'global',side:null});
const profiles=new Map();
function profile(id){
 if(!profiles.has(id)){
  const n=names.get(id);
  profiles.set(id,Object.freeze({id,country:n.display,sourceName:n.sourceName,
   ...(regional.get(regionalOverrides.get(id)??id)??{region:'Local region',style:'global'}),
   side:localSide.has(id)?localSide.get(id):LEFT.has(id)?-1:1}));
 }
 return profiles.get(id);
}
export function regionAt(lat,lon){
 if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90)return OFFSHORE;
 lon=wrapLon(lon);
 const get=(x,y)=>{
  const [gx,gy]=band(x,y);
  let coarse=0;
  for(const q of grid.get(idx(gx,gy))??[]){
   const [west,south,east,north]=q.b;
   if(y<south||y>north)continue;
   const w=x+360*Math.round(((west+east)/2-x)/360);
   if(w>=west&&w<=east&&polygonContains(q.p,w,y)){if(q.precise)return q.id;coarse||=q.id;}
  }
  return coarse;
 };
 let id=get(lon,lat);if(id)return profile(id);
 // The generalized shoreline omits the narrow causeways near Bairiki.
 // GeoNames 2110257 and the local OSM road tile confirm this arrival point.
 if(haversine(lat,lon,1.32780,172.97696)<1800)return profile(296);
 // Bridge approaches near the generalized coast get a short fallback.
 // Do not paint a nearby territory over an actual polygon or the open sea.
 for(const d of [.025,.055])for(const [x,y] of [[0,d],[0,-d],[d,0],[-d,0],[d,d],[-d,d],[d,-d],[-d,-d]]){
  id=get(wrapLon(lon+x),lat+y);if(id)return profile(id);
 }
 return OFFSHORE;
}
export const WORLD_HUBS=[
 {name:'Mexico City',area:'Latin America',lat:19.4328,lon:-99.1334},{name:'Rio de Janeiro',area:'South America',lat:-22.9069,lon:-43.1729},
 {name:'Buenos Aires',area:'South America',lat:-34.6037,lon:-58.3816},{name:'London',area:'Europe',lat:51.5074,lon:-.1278},
 {name:'Paris',area:'Europe',lat:48.8566,lon:2.3522},{name:'Cairo',area:'Africa',lat:30.0444,lon:31.2357},
 {name:'Nairobi',area:'Africa',lat:-1.2864,lon:36.8172},{name:'Cape Town',area:'Africa',lat:-33.9249,lon:18.4241},
 {name:'Mumbai',area:'South Asia',lat:19.076,lon:72.8777},{name:'Tokyo',area:'East Asia',lat:35.6762,lon:139.6503},
 {name:'Hong Kong',area:'East Asia',lat:22.293,lon:114.1715},{name:'Singapore',area:'Southeast Asia',lat:1.2903,lon:103.8519},
 {name:'Sydney',area:'Oceania',lat:-33.8688,lon:151.2093},{name:'Auckland',area:'Oceania',lat:-36.8485,lon:174.7633},
 {name:'Toronto',area:'North America',lat:43.6532,lon:-79.3832},{name:'New York',area:'North America',lat:40.7108,lon:-74.0076}
];
