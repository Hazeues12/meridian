// Photographic references and scope: docs/world-photo-audit.md.
// Palettes are art direction, NOT mapped colors or a claim about individual buildings.
const district = (id,lat,lon,radius,walls,roofs,material=0) => ({id,lat,lon,radius,walls,roofs,material});
export const PHOTO_DISTRICTS = [
 district('apia-beach-road',-13.8315,-171.7660,675,[[212,207,183],[174,191,174],[209,182,146],[201,202,192],[169,181,195]],[[86,100,109],[117,128,127],[109,111,115],[126,89,77]]),
 district('suva-victoria-parade',-18.1479,178.4253,510,[[210,206,188],[189,182,165],[193,177,157],[184,192,179],[207,201,186]],[[102,114,113],[116,115,111],[136,99,86],[95,107,119]]),
 district('sidi-bouzid-centre',35.038,9.484,920,[[207,193,162],[218,211,186],[191,177,146],[207,182,152],[200,197,185]],[[149,137,113],[162,148,126],[160,153,140],[144,137,122]]),
 district('iqaluit-four-corners',63.7473,-68.5172,1100,[[198,195,184],[173,145,88],[149,88,74],[115,144,140],[143,155,171]],[[125,68,64],[97,106,115],[129,130,124],[91,111,104]]),
 district('nuuk-old-harbour',64.1802,-51.7461,475,[[175,78,65],[191,156,72],[85,127,105],[99,135,154],[195,192,174]],[[63,67,71],[91,91,89],[98,79,72],[76,83,85]],1),
 district('ushuaia-waterfront',-54.8079,-68.3098,880,[[189,180,164],[196,166,88],[157,108,84],[199,190,168],[147,159,163]],[[84,112,133],[143,89,68],[97,105,112],[88,107,96]]),
 district('chamonix-centre',45.9236,6.8667,560,[[187,178,153],[169,161,148],[175,151,130],[144,122,98],[184,182,170]],[[70,74,78],[87,83,79],[98,92,84],[90,97,100]]),
 // Reference photography inspected Dec. 22. These are representative local
 // material families for otherwise untagged mapped low buildings, not property surveys.
 district('cockburn-duke-front-street',21.46077,-71.14,600,[[209,201,177],[220,218,203],[189,209,192],[205,190,168],[163,192,206]],[[81,114,130],[146,156,157],[117,123,120],[142,116,93]],2),
 district('saint-pierre-harbour',46.7776,-56.1769,580,[[178,66,53],[182,139,66],[220,213,195],[89,133,152],[95,145,122]],[[65,74,78],[88,91,90],[110,103,94],[135,91,77]],1),
 district('moroni-old-town',-11.70373,43.25157,450,[[192,181,151],[207,198,172],[180,165,138],[199,191,169],[159,151,138]],[[112,115,108],[147,136,110],[113,106,99],[135,120,101]],4),
 district('avarua-market-waterfront',-21.20531,-159.78267,330,[[185,195,171],[205,193,166],[191,180,154],[192,205,191],[214,205,180]],[[95,111,115],[115,122,117],[144,130,115],[106,117,109]],3),
 // Municipal aerial photographs confirm distinct roof/color families. This is
 // a bounded photo-informed fallback only; source metadata takes precedence.
 {...district('paris-louvre-historic-centre',48.86131,2.34057,950,[[197,187,169],[211,202,185],[184,178,161],[190,182,169]],[[101,108,118],[112,119,128],[87,96,109],[122,123,124]],4),flatRoofs:true,maxHeight:34,maxArea:2500},
 {...district('barcelona-eixample-edge',41.38867,2.16798,900,[[218,199,175],[210,194,172],[199,174,149],[224,216,200]],[[158,100,72],[177,128,91],[141,91,69],[169,140,110]],2),flatRoofs:true,maxHeight:35,maxArea:2500},

];
const intersectDistance = (q,b) => Math.hypot(Math.max(b.x0-q.x,0,q.x-b.x1),Math.max(b.z0-q.z,0,q.z-b.z1));

/** Only audited districts intersecting this tile; bounds are in the current local frame. */
export function photoDistrictsForTile(frame,b) {
 if(!frame)return [];
 return PHOTO_DISTRICTS.flatMap(d=>{
  const p=frame.toLocal(d.lat,d.lon);
  return intersectDistance(p,b)<=d.radius?[{...d,...p}]:[];
 });
}
