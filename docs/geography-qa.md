# Meridian geography checks

The goal is a recognizable world, not a claim that every real building or
jurisdiction is surveyed. Keep four separate flags for each stop: searchable
name, mapped route continuity, correct on-screen labels, and visually reviewed
geometry. A name match cannot pass the other three flags.

## Player location HUD

- While driving or walking, the road indicator uses the name/ref aligned to
  the loaded OpenStreetMap centerline. Long segments are searchable along
  their length, not only near their midpoints. Direction and deck elevation
  help disambiguate crossings. It identifies a nearby road as **Near** during
  low flight, hides road names at high altitude, indoors and underwater, and
  does not copy a named parallel road's label onto an unnamed road.
- An always-visible locality line uses nearby mapped settlement names (and
  verified spellings when available), then the containing state, province,
  territory, municipality or equivalent from the
  [Natural Earth 1:10m admin-1 dataset](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-1-states-provinces/).
  The hosted files load by geographic cell on demand. Polygon simplification
  is for the game, not boundary determination. Missing or ambiguous admin
  shapes are not extrapolated to the nearest state.
- There are conservative offline fallback labels around selected bundled
  cities and towns. Streaming admin labels and unvisited street geometry are
  not included in the full-world offline overview.

## What to verify at each pass

1. Record the place, GPS start and end, map source, tile and release SHA.
2. Search through the actual World Map. Verify the arrival coordinate and the
   label the player sees. Try local spelling and disambiguating region when
   available.
3. Walk a named street and drive through an intersection. Confirm road name /
   route reference, town and administrative label, direction or bridge grade;
   then start low flight and climb. No false street labels in another lane,
   on bridges above the street, over ocean or on unnamed routes.
4. Check a rural highway-to-town join, not just a downtown. Any missing data
   stays a gap until an attributed local or regional source covers it.
5. Repeat a nearby offline saved/bundled arrival and check minimum phone size.
   Record missing texture, building, road or provider as its own issue.
6. Never portray a point label, administrative boundary, photograph, or
   independent source check as proof the entire town visually matches.

Regression references: `tests/location-hud.test.mjs`,
`tests/location-hud-e2e.mjs`, `tests/road-drive-e2e.mjs`,
`tests/rural-corridors.test.mjs`, and `tests/world-coverage-e2e.mjs`.
For previous photo and source coverage checks see [World photo audit](world-photo-audit.md).

## Dec. 21, 2026: all 241 catalog entries
- `node tools/audit-world-coverage.mjs [output.csv] [--tiles]` separates
  source-boundary agreement, old alert markers, approximate offline land,
  and street/elevation tiles. It checks a representative point per Natural
  Earth country/territory/map entry, not every place within it.
- The old low-resolution lookup matched 194 of 241 sample labels. The
  1:50m replacement matched all 241 of the same sample points using the
  [Natural Earth map convention](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-0-countries-2/).
  Date-line edges are unwrapped and six off-region alert points were moved
  inside their map entries. This is not a claim about borders or sovereignty.
- Primary sample at every entry: 231 yielded roads, 222 named road sections,
  228 building footprints, and 240 detailed terrain tiles in the
  [OpenFreeMap](https://tiles.openfreemap.org/planet) and
  [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) probe.
  Empty tiles can be expected over natural or uninhabited areas. A missing
  elevation response is not proof there is no terrain source.
- Three empty primary samples had street data at an alternate inhabited point:
  [Majuro](https://www.geonames.org/2113779/majuro.html) 59 road sections /
  950 footprints, [Koror](https://www.geonames.org/1559446/koror.html) 27 /
  165 (no named road sections in its sample), and
  [South Tarawa / Bairiki](https://www.geonames.org/2110257/tarawa.html) 44 /
  860. These GeoNames CC BY 4.0 points are searchable offline, but their
  street tiles still stream. Tarawa uses the [Natural Earth 1:10m shapes](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-0-countries/)
  locally plus a short fallback near the mapped Bairiki arrival on the narrow atoll.
- `tests/country-coverage-e2e.mjs` checks 11 phone-width arrivals using real
  streamed terrain and roads, including these three, plus Geneva, Vaduz,
  Apia, Port Vila, Tórshavn, Hagåtña, Brazzaville and Jamestown.
  Near a named map point now reads **Near** rather than asserting a town
  boundary. No building-façade, entire-road-network or physical-iPhone
  verification follows from this check.

## Dec. 21 follow-up: region edges and inhabited points
- [Visit Faroe Islands](https://visitfaroeislands.fo/en/whatson/places/place/torshavn250?lang=en)
  places Tórshavn on Streymoy. A bounded 1:10m outline from Natural Earth
  (world-atlas, public domain) corrects the mislabel on that island only;
  Eysturoy, the strait, and neighboring islands do not inherit it. In Geneva,
  the [canton's own designation](https://www.ge.ch/document/charte-graphique-republique-canton-geneve)
  confirms a separate canton label. The HUD no longer substitutes a neighboring
  country's administrative polygon for a known country, and accepts known names
  for the same country without treating similarly named neighbors as aliases.
- Empty earlier tiles were resampled at inhabited sites. OpenFreeMap road
  sections and footprints (not surveys): [Adamstown](https://www.geonames.org/4030723/adamstown.html)
  45 / 68, [Port-aux-Français](https://www.geonames.org/1546102/port-aux-francais.html)
  69 / 67 at the checked tile, and [NSF McMurdo Station](https://www.nsf.gov/od/opp/ail/mcmurdo-station)
  79 / 97. [Laayoune](https://www.geonames.org/2462881/laayoune.html) had
  791 / 5,617; the sample confirms roads and footprints only, not sovereignty.
  Pyongyang's previously unreturned terrain raster decoded on retry at
  39.01944,125.75472. No placeholder roads were added to uninhabited locations.
- Pitcairn's subtler coastline gets a 1:10m Natural Earth outline, and
  Adamstown and Port-aux-Français are searchable with bundled GeoNames
  CC BY 4.0 points. McMurdo's bundled place coordinates now follow the NSF
  location on Hut Point Peninsula. The street and building tiles remain
  streaming: offline search is not offline street coverage.
- Run `tests/local-region-audit-e2e.mjs` on the hosted-format build to check
  the phone-width labels, destination search, and two on-ground street HUDs.
