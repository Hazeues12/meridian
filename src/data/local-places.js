// Local destinations already present in the shipped rural maps, plus a
// municipality-verified Chamonix anchor. Lat/lon is an arrival point, not a boundary.
import corridors from './rural-corridors.json' with { type: 'json' };
import courtyardArrivals from './courtyard-arrivals.json' with {type:'json'};
import southAfrica from './local/south-africa-arrivals.json' with {type:'json'};
import reviewedArrivals from './reviewed-world-arrivals.json' with {type:'json'};

const rural = [
 ['Saguache','Colorado','United States of America'],
 ['Llanidloes','Wales','United Kingdom'],
 ['Murchison','Tasman','New Zealand'],
];
export const localPlaceRows = [
 ...[southAfrica.town,southAfrica.city].map(d=>[d.name,d.region,'South Africa',d.lat,d.lon,0,'']),
 ...rural.map(([name,region,country])=>{
  const entry=corridors.find(r=>r.name.startsWith(name+','));
  return [name,region,country,...entry.town,0,''];
 }),
 // GeoNames CC BY 4.0: 2113779 (Majuro), 1559446 (Koror), 2110257 (Tarawa).
 ['Majuro','Majuro Atoll','Marshall Islands',7.08971,171.38027,25400,''],
 ['Koror','Koror State','Palau',7.33978,134.47326,14000,''],
 ['South Tarawa','Gilbert Islands','Kiribati',1.32780,172.97696,0,'Tarawa|Bairiki'],
 // GeoNames CC BY 4.0: 4030723 (Adamstown), 1546102 (Port-aux-Français).
 ['Adamstown','','Pitcairn Islands',-25.06597,-130.10147,46,'Big Ridge Road'],
 ['Port-aux-Français','Kerguelen Islands','French Southern and Antarctic Lands',-49.34916,70.21937,0,'Port aux Francais'],
 ['Chamonix-Mont-Blanc','Haute-Savoie','France',45.923665,6.869431,0,'Chamonix'],
 // The 4 town names absent from the small offline gazetteer; OSM road
 // anchor and locally documented center, not a replacement territorial boundary.
 ...reviewedArrivals.filter(a=>['Cockburn Town','Mata-Utu','Saint-Pierre','Yaren'].includes(a.name))
  .map(a=>[a.name,'',a.country,a.lat,a.lon,0,a.label]),
];

// Tested arrival points, not replacement town centers or exact landmark meshes.
// Neighborhood names are based on local naming sources and on-site photographs.
export const reviewedPlaces = {
 ...Object.fromEntries(courtyardArrivals.map(a=>[a.country+'/'+a.town,{label:a.name,lat:a.lat,lon:a.lon,aliases:a.name}])),
 ...Object.fromEntries(reviewedArrivals.map(a=>[a.country+'/'+a.name,{label:a.label,lat:a.lat,lon:a.lon,aliases:a.label+(a.road?'|'+a.road:'')}])),
 'Tunisia/Sidi Bouzid': {label:'Central Sidi Bouzid',lat:35.038,lon:9.484,aliases:'Central Sidi Bouzid|Avenue Habib Bourguiba'},
 'Canada/Iqaluit': {label:'Four Corners area',lat:63.7473,lon:-68.5172,aliases:'Four Corners'},
 'Argentina/Ushuaia': {label:'Ushuaia waterfront',lat:-54.8079,lon:-68.3098,aliases:'Ushuaia waterfront'},
 // NSF lists McMurdo on Hut Point Peninsula at 77°50.89' S, 166°40.11' E.
 // McMurdo's official settlement point remains in place-corrections; the reviewed arrival above sits on its mapped road.
 'France/Chamonix-Mont-Blanc': {label:'Church Square area',lat:45.923665,lon:6.869431,aliases:"Place de l’Église|Church Square"},
};
