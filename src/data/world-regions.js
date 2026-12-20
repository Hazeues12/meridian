// Geographic attribution: Natural Earth admin-0 (public domain) via world-atlas.
// Borders are generalized for the game; display not a political boundary claim.
import countries from 'world-atlas/countries-110m.json' with {type:'json'};
import {feature} from 'topojson-client';
import {haversine,wrapLon} from '../core/geo.js';
const numeric=s=>new Set(s.split(' ').map(Number));
// ISO 3166 numeric IDs with normal left-hand road traffic (not steering-wheel position).
const LEFT=numeric('028 036 044 050 052 060 064 072 086 090 092 096 136 162 166 184 196 212 238 242 308 831 328 344 356 360 372 833 388 392 832 404 296 426 446 454 458 462 480 500 508 516 520 524 554 570 574 586 598 612 654 659 662 670 690 702 710 144 740 748 834 764 776 780 796 798 800 826 850 882 894 716 626');
const REGION_TABLE=[
 ['North America','north','124 840 304 666'],
 ['Latin America & Caribbean','latin','032 044 052 068 076 084 092 136 152 170 188 192 212 214 218 222 238 254 308 312 320 328 332 340 388 474 484 500 531 533 534 535 558 591 600 604 630 652 659 660 662 663 670 740 780 796 850 858 862 028'],
 ['Europe','europe','008 020 040 056 070 100 112 191 196 203 208 233 234 246 250 276 292 300 336 348 352 372 380 383 428 438 440 442 470 492 498 499 528 578 616 620 642 643 674 688 703 705 724 744 752 756 804 807 826 831 832 833'],
 ['Africa','africa','012 024 072 086 108 120 132 140 148 174 175 178 180 204 226 231 232 262 266 270 288 324 384 404 426 430 434 450 454 466 478 480 504 508 516 562 566 624 638 646 654 678 686 690 694 706 710 716 728 729 732 748 768 788 800 818 834 854 894'],
 ['Asia','asia','004 031 048 050 051 064 096 104 116 144 156 158 268 344 356 360 364 368 376 392 398 400 408 410 414 417 418 422 446 458 462 496 512 524 275 586 608 626 634 682 702 704 760 762 764 784 792 795 860 887'],
 ['Oceania','pacific','016 036 090 162 166 184 242 258 296 316 520 540 548 554 570 574 580 583 584 585 598 612 772 776 798 876 882'],
 ['Antarctica','polar','010'],
];
const regional=new Map(REGION_TABLE.flatMap(([region,style,ids])=>[...numeric(ids)].map(id=>[id,{region,style}])));
const names=new Map();
const grid=new Map();
const idx=(x,y)=>x+128*y;
const band=(x,y)=>[Math.floor((x+180)/6),Math.floor((y+90)/6)];
const points=(p)=>p.reduce((a,[x,y])=>[Math.min(a[0],x),Math.min(a[1],y),Math.max(a[2],x),Math.max(a[3],y)],[Infinity,Infinity,-Infinity,-Infinity]);
for(const f of feature(countries,countries.objects.countries).features){
 const id=Number(f.id)||0; if(id)names.set(id,f.properties.name);
 if(!id||!f.geometry)continue;
 const polygons=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;
 for(const p of polygons){
  const b=points(p[0]), [x,y]=band(b[0]-.18,b[1]-.18),[u,v]=band(b[2]+.18,b[3]+.18),row={id,b,p};
  for(let i=x;i<=u;i++)for(let j=y;j<=v;j++){const k=idx(i,j);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(row);}
 }
}
const ring=(x,y,p)=>{let hit=false;for(let i=0,j=p.length-1;i<p.length;j=i++){
 const [a,b]=p[i],[c,d]=p[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)hit=!hit;
}return hit;};
const ISLANDS=[
 [344,'Hong Kong',22.31,114.17,23],[446,'Macao',22.17,113.55,7],[702,'Singapore',1.346,103.815,26],[462,'Maldives',4.18,73.51,10],[480,'Mauritius',-20.26,57.52,39],
 [690,'Seychelles',-4.665,55.455,19],[470,'Malta',35.893,14.414,14],[52,'Barbados',13.166,-59.55,19],[60,'Bermuda',32.31,-64.755,17],
 [831,'Guernsey',49.46,-2.57,10],[832,'Jersey',49.214,-2.129,11],[833,'Isle of Man',54.23,-4.54,26],[136,'Cayman Islands',19.32,-81.24,25],
 [214,'Dominican Republic',18.49,-69.93,5],[212,'Dominica',15.41,-61.34,23],[662,'Saint Lucia',13.95,-60.97,20],[659,'Saint Kitts and Nevis',17.27,-62.73,17],
 [660,'Anguilla',18.22,-63.07,17],[92,'British Virgin Islands',18.43,-64.61,13],[850,'U.S. Virgin Islands',18.34,-64.9,18],
 [796,'Turks and Caicos',21.77,-72.25,17],[28,'Antigua and Barbuda',17.1,-61.78,18],[500,'Montserrat',16.74,-62.20,11],
 [670,'Saint Vincent and the Grenadines',13.26,-61.18,16],[308,'Grenada',12.1,-61.68,18],
 [776,'Tonga',-21.16,-175.19,27],[296,'Kiribati',1.44,173.03,30],[798,'Tuvalu',-8.51,179.20,16],[520,'Nauru',-.52,166.93,8],
 [184,'Cook Islands',-21.23,-159.78,12],[570,'Niue',-19.05,-169.86,15],[574,'Norfolk Island',-29.03,167.95,8],[626,'Timor-Leste',-8.559,125.57,9]
];
for(const [id,name] of ISLANDS)if(!names.has(id))names.set(id,name);
const OFFSHORE=Object.freeze({id:0,country:'Unmapped / open water',region:'Open water',style:'global',side:null});
const profiles=new Map();
function profile(id){
 if(!profiles.has(id))profiles.set(id,Object.freeze({id,country:names.get(id)||'Unmapped territory',...regional.get(id)??{region:'Local region',style:'global'},side:LEFT.has(id)?-1:1}));
 return profiles.get(id);
}
export function regionAt(lat,lon){
 if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90)return OFFSHORE;
 lon=wrapLon(lon);
 let best=0,gap=Infinity;
 for(const [id,,a,o,r] of ISLANDS){
  if(Math.abs(lat-a)>.45||Math.abs(wrapLon(lon-o))>.65)continue;
  const d=haversine(lat,lon,a,o);if(d<r*1000&&d<gap){best=id;gap=d;}
 }
 if(best)return profile(best);
 const get=(x,y)=>{
  const [gx,gy]=band(x,y);
  for(const q of grid.get(idx(gx,gy))??[]){
   const [west,south,east,north]=q.b;
   if(x>=west&&x<=east&&y>=south&&y<=north&&ring(x,y,q.p[0])&&!q.p.slice(1).some(p=>ring(x,y,p)))return q.id;
  }
  return 0;
 };
 const id=get(lon,lat);if(id)return profile(id);
 // Offshore roads and generalized island coastlines get only a short nearest-shore
 // fallback; stay unknown in open ocean instead of inheriting the closest continent.
 for(const d of [.035,.075,.125])for(const [x,y] of [[0,d],[0,-d],[d,0],[-d,0],[d,d],[-d,d],[d,-d],[-d,-d]]){
  const q=get(wrapLon(lon+x),lat+y);if(q)return profile(q);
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
