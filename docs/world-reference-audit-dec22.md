# Meridian global visual and source re-audit — 2026-12-22

The goal is accurate, playable world geography and local character, not a
blanket claim of photographic reproduction. This pass covers one
representative point per each of **241 country/territory entries**.

## Scope and verified results
- Re-fetched OpenFreeMap planet snapshot `20261220_080001_pt` (OpenStreetMap,
  ODbL) and AWS Terrarium elevation. All 241 representative tile pairs decoded;
  all 241 country/territory matches and terrain tiles checked. Ran the game's
  Three.js geometry rendering harness in a phone-sized browser: 241 overview
  renders, with street views where a nearby road is available; zero browser or
  shader errors. This is a geometry-only rendering harness, not 241 complete
  production playthroughs. It uses a clipped local tile, so its visible edges
  and distant missing scenery are not findings about the entire live world.
- Retrieved 241 article-reference records in batches through the MediaWiki API.
  205 candidate photos have free-license metadata and a nearby geotag or local
  article association. These are not all verified street-level photographs.
  Opened 32 photos and compared them with representative local renders.
  Reference camera directions and game camera directions are not always the
  same; the side-by-side sheets are diagnostic, not photo-matched surveys.
  For 36 samples no suitable free-license photo was verified. Location search
  started returning "too busy"; stopped the supplemental search, retaining
  partial evidence instead of stressing the service.
- The World Map has an optional **World reference audit** section. A static
  source snapshot shows each sample, decoded map counts, reference scope,
  and attribution; visit the sample or explicitly request an in-game photo
  thumbnail. No photos are shipped or automatically requested by the game.
  Unknown/unreviewed results are marked. Links are limited to Wikimedia and
  appropriate licence hosts; no arbitrary markup.
- Preserved prior map tile entries as additional coverage samples when their
  original coordinates were not the corrected urban destination.

## Corrected town arrivals
The original city-markers used the baked city pack rather than the corrections
used by place search. Apply the same city corrections to both. The named
centres below were independently checked against open geographic references
and decoded road/footprint data. All nine after renders passed.

| Town | Source | Old local road sections / footprints | New local road sections / footprints |
| --- | --- | ---: | ---: |
| Moroni, Comoros | previously verified Old Town waterfront | 0 / 0 | 334 / 998 |
| Avarua, Cook Islands | previously verified Punanga Nui Market and Marine Drive | see corrected previous sample | 128 / 106 |
| Willemstad, Curaçao | [UNESCO historic area](https://whc.unesco.org/en/list/819/maps) | 30 / 0 | 706 / 510 |
| Buchanan, Liberia | [GeoNames place](https://www.geonames.org/2278158/buchanan.html) | 0 / 0 | 252 / 788 |
| Qaanaaq, Greenland | [Municipality town plan](https://kommuneplania.avannaata.gl/en/towns-and-settlements/qaanaaq/), [Getty place record](https://www.getty.edu/research/vocabularies/tgn/7024610) | 3 / 0 | 341 / 164 |
| Malé, Maldives | [UNGEGN city record](https://ungegn.un.org/dashboard/cities/details?id=105) | 33 / 11 | 345 / 117 |
| Kingstown, St Vincent and the Grenadines | reviewed local arrival / OSM Nelson Mandela Highway | 0 / 0 | 299 / 368 |
| Stanley, Falkland Islands | [Official town map](https://www.falklandislands.com/stanley-interactive-map), [GeoNames](https://www.geonames.org/3426691/stanley.html) | 9 / 2 | 175 / 264 |
| Alofi, Niue | [Official visitor centre](https://www.niueisland.com/contact), [GeoNames](https://www.geonames.org/4036284/alofi.html) | 6 / 3 | 180 / 134 |

The count is clipped renderable geometry in the tested vicinity, not unique
named roads, official road lengths or complete town inventories. Remote
uninhabited sites still have no roads; a sparse Bir Lehlou tile needs further
local data rather than invented geometry.

## New localized materials
Nine camera-geotagged photos were inspected; the following geographically
bounded fallback art direction changes otherwise untagged low buildings only.
Source-tagged colours, heights, roof shape, road data and collision remain.

- [Sana'a](https://commons.wikimedia.org/wiki/File:Sana%27a_(2286825748).jpg): warm masonry, cream/sandy roof tones.
- [São Tomé](https://commons.wikimedia.org/wiki/File:2012SaoTome-8_(8042889363).jpg): soft plaster pastels, weathered grey/red roofs.
- [Alofi](https://commons.wikimedia.org/wiki/File:Alofi_Visitor_Information_Centre.jpg): light timber and muted corrugated roof palette.
- [Brikama](https://commons.wikimedia.org/wiki/File:Brikama_Nyambai_Road.jpg): earthy low-rise storefronts and muted roof tones.
- [Bogotá Candelaria](https://commons.wikimedia.org/wiki/File:Bogota,_Colombia_(36668708290).jpg): cream plaster, warm roof tones.
- [Havana Malecón](https://commons.wikimedia.org/wiki/File:DJI_0197_crp_wiki.jpg): pale coastal masonry and subdued roof tones.
- [Tórshavn Tinganes](https://commons.wikimedia.org/wiki/File:Is03002-Torshavn.jpg): red/dark timber and grass/grey roof colours.
- [Tallinn old town](https://commons.wikimedia.org/wiki/File:Raekoja_plats_at_night.jpg): pale plaster and warm roof colours.
- [Nicosia old town](https://commons.wikimedia.org/wiki/File:Nicosia_01-2017_img20_View_from_Shacolas_Tower.jpg): light stone and dusty red tile tones.

The camera points establish local references, not exact property attributes.
No photographs are copied; stylized building materials remain an approximation.
The reference register provides individual photographer and licence metadata.
The region overlays are bounded to 300–420m, and no extra mesh or draw call
is introduced by these palettes.

## Source workflow
[MediaWiki API etiquette](https://www.mediawiki.org/wiki/API:Etiquette),
[Wikimedia Commons location search](https://commons.wikimedia.org/wiki/Commons:Search_by_location),
[Overture building schema](https://docs.overturemaps.org/schema/reference/buildings/building/),
[OpenFreeMap](https://openfreemap.org/).
Wikipedia article metadata was requested in batches of 30, with coordinates
and lead free image candidates; Commons file metadata fetched in batches of
20, then a bounded serial geosearch for remaining gaps. A city article's
image is contextual unless its camera point is matched. Candidate photos
are licensed individually and not asserted to represent every building.

Full CSV/JSON, before/after geometry comparisons and source logs preserved
in Mason Library. Future work needs larger authoritative local extracts,
cross-source road comparisons, verified actual street crosswalks, building
facades and distinct local traffic. Do not repeat claims of complete Earth
coverage or physical iPhone tests.

## Release checks
- 491 automated tests passed; focused reference/index/local-place/material
  tests passed. Nine material A/B renders were inspected (same geometry and
  camera, generic versus photo-informed palette); differences are modest in
  sparse source areas, especially Sana'a, where missing outlines remain a
  geometry gap. Do not mistake colour changes for rebuilt architecture.
- Local hosted browser at 390×844: World Map audit search, explicit visit and
  arrival after streamed starter detail passed at Willemstad (941 road
  polylines, 2,500 base footprints), Malé (473, 792), Qaanaaq (65, 177).
  No photo requested until explicit tap; source remains available if image
  loading fails. No page errors. Local fixture data audit retained 81,980 of
  81,980 supported road features over 296 cached tiles; local fixture omitted
  some existing optional arrival tiles unavailable in the cache. Production
  CI fetches source data independently. No physical iPhone test.
