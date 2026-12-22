// Verified corrections to Natural Earth's bundled snapshot. Country-qualified keys
// are intentional: similarly named places elsewhere must not inherit these changes.
export const placeCorrections = {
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
