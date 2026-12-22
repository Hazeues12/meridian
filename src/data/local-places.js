// Local destinations already present in the shipped rural maps, plus a
// municipality-verified Chamonix anchor. Lat/lon is an arrival point, not a boundary.
import corridors from './rural-corridors.json' with { type: 'json' };

const rural = [
 ['Saguache','Colorado','United States of America'],
 ['Llanidloes','Wales','United Kingdom'],
 ['Murchison','Tasman','New Zealand'],
];
export const localPlaceRows = [
 ...rural.map(([name,region,country])=>{
  const entry=corridors.find(r=>r.name.startsWith(name+','));
  return [name,region,country,...entry.town,0,''];
 }),
 ['Chamonix-Mont-Blanc','Haute-Savoie','France',45.923665,6.869431,0,'Chamonix'],
];

// Tested arrival points, not replacement town centers or exact landmark meshes.
// Neighborhood names are based on local naming sources and on-site photographs.
export const reviewedPlaces = {
 'Tunisia/Sidi Bouzid': {label:'Central Sidi Bouzid',lat:35.038,lon:9.484,aliases:'Central Sidi Bouzid|Avenue Habib Bourguiba'},
 'Canada/Iqaluit': {label:'Four Corners area',lat:63.7473,lon:-68.5172,aliases:'Four Corners'},
 'Argentina/Ushuaia': {label:'Ushuaia waterfront',lat:-54.8079,lon:-68.3098,aliases:'Ushuaia waterfront'},
 'France/Chamonix-Mont-Blanc': {label:'Church Square area',lat:45.923665,lon:6.869431,aliases:"Place de l’Église|Church Square"},
};
