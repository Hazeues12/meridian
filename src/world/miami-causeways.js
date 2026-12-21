// The geographic road geometry is from OSM. These are game profiles, not
// surveyed deck elevations. Local clearance references: NOAA Coast Pilot 4
// chapter 12 and the Miami-Dade TPO Waterborne Transportation study (2025).
// Apply only on tagged bridge chains in the marked marine corridors.
export function miamiCauseway(lat,lon){
  if(lon < -80.192 || lon > -80.132) return null;
  if(lat >= 25.782 && lat <= 25.799) return 'venetian';
  if(lat >= 25.766 && lat < 25.782) return 'macarthur';
  if(lat >= 25.803 && lat <= 25.827) return 'julia';
  return null;
}
export function causewayLift(route,span,dist,lon){
  // Side spans and low causeways stay low. The major navigation spans have
  // room for a higher deck, but do not create a new arch at every tile seam.
  const tall = route==='macarthur' && lon < -80.169;
  const peak = tall ? 21 : route==='venetian' ? 3.2 : 12;
  const shoulder = Math.max(0,Math.min(1,dist/(peak/.026)));
  return Math.min(peak,span*.020)*shoulder*shoulder*(3-2*shoulder);
}
