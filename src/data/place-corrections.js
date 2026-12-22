// Verified corrections to Natural Earth's bundled snapshot. Country-qualified keys
// are intentional: similarly named places elsewhere must not inherit these changes.
export const placeCorrections = {
  // The old points landed offshore/remote from the settlement. Use the
  // source-backed nearby road arrivals; preserve the source town identities.
  'Greenland/Nuuk': { lat:64.175286, lon:-51.738877, aliases:'Godthåb|Nuuk Centrum' },
  'Cook Islands/Avarua': { lat:-21.205348, lon:-159.782648, aliases:'Punanga Nui Market|Marine Drive' },
  'Comoros/Moroni': { lat:-11.703757, lon:43.251868, aliases:'Old Town waterfront|Place Badjanani' },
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
