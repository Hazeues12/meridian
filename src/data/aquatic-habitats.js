// Broad native habitat references, not real-time sightings, current charts or optical measurements.
export const AQUATIC_HABITATS = [
  {id:'reef', name:'Great Barrier Reef', region:'Australia', lat:-16.844, lon:146.235, radius:230000, type:'sea', biome:'Tropical coral reef', tint:0x259eae, deep:0x104e84, mist:0x216977, bed:0x9b9874, animal:['turtle','clownfish'], note:'Green turtles glide above coral and clownfish shelter near anemones.', source:'https://www.gbrmpa.gov.au/learn/animals/great-8'},
  {id:'canyon', name:'Kaikōura', region:'New Zealand', lat:-42.465, lon:173.737, radius:85000, type:'sea', biome:'Temperate canyon coast', tint:0x355e79, deep:0x17445f, mist:0x254c63, bed:0x586659, animal:['dusky','seal'], note:'Dusky dolphins move in pods; fur seals steer and roll with their foreflippers.', source:'https://www.doc.govt.nz/hikurangi-marine-reserve'},
  {id:'solimoes', name:'Solimões', region:'Brazil', lat:-3.177, lon:-59.930, radius:32000, type:'river', biome:'Sediment-rich whitewater river', tint:0x9b7850, mist:0x685439, bed:0x7d6549, animal:['boto'], note:'Suspended sediment gives the river its tan color; the freshwater boto surfaces for air.', source:'https://www.nasa.gov/image-article/solim%C3%B5es-negro-rivers/'},
  {id:'negro', name:'Rio Negro', region:'Brazil', lat:-3.116, lon:-60.086, radius:25000, type:'river', biome:'Tannin-stained blackwater river', tint:0x51352b, mist:0x49352f, bed:0x51392d, animal:['boto'], note:'Dissolved organic matter gives this neighboring river its tea-dark color.', source:'https://science.nasa.gov/earth/earth-observatory/meeting-of-the-waters-79111/'},
  {id:'greatlakes', name:'Lake Michigan', region:'United States', lat:41.8829, lon:-87.6105, radius:150000, type:'lake', biome:'Temperate freshwater lake', tint:0x3b7d81, mist:0x365d59, bed:0x777b5c, animal:['perch'], note:'Yellow perch school over freshwater vegetation and sand.', source:'https://dnr.wisconsin.gov/topic/Fishing/species/yperch.html'},
  {id:'cape', name:'False Bay', region:'South Africa', lat:-34.213, lon:18.466, radius:90000, type:'sea', biome:'Cool coastal kelp habitat', tint:0x3e7674, deep:0x153f65, mist:0x2b575c, bed:0x616756, animal:['penguin','sardine'], note:'African penguins use stiff wings to swim after schooling fish.', source:'https://www.sanparks.org/parks/table-mountain/what-to-do/attractions/boulders-penguin-colony'},
  {id:'kerama', name:'Kerama Islands', region:'Japan', lat:26.227, lon:127.318, radius:55000, type:'sea', biome:'Clear subtropical island waters', tint:0x327bb5, deep:0x123d81, mist:0x236c9a, bed:0x727d7f, animal:['turtle','humpback'], note:'Green turtles use these waters; the humpback in this scene represents a winter visitor.',source:'https://visitokinawajapan.com/discover/dive-sites-okinawa/kerama-islands-diving/'},
  {id:'peniche',name:'Peniche coast',region:'Portugal',lat:39.340,lon:-9.478,radius:90000,type:'sea',biome:'Atlantic upwelling coast',tint:0x497e8d,deep:0x17456c,mist:0x3d6678,bed:0x697471,animal:['sardine','mackerel'],note:'Nutrient-rich upwelling off western Portugal supports schools of sardines and other pelagic fish.',source:'https://www.ipma.pt/pt/pescas/recursos/sardinha/'},
];
const rad=Math.PI/180;
export function aquaticHabitat(lat,lon,type){
 if(!Number.isFinite(lat+lon))return null;
 let best=null, min=Infinity;
 for(const h of AQUATIC_HABITATS){
  if(h.type!==type)continue;
  const dx=(((lon-h.lon+540)%360)-180)*Math.cos((lat+h.lat)*.5*rad);
  const d=Math.hypot(lat-h.lat,dx)*111200;
  if(d<h.radius&&d<min){best=h;min=d}
 }
 return best;
}
const seen={}; // colours measured in the photos around the hero, by kind (linear light), easing from one stretch of water to the next
/** tones: { river|sea|lake: [r,g,b] 0-255 } from the aerial or satellite photo, or null where there is none. */
export function noteWater(tones,ease=.12){
 for(const k of ['river','sea','lake']){
  const t=tones?.[k];if(!t)continue;
  let c=t.map(v=>{const x=v/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;});const l=Math.max(.001,.3*c[0]+.59*c[1]+.11*c[2]),m=Math.min(.3,Math.max(.014,l*.82))/l;c=c.map(v=>v*m);
  seen[k]=seen[k]?seen[k].map((v,i)=>v+(c[i]-v)*ease):c;
 }
}
export function forgetWater(){for(const k in seen)delete seen[k];}
export function waterPalette(lat,lon,type) {
 const h=aquaticHabitat(lat,lon,type);
 if(h)return {tint:h.tint,deep:h.deep??h.tint,mix:1,id:h.id};
 const m=seen[type];
 if(m){const hex=q=>q.reduce((a,v)=>a*256+Math.round(255*(v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055)),0);return {tint:hex(m),deep:hex(m.map((v,i)=>v*(i===2?.8:.62))),mix:1.2,id:'measured'};}
 if(type==='sea'){
  const a=Math.abs(lat);
  // Latitude is a fallback look, not a claim about measured salinity/turbidity.
  if(a>61)return {tint:0x547990,deep:0x1a4059,mix:.70,id:'polar'};
  if(a<26)return {tint:0x268b98,deep:0x154c80,mix:.59,id:'tropical'};
  return {tint:0x3f7384,deep:0x183d68,mix:.55,id:'temperate'};
 }
 return type==='lake'
   ?{tint:0x3c6d70,deep:0x285c6c,mix:.42,id:'inland'}
   :{tint:0x587f76,deep:0x365648,mix:.36,id:'inland'};
}
export const AQUATIC_NAMES={turtle:'Green turtle',clownfish:'Clownfish',dusky:'Dusky dolphin',seal:'New Zealand fur seal',boto:'Amazon river dolphin (boto)',perch:'Yellow perch',penguin:'African penguin',sardine:'Sardine',humpback:'Humpback whale (winter)',mackerel:'Mackerel'};

