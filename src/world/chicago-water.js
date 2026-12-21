// Nominal play height, not a live water stage or a surveyed bed.
// Chicago River main stem is regulated near Chicago City Datum. DEM samples
// over the bascule bridge can describe its superstructure, not the river.
export const CHICAGO_RIVER_LEVEL=176.2;
export function chicagoRiverLevel(lat,lon){
 return lat>=41.8838&&lat<=41.8922&&lon>=-87.6371&&lon<=-87.6111?CHICAGO_RIVER_LEVEL:null;
}
