# Meridian world coverage audit

## What was compared
- **7,342 of 7,342** bundled Natural Earth place names and coordinates match the current upstream populated-places file at the game's five-decimal precision. The index contains 228 distinct country and territory labels. This validates the index, not the accuracy of every model or the existence of every real-world settlement in the index.
- An independent comparison with the GeoNames cities500 download found **6,824** name/alias matches within 25 km, including **6,762** within 10 km. The **518** not cleared by that check are a review queue, not confirmed errors: these sources differ on transliteration, metro centers, naming, and coverage. No locations were deleted or moved automatically.
- Fixed seven verified stale labels or spellings (Ahmedabad, Surat, Alba Iulia, Miercurea Ciuc, Komotini, Sidi Bouzid, Seoul). Older names remain searchable. Ahmedabad and Surat now return under Gujarat. Brazil also responds to Brasil.
- Switched travel from a synchronous full terrain rebuild to loading the nearest ground and coarse horizon first. The normal frame budget builds the remaining terrain. This does not increase geographic coverage or guarantee a particular frame rate.
- Four local simulated-mobile travel timings (Tokyo, Nuuk, Ushuaia, Wellington): 16 initial terrain chunks in 121–176 ms, versus 80 in 623–680 ms for the same full synchronous rebuild. This measures the initial CPU terrain step in that test only, not iPhone FPS or time to download map data.
- The opt-in browser audit downloads a small set of OpenStreetMap-derived OpenFreeMap and Terrain Tiles files and checks actual road meshes, coordinate travel, and rendered frames at mobile size. It is not a physical iPhone test, a building-by-building survey, or proof of live current details for every place.

## Sources and repeatability
- Natural Earth public-domain populated places: https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_10m_populated_places.geojson
- GeoNames (CC BY): https://www.geonames.org/export/ and https://download.geonames.org/export/dump/cities500.zip
- Gujarat verification: https://ahmedabad.nic.in/ and https://surat.nic.in/
- Municipal verification: https://www.apulum.ro/ and https://www.szereda.ro/ and https://english.seoul.go.kr/seoul-views/meaning-of-seoul/2-location/
- Vector data: OpenStreetMap contributors (ODbL) via https://openfreemap.org/
- Elevation data: https://registry.opendata.aws/terrain-tiles/

Run `npm test` for the full index and coordinate checks, and `npm run build && CHROME=/path/to/chrome-headless-shell node tests/world-geography-e2e.mjs` for the regional visual check.

### Street connectivity and appearance
- [OpenStreetMap node topology](https://wiki.openstreetmap.org/wiki/Nodes) distinguishes a shared at-grade junction from an overpass. [OpenMapTiles](https://openmaptiles.org/docs/schema/) supplies the geometry, road class, direction, ramp, surface, and layer to streamed Meridian tiles. Labels come from its separate transportation-name geometry; Meridian only shows them when the route or street can be matched without an ambiguous overlap.
- The small geometric seam tolerance is only for compatible continuations between adjacent tile borders. No proximity-based turns between nearby frontage roads, and no grade-separated interior connections. Genuine mapped bridge approaches connect; player cars follow the deck rather than the terrain under it.
- Road materials and markings are game approximations where widths or lane metadata are absent. This pass does not add underground tunnel interiors, turn restriction relations, reversible lanes, or claim a complete world-routing graph. [Overture connector IDs and segment rules](https://docs.overturemaps.org/guides/transportation/segments-and-connectors/) are a source candidate for stronger graph topology, not a current dependency.
