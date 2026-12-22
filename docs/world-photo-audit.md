# World visual audit: photo reference and map coverage

Photo observation is separate from map verification. A reference can identify a material family and a street's character, but it does not prove the color, existence, dimensions, use, or age of every footprint. Use real styling on the geometry the game actually has. Distinguish **map coverage**, **photo reference**, **in-game render**, and **authored landmark** in release notes.

| District | Photo reference | Scope of this pass | Still missing / not certified |
| --- | --- | --- | --- |
| Apia, Beach Road near Mulivai | [UNDP: Dealing with flooding in the capital](https://www.undp.org/samoa/stories/dealing-flooding-capital), [Samoa Ministry of Works: Apia Waterfront](https://www.mwti.gov.ws/apia-waterfront/) | Light exterior surfaces and subdued metal-like roof colors for nearby mapped low-rises | Cathedral silhouette, clock tower, actual seawall geometry |
| Suva, southern Victoria Parade | [UN Pacific: Pacific Pioneers](https://pacific.un.org/en/296798-pacific-pioneers-how-fijian-cities-and-towns-are-shaping-a-sustainable-future), [Fiji government on Albert Park and Victoria Parade](https://www.pmoffice.gov.fj/hon-pms-speech-at-the-sydney-fiji-day-celebrations-26-10-19/) | Coastal civic-area off-whites and warm neutrals; localized to the park/hotel vicinity | Hotel arches, balconies, and exact roadside palms; not a hotel replica |
| Sidi Bouzid, central civic area | [Al Jazeera's Sidi Bouzid photo](https://www.aljazeera.net/encyclopedia/2014/11/20/سيدي-بوزيد), [Ncibi's city photograph](https://commons.wikimedia.org/wiki/File:Sidi_bouzid.jpg) | Pale plaster and warm mineral tones near center | Only one mapped footprint in the earlier sampled center tile; paint cannot fill missing buildings; check alternate open footprint data before modeling more |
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
