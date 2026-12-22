// Replacement display points inside the corresponding Natural Earth map
// shapes. These do not change any borders or identify political capitals;
// they prevent fictional map alerts from appearing at a misleading centroid.
const corrections=Object.freeze({
 'Vatican':[41.902357,12.457291],
 'Macao':[22.193444,113.539657],
 'Vietnam':[10.782,106.693],
 'Marshall Is.':[7.086278,171.244750],
 'Br. Indian Ocean Ter.':[-7.396994,72.451053],
 'Russia':[55.754,37.614],
 'Israel':[32.082,34.768],
 'Fiji':[-17.6161,177.46662],
});
export function correctCountryAnchor(entry){
 const p=Object.hasOwn(corrections,entry.name)?corrections[entry.name]:null;
 return p?{...entry,lat:p[0],lon:p[1]}:entry;
}
