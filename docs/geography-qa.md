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
