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
