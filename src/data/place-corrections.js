// Verified corrections to Natural Earth's bundled snapshot. Country-qualified keys
// are intentional: similarly named places elsewhere must not inherit these changes.
export const placeCorrections = {
  // The old points landed offshore/remote from the settlement. Use the
  // source-backed nearby road arrivals; preserve the source town identities.
  'Greenland/Nuuk': { lat:64.175286, lon:-51.738877, aliases:'Godthåb|Nuuk Centrum' },
  'Cook Islands/Avarua': { lat:-21.205348, lon:-159.782648, aliases:'Punanga Nui Market|Marine Drive' },
  'Comoros/Moroni': { lat:-11.703757, lon:43.251868, aliases:'Old Town waterfront|Place Badjanani' },
  // Dec 22 worldwide re-audit: old coordinates pointed offshore, into
  // sparse outskirts or a different part of the island. Verified against
  // local mapped town roads and independent place references.
  'Curacao/Willemstad': {lat:12.10614,lon:-68.9342,aliases:'Punda|Handelskade'},
  'Curaçao/Willemstad': {lat:12.10614,lon:-68.9342,aliases:'Punda|Handelskade'},
  'Liberia/Buchanan': {lat:5.88129,lon:-10.0494},
  'Greenland/Qaanaaq': {lat:77.46667,lon:-69.23056,aliases:'New Thule'},
  'Maldives/Malé': {lat:4.175,lon:73.5083},
  'Saint Vincent and the Grenadines/Kingstown': {lat:13.15576,lon:-61.22024},
  'Falkland Islands/Stanley': {lat:-51.6939,lon:-57.8525},
  'Niue/Alofi': {lat:-19.0562,lon:-169.9201},
  'India/Ahmedabad': { region: 'Gujarat' },
  'India/Surat': { region: 'Gujarat' },
  'Romania/Alba Lulia': { name: 'Alba Iulia' },
  'Romania/Miercurea Cuic': { name: 'Miercurea Ciuc' },
  'Greece/Komatini': { name: 'Komotini' },
  'Tunisia/Sdid Bouzid': { name: 'Sidi Bouzid', region: 'Sidi Bouzid', aliases: 'سيدي بوزيد' },
  'Canada/Iqaluit': { aliases: 'ᐃᖃᓗᐃᑦ' },
  'Antarctica/McMurdo Station': { lat: -77.84817, lon: 166.6685, aliases: 'McMurdo|Hut Point Peninsula' },
  'South Korea/Seoul': { region: 'Seoul', aliases: 'Seoul Special City' },
};
export const countryAliases = {
  Brazil: 'Brasil',
  'United States of America': 'USA US United States',
  'United Kingdom': 'UK Great Britain',
  'South Korea': 'Republic of Korea',
};

/** Keep world-map markers and search on the same corrected city coordinates. */
export function correctCityAnchor(entry) {
  const p=placeCorrections[entry.country+'/'+entry.name];
  return p?{...entry,name:p.name??entry.name,lat:p.lat??entry.lat,lon:p.lon??entry.lon}:entry;
}
