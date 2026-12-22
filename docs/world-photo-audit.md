# World visual audit: photo reference and map coverage

Photo observation is separate from map verification. A reference can identify a material family and a street's character, but it does not prove the color, existence, dimensions, use, or age of every footprint. Use real styling on the geometry the game actually has. Distinguish **map coverage**, **photo reference**, **in-game render**, and **authored landmark** in release notes.

| District | Photo reference | Scope of this pass | Still missing / not certified |
| --- | --- | --- | --- |
| Apia, Beach Road near Mulivai | [UNDP: Dealing with flooding in the capital](https://www.undp.org/samoa/stories/dealing-flooding-capital), [Samoa Ministry of Works: Apia Waterfront](https://www.mwti.gov.ws/apia-waterfront/) | Light exterior surfaces and subdued metal-like roof colors for nearby mapped low-rises | Cathedral silhouette, clock tower, actual seawall geometry |
| Suva, southern Victoria Parade | [UN Pacific: Pacific Pioneers](https://pacific.un.org/en/296798-pacific-pioneers-how-fijian-cities-and-towns-are-shaping-a-sustainable-future), [Fiji government on Albert Park and Victoria Parade](https://www.pmoffice.gov.fj/hon-pms-speech-at-the-sydney-fiji-day-celebrations-26-10-19/) | Coastal civic-area off-whites and warm neutrals; localized to the park/hotel vicinity | Hotel arches, balconies, and exact roadside palms; not a hotel replica |
| Sidi Bouzid, central civic area | [Al Jazeera's Sidi Bouzid photo](https://www.aljazeera.net/encyclopedia/2014/11/20/سيدي-بوزيد), [Ncibi's city photograph](https://commons.wikimedia.org/wiki/File:Sidi_bouzid.jpg) | Pale plaster and warm mineral tones near center | Photo models and frontage still missing; alternate data substantially improves the footprint count (below) |
| Iqaluit, central streets | [Nunatta Sunakkutaangit Museum exterior](https://www.voyageurtripper.com/things-to-do-in-iqaluit/), [Simon Sulyma's street photos](https://www.simonsulyma.com/2019/09/12-things-set-iqaluit-apart-p2.html) | Restrained off-whites and siding colors, painted metal roof palette | Actual foundation heights, ramps, stair access, and museum mesh; museum image not generalized to every block |
| Nuuk, Old Harbour | [Guide to Greenland: Nuuk Old Harbour photos](https://guidetogreenland.com/about-greenland/travel-information/the-ultimate-travel-guide-to-nuuk/) | Red, ochre, and cool painted siding tones with dark roof colors around the old harbour only | Modern Nuuk is not the old harbour; exact buildings and quay require separate work |
| Ushuaia, waterfront | [InterPatagonia's city tour photographs](https://www.interpatagonia.com/ushuaia/ushuaia-citytour.html) | Painted waterfront low-rises and blue, charcoal, and red roof colors | Exact marina, shops, signs, and the uphill city |
| Chamonix, town centre | [Explore Chamonix street photograph](https://www.explorechamonix.com/types-of-adventures/explore-chamonix) | Timber/plaster colors and darker roof tones near the town centre | Pedestrian paving, shutters, balconies, and continuity of storefronts |

No photos are shipped. Building footprints, heights, mesh topology, collision, and explicit map-tagged wall colors remain intact. Fallback colors are only artistic estimates. Profiles are scoped to district radii, not countries. The former Southern Hemisphere roof default used a latitude cutoff intended for the southern U.S.; that assumption is removed. This pass adds no meshes, textures, draw calls, or network dependencies.

## How to expand coverage safely

1. Pick weak or missing tiles from the global map coverage audit. Include a street, civic center, rural road or local transit stop, and waterfront/terrain where applicable. Record the location and reference link so the comparison can be repeated.
2. Check independent map data or official sources before adding missing geometry. Mark missing footprints as missing; a photo doesn't establish a building's georeferenced outline.
3. Use geographically limited material profiles for mapped low-rises; use individual meshes only for recognisable landmarks validated from multiple views and coordinates. Preserve mapped colors and geometry.
4. Recheck the same sightline in game plus road connectivity, nearby water/terrain joins, and phone rendering. Keep a difference list, not a blanket 'city verified' badge.

## Checked the footprint gap against a second source

Counts below are decoded, tile-owned, renderable polygons at the center of each
named district, not total buildings in the city, surveys, or counts of raw
vector records. One vector record can contain many separate polygons, so raw
layer feature counts from previous audits are not footprint counts.

| Center tile | Base OpenFreeMap | Base plus Overture 2026-12-16.0 |
| --- | ---: | ---: |
| Apia Beach Road | 1,216 | 1,216 |
| Suva Victoria Parade | 1,311 | 1,311 |
| Sidi Bouzid centre | 1,048 | 7,834 |
| Iqaluit Four Corners | 344 | 364 |
| Nuuk Old Harbour | 33 | 33 |
| Ushuaia waterfront | 822 | 1,514 |
| Chamonix centre | 1,247 | 1,277 |

This separate data check fetched the [Overture building theme](https://docs.overturemaps.org/guides/buildings/) and ran the game's existing footprint decoder. It did not change the shipped data or add offline packs. The trial fetches took approximately five to six seconds in this environment; that is longer than the 3.5-second optional enrichment budget. Preserve fast map arrival, and verify staged enrichment or budgeted local packs before making richer tiles part of the playable path. Most Sidi Bouzid heights are still inferred, including with enrichment.

## Staged building detail

Street geometry and the primary building block now become playable on their own.
Once the player's main tile is ready, Meridian can fetch a second set of outlines
for that tile and then adjacent tiles within 325 metres of the player. Extras use
their own geometry and collision block, so mapped roads, traffic, town names,
and the IDs of loaded base buildings do not change. Arrivals from a previous
town are discarded after a teleport. The World Map reports the number of
supplemental footprints actually installed, not the provider's potential count.

A phone selects up to 1,250 nearby extras per tile, with a 3,600-building
resident cap. Desktop limits are 3,000 and 10,000 respectively. There is also a
vertex cap and an exclusion at the player's exact position as the layer arrives.
Successfully fetched supplemental tiles may be cached on that device; world-wide
offline data is not included. These limits are not a promise of real-device frame
rate. Where the source has no footprints there is nothing to install. Neither
source reliably supplies building-by-building roof shape, front doors,
storefronts, or heights, so these still need estimating or local authoring.

## Local sources and reviewed arrivals

Choose **Reviewed spot** next to the normal World Map result for central Sidi
Bouzid, Iqaluit's Four Corners area, the Ushuaia waterfront, or central Chamonix.
Normal town travel still uses the town's own stored position. For the three
building-enrichment checks, the reviewed fly-in uses the same geographic tile
as the test. It does not promise the same building count on every device.
The [Canadian names authority](https://geonames.nrcan.gc.ca/search-place-names/unique?id=OATZG&wbdisable=true)
records ᐃᖃᓗᐃᑦ, and the [Tunisian municipal directory](https://opendata.interieur.gov.tn/ar/catalog/annuaire-des-municipalites)
records سيدي بوزيد. Both can be searched offline. [Chamonix's municipality](https://www.chamonix.fr/points-interets/mairie-de-chamonix-mont-blanc/)
provides the Church Square reference. The existing rural packs supply town
points for Saguache, Llanidloes, and Murchison in the offline search index.

Murchison also uses actual roof outlines from **Toitū Te Whenua Land Information
New Zealand**, [NZ Building Outlines](https://data.linz.govt.nz/layer/101290-nz-building-outlines/),
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). This is an attributed
subset of the public [LINZ boundary query service](https://services.arcgis.com/xdsHIIxuCWByZiCB/arcgis/rest/services/LINZ_NZ_Building_Outlines/FeatureServer/0).
Query envelope: 172.312, -41.816, 172.342, -41.795; EPSG:4326; 2026-12-22 fetch.
The offline copy contains 678 outline records (converted to tile-keyed vertex
deltas with 7 decimal places). Across the four bundled street tiles, the
decoder adds 56 outlines after rejecting overlaps with existing mapped
buildings, duplicate/overlapping roof bounds, and very small polygons.
Existing map features are retained. LINZ gives roof perimeters, not building
heights, textures, doors or actual roof framing. The associated aerial capture
predates the fetch; this is not a live building survey.

## Town discovery and continuity

- The hosted World Map keeps the offline gazetteer as its instant first result,
  and queries a larger [GeoNames cities500](https://www.geonames.org/export/)
  snapshot built into same-site static name files. No public autocomplete API,
  keys, or full startup download. The local-script aliases and reviewed spots
  keep priority. Add a region or country to disambiguate a name.
- The source extract and administrative names are GeoNames, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/),
  filtered to active populated places, with lat/lon and region names retained.
  This fixes discovery, not survey accuracy. It omits some villages and does
  not make a name result into proof of mapped buildings or roads.
- Save current area now separately pins supplemental building tiles already
  loaded from the map provider, without using the road/elevation allowance.
  Unseen building tiles are not downloaded or counted by this option.
- If new road tiles join a city without changing its coordinate frame,
  ambient vehicles stay on exact matching road segments with their IDs and
  speeds. Parallel roads, raised decks, and wrong-way traffic are not used
  as substitutes. This is not a fix for a genuinely missing road in source maps.

## Sparse-arrival closure and island boundaries, 2026-12-22

Twelve named stops were reselected from actual mapped road geometry, with
building footprints counted within 400 m. This fixes four previously sparse
supplemental scenes: Nuuk, Moroni, Avarua and McMurdo Station. Eight more
reviewed spots: Cockburn Town, Mata-Utu, Saint-Pierre, Yaren, Hong Kong,
Macau, Manama, Bridgetown. The local search and hosted arrival inventory
use the same coordinates; old atlas views are not presented as updated.
Each tested location had decoded streets, buildings, terrain and dry land
with outside map services blocked. The current tile inventory is 272
arrival entries, not all towns or guaranteed detailed offline access.

Photo references actually inspected (not copied into the game):
[Nuuk](https://visitgreenland.com/destinations/nuuk/),
[Punanga Nui Market](https://www.ciic.gov.ck/asset-management/punanganui-market/),
[Moroni Old Friday Mosque](https://www.islamicarchitecturalheritage.com/listings/old-friday-mosque-of-vendredi),
[Cockburn Town](https://www.visittci.com/grand-turk/cockburn-town),
[Saint-Pierre](https://en.spm-tourisme.fr/explore-en/our-exceptional-islands/saint-pierre-the-port-island/).
[NSF McMurdo](https://www.nsf.gov/od/opp/ail/mcmurdo-station) establishes
station location. Photo-informed procedural timber, stucco, corrugated roof
and stone material hints are limited to specified local districts. No
architectural replica or photo licensing is implied.

The coarse country map misclassified small islands and territories. Use
bounded public-domain Natural Earth 1:10m polygons where available, encoded
as coordinate deltas at microdegree precision (world-atlas source). Its
quantized Vatican shape collapsed to a line, so use the 2017 Vatican
ADM0 [geoBoundaries open geometry](https://www.geoboundaries.org/api/current/gbOpen/VAT/ADM0/)
(public-domain source per metadata), and the official Rome tourism
[St Peter's Square](https://turismoroma.it/en/node/1518) coordinates.
The old Vatican and Macau points actually fell outside their boundaries;
correct both and regression-test that adjacent Italy and China remain
correct. A fresh 241-entry geographic audit found all 241 region matches.
Borders remain generalized rather than cadastral or political claims.

## Courtyard topology (Dec. 22)
A visual gap across the globe came from building decoding, not absent data:
OpenMapTiles already contains interior rings for courtyards, but the engine
discarded them. In a sample of 367 cached source tiles, 212 contained accepted
mapped courtyard geometry. 6,209 buildings carry 8,282 interior rings;
all 6,209 roof meshes now agree with their mapped net footprint area within the
audit tolerance (1.5% or 0.75 m²). The first pass found four malformed roof
meshes; preserving the original courtyard exterior vertices and checking
triangulation deviation fixed all four. This is source geometry, not a claim
of surveyed heights, exact windows, or accessible real-world entrances.

A/B renders at Vienna Rathaus, the Louvre district of Paris, central
Budapest, and Barcelona use identical real map tiles, terrain and cameras.
The Vienna City Hall mapped main court is about 2,676 m²; the
[official Vienna tourism City Hall reference](https://www.wien.info/en/see-do/sights-from-a-to-z/city-hall-343230)
describes a 2,804 m² arcaded courtyard. Its colonnade photo was inspected
as a reference only, not copied into the game. Difference reflects generalized
footprint boundaries, not an exact architectural survey. The city hall still
needs its actual towers, facades and arcade detailing.

New World Map reviewed spots are available for these four cities; the
ordinary city arrival remains unchanged. Building collision and roof
raycasts preserve the courtyard opening. Interior floors use the same
holes. Destruction still collapses the entire building as one object.
The baked legacy NYC city pack has no courtyard metadata; the new pipeline
applies to streamed OpenStreetMap/OpenFreeMap and supplemental Overture
building polygons, including the new on-demand hosted starter tiles.

## Actual mapped roof shapes and façade attributes (Dec. 22)
OpenMapTiles' building layer exports height, minimum height, colour and
hide_3d, but not the full source architecture tags. The
[Overture buildings schema](https://docs.overturemaps.org/schema/reference/buildings/building/)
contains roof shape, height, orientation, direction, colour and material,
plus façade colour/material. The actual December 16, 2026 PMTiles release
was inspected in ten tiles: Vienna, Paris, Barcelona, western Tokyo,
Marunouchi, Nairobi, Sydney, São Paulo, Midtown Manhattan and Hong Kong.
The source records were present, not hypothetical.

Metadata is admitted only when the footprint bounds overlap at least 82%,
polygon area ratio is at least 84%, minimum-height and known height are
compatible; ambiguous equally scored conflicting matches are rejected.
Eight attributes are stored in a compact, losslessly delta-coded snapshot
with the old OSM tile feature ID and rounded centroid as the lookup key.
New map tiles can also retrieve and match Overture metadata live. A delayed
optional result updates the existing slot, not the traffic/terrain graph or
destroyed building state. Midtown's legacy offline pack is independently
matched by stable original footprint key; it retains every original height.

Audit of actual decoded geometry: 52,007 mapped building footprints across ten sampled tiles; 3,569 streamed footprints accepted mapped metadata,
566 supported sloped roof plans triangulated and checked with zero residual
mesh/ray-height discrepancies. The offline Midtown tile additionally contains
1,873 source-matched baked records (an alternative source, not additional
worldwide unique buildings). Supported simple roof types: flat, gabled,
hipped, pyramidal, skillion where direction is known, mansard, gambrel,
round and convex dome. Complex outlines, unsupported types and courtyards
are retained conservatively rather than projecting a false roof across them.
Roof slopes use the same triangles for exterior geometry, roof height,
landing and raycast collision. Untagged roof height remains an estimate.
Mapped façade and roof hex colors are converted from sRGB to linear vertex
color; explicit colors take precedence over procedural material fallbacks.

Two municipal photo documents were actually inspected:
- [Paris panoramic rooftops, page 66](https://cdn.paris.fr/paris/2022/06/14/b38f5edb48890d5be1baf26b63077ded.pdf#page=66):
  slate/zinc-blue-grey roofs, pale stone facades and dormers.
- [Barcelona tourism management, page 12](https://ajuntament.barcelona.cat/turisme/sites/default/files/2025-12/Mesura%20de%20Govern%20per%20la%20Gesti%C3%B3%20Tur%C3%ADstica%202024-2027_compressed.pdf#page=12):
  terracotta roof colors, pale walls and chamfered blocks.
  The bounded historic-central Paris and Eixample-edge material palettes
  only fill untagged colors. Not every block has been photo-matched, and
  neither photograph is reproduced in the game.

Source attribution: © OpenStreetMap contributors (ODbL 1.0), via OpenFreeMap
and Overture Maps Foundation December 16, 2026 release. Compact snapshots
architecture-spots.js and architecture-nyc.js are derived database extracts
of those source architectural attributes and remain ODbL 1.0; the game's
original rendering and collision code remains under its existing license.
See https://www.openstreetmap.org/copyright and
https://docs.overturemaps.org/attribution/ . The generator consumes the
downloaded tiles separately; raw multi-megabyte Overture tiles are not embedded.

## Recognizable public destinations and landmark replacement (Dec. 22)

Landmarks previously hid mapped buildings in a wide circular radius, even
if a building had no overlap with the monument. Replace only source polygons
that overlap the actual model geometry by at least 65% and overlap its
vertical interval. Clip the triangulated real footprint (including its
courtyards) against triangulated model parts; both concave and convex shapes
are covered. Do not suppress another landmark. Track the resident tile
record, not just a reusable slot; restore hidden mapped buildings when the
replacement leaves and prevent stale delayed collapse callbacks after fast
travel. Re-seat landmarks when finer elevation changes their ground.
Map objects destroyed by gameplay are not revived by this process.

Three original new landmark models use the exact OpenFreeMap/OSM footprints
and named points in the pinned 20 December 2026 vector snapshot:
- Nairobi KICC: [official KICC venue photo](https://kicc.co.ke/) and
  [Kenya Nairobi Railway City planning report, table on page 267](https://eru.ecitizen.go.ke/assets/bomayangu/Railway_City_FINAL_REPORT_LPLUDP_10222020-1Optimized.pdf#page=267).
  The 105 m cylindrical tower and projecting cap use their measured source
  rings; conical amphitheatre roof is separate; podium retains its actual
  map footprint. Source IDs 1234149282, 13962709122, 1234149302.
- Bogotá Torre Colpatria: [official Bogotá tourism height](https://visitbogota.co/en/what-to-do-in-bogota/culture/colpatria-tower)
  (196 m), [official city photo](https://visitbogota.co/es/banco-de-imagenes/torre-colpatria-ricardo).
  A narrow 196 m tower with vertically aligned dark glass and lighter ribs;
  stacked destructible sections use the source footprint. IDs 7673527392,
  5388367620 and 11752486942 (overlapping map body representations and cap).
- Montevideo Palacio Salvo: [municipal tourism photo and height](https://www.descubrimontevideo.uy/palacio-salvo).
  Official source lists 95 m; source map's small upper part lists 105 m,
  which is not asserted as the current architectural height. Use 95 m with
  a stepped stone crown, panelled facade and approximate decorative tiers.
  IDs 160994320, 4632970402 and 4632970412; nearby other polygons sharing
  an ID do not get suppressed unless they overlap the model itself.

The photos were individually inspected and used only as references. The
new models are original procedural, approximate landmarks, not imported
licensed architecture scans or photographic copies; decorative relief is
not an exact survey. The three browser tests with outside providers blocked
confirmed the official modeled heights, three identified source footprints
replaced per model, nearby unrelated buildings left alive (20 Nairobi,
29 Bogotá, 25 Montevideo within 120 m), solid collision and no guard errors.
All 67 current modeled landmarks are searchable by name or country in
the existing World Map, with a viewing approach rather than an external link.

Public wayfinding: decode the real OpenMapTiles POI layer for public
transit, museums, landmarks, parks, libraries, cultural and civic locations.
Retain native and available English names and exact point coordinates.
Do not invent private addresses or brand signs. Bound local output to 240
per tile and 12 per 200m cell, expose nearby results in the existing World Map
rather than cluttering the play HUD. The hosted build indexes these sampled
arrival tiles in 64 name-prefix shards, loaded only when searching; no launch
precache, key or external service. The global directory is a sampled-area
index, not the world's complete POI inventory. Native-name search and remote
Mirador Torre Colpatria search were verified. The legacy offline Manhattan
pack includes a small independent local POI extract from two source tiles.

Attribution: © OpenStreetMap contributors, via OpenFreeMap (ODbL 1.0).
Source footprint and named point extracts in
src/data/local/landmark-source-footprints.json and nyc-public-places.json
and the generated public-places-v1 index retain ODbL 1.0; original model
and simulation code retain the repository's existing license.
https://www.openstreetmap.org/copyright

## Dec. 22 South Africa follow-up

Inspected the [Gauteng Film Commission photograph of Maude Street (2009, p. 21)](https://gautengfilm.org.za/documents/AnnualReports/AnnualReport2009.pdf#page=21) and the [Eerste Pastorie heritage photograph in Winburg (2017, p. 1)](https://www.theheritageportal.co.za/files/notice%20attachments/Eerste%20Pastorie%20Brochure%202017.pdf#page=1). The former shows a landscaped, mixed brick/glass business district; the latter shows a particular historic sandstone building with a corrugated pitched roof, not every house in the town. These photographs are source references only, not bundled assets; their dates preclude treating them as current building surveys.

The main verified local improvement is actual source footprint coverage: in the six sampled Overture source tiles, base and eligible supplementary footprints respectively:
Winburg central 15 + 669; south 1 + 1,797; southwest 0 + 3,995; northwest 0 + 171; Sandton central 355 + 1,390; east 299 + 1,107. The engine loads a bounded nearby selection rather than every candidate at once. Winburg and Sandton phone-width renders still have generic elevations/roof shapes and lack much of the greenery, commercial street frontage and historic architecture visible in the references. Record that visual gap; do not label these districts photo-accurate. The source geometry preserves the actual street footprint pattern rather than inserting invented placeholder blocks.