// These records represent known ranges, not a guarantee of animals at a point.
const DIVE_FAUNA=[
 {id:'ny-shelf',type:'sea',lat:40.35,lon:-73.72,radius:115000,animal:['mackerel'],source:'https://www.fisheries.noaa.gov/species/atlantic-mackerel'},
 {id:'ca-shelf',type:'sea',lat:34.13,lon:-120.72,radius:155000,animal:['pacificSardine'],source:'https://www.fisheries.noaa.gov/species/pacific-sardine'},
 {id:'thames',type:'river',lat:51.506,lon:-.122,radius:26000,animal:['eel'],source:'https://www.zsl.org/what-we-do/projects/fish-conservation-in-tidal-thames'},
];
export function localDiveFauna(lat,lon,type) {
 const known=aquaticHabitat(lat,lon,type);
 if(known)return known;
 if(!Number.isFinite(lat+lon))return null;
 return DIVE_FAUNA.find(h=>h.type===type&&Math.hypot(lat-h.lat,(((lon-h.lon+540)%360)-180)*Math.cos((lat+h.lat)*.5*rad))*111200<h.radius)??null;
}
Object.assign(AQUATIC_NAMES,{pacificSardine:'Pacific sardine',eel:'European eel',mackerel:'Atlantic mackerel'});
