# Lessons from building Meridian (for the Mason Library)

Concrete, each from something that actually went wrong or right in this build.

1. **Ship one playable loop first, then widen.** The loop (fly, emergency, rescue, reputation, save) was playable and tested before any of the menus, weather, radio or map existed. Everything later was a module on top of a working core.
2. **Honest status table as the single source of truth.** `src/config/status.js` feeds both the in-game Status tab and the README. "Everything in one game" became live / partial / stub with a one-line reason each, instead of a claim that every old game was merged.
3. **Check geometry bakes for wrap-around.** Filling land polygons that cross the +-180 degree line painted a continent-wide stripe at 65-72 N. Fix: unwrap each ring's longitudes, paint the polygon at -360, 0 and +360, keep holes with their outer ring. Sanity-check a baked raster by counting the land fraction per row, not only by eye.
4. **After a "cosmetic" edit, look at the result.** An inline `//` comment placed mid-line in dense code silently commented out the ocean branch (oceans turned black). A one-line colour tweak needs a screenshot, same as any feature.
5. **Run the unit suite after config-only edits.** An apostrophe inside a single-quoted status string broke a whole test file; the suite caught it in two seconds, before the build did.
6. **Schedule the next frame before running this one, and guard it.** `requestAnimationFrame` after `step()` means one throw freezes the game with no message. `FrameGuard` survives isolated bad frames, tells the player, and stops with a Reload prompt after 20 in a row.
7. **Follow spawned things by id in tests.** A director that keeps spawning never reaches "none active"; the test waited for that and failed. Track the specific incident instead.
8. **Read the code before asserting on it.** Three of this session's failing checks were wrong tests (reading `state.t` when the clock lives in `clock.t`, guessing a UI property name, expecting an unclamped dt). Check the real field names first.
9. **Fuzz the save loader with wrong types, not only garbage.** 23 shapes (string where an array is expected, null sections, unknown ids, NaN, Infinity) all load to a valid state and are now a permanent test.
10. **Software GL is for correctness, not speed.** Use a `skipRender` flag for many-step simulations and render only the frames you want to look at; long render loops make swiftshader lose its context.
11. **Say what was not verified.** Audio was never listened to and frame rate was never measured on a real GPU; both are written in the README's Known limits instead of being implied.

### Underwater player view: one water column for the camera and movement

Water is not always at sea level. The game asks for a local water column (surface,
bed, type and optional current) rather than treating every negative world Y as
underwater. A mapped shoreline reduces available depth; holes remain dry. For
inland water the mapped outline and elevation are real inputs, but the channel
bed and flow speed are estimates for play, not surveyed depths or currents.
Ocean bathymetry uses the existing elevation source. Keep flood impacts tied
to the ocean, not to generic freshwater entry events.

Keep the near camera plane and collision clearance relative to the local
water column. In extremely shallow water the camera can remain below the
surface and above the bottom. A diver view reuses the normal camera button.
Keep optically clear water naturally lit; use the existing X-ray sensor for
short-range assistance in murk, night or deep water instead of making
every underwater scene bright. Particle, vegetation and rock counts are capped.

Wildlife uses habitat ranges plus water type and checks the local bed and
surface before it renders. Outside a reviewed range, leave identified
species out rather than guessing. The global map has wider coverage than the
species catalog. Records are simulated encounters, not live sightings.
Source references: [NOAA light in the ocean](https://origin.oceanexplorer.noaa.gov/ocean-fact/light-distributed/),
[ZSL tidal Thames fish](https://www.zsl.org/what-we-do/projects/fish-conservation-in-tidal-thames),
[Wisconsin DNR yellow perch](https://dnr.wisconsin.gov/topic/Fishing/species/yperch.html),
[NOAA Atlantic mackerel](https://www.fisheries.noaa.gov/species/atlantic-mackerel),
and [NOAA Pacific sardine](https://www.fisheries.noaa.gov/species/pacific-sardine).

Validate with `npm test` and `node tests/dive-view-e2e.mjs` using the desktop
and touch builds with external HTTP blocked. Retest ocean entry, wakes,
resurfacing and coastal surge after touching water-column physics.

### Depth from source grids, not a universal fictional lake floor

The offline depth pack uses NOAA ETOPO 2022, source bathymetry from NOAA's
Great Lakes Data Rescue Project, and selected coastal CUDEM slices. The world
ocean layer is resampled to 0.2°, with 1-arc-minute slices at the New York shelf,
California, Great Barrier Reef, and Mariana Trench. Keep the existing coast
data for resolved shorelines. The official ETOPO model combines measured and
interpolated relief; a cell is not a real-time sounding.

Great Lakes beds use NOAA's low-water grids, retaining the archived depth from
its reference surface. Lower and upper Hudson and lower Columbia slices use
NAVD88 elevations, and activate only in mapped river water. These river
depths use a fixed zero reference, not a tide, navigational clearance or a river
stage measured today. Baikal uses ETOPO with an approximately 456 m reference
water surface clipped to the Natural Earth lake mask. The current renderer keeps
the source depth beneath the game's mapped water surface, which may differ
from the survey's absolute vertical datum. Unsurveyed areas are still marked
as estimates. Never interpolate from dry or missing cells to invent coverage.

Primary sources: [NOAA ETOPO](https://www.ncei.noaa.gov/products/etopo-global-relief-model),
[NOAA Great Lakes Bathymetry](https://www.ncei.noaa.gov/products/great-lakes-bathymetry),
[NOAA Digital Coast CUDEM](https://coast.noaa.gov/htdata/raster2/elevation/NCEI_ninth_Topobathy_2014_8483/),
[Baikal context](https://pubs.usgs.gov/of/1993/0201/ofr1993201.pdf), and
[Natural Earth lakes](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-lakes/).
The generator and manifest preserve source checksums and grid resolution.
The smaller Claude build keeps regional data and the original offline world
terrain fallback; it excludes only the additional global NOAA ocean layer.

### Waterline and swimming presentation

Use one long-wave phase on both sides of the surface; only the real
water column controls flight and collision. Keep camera immersion,
fog, particle visibility and the sound mix as presentation signals,
with a short blend instead of tying them directly to the hero's depth
flag. A submerged first-person camera now stays at the player's eyes
as they break the surface; it blends back to the regular chase
distance when they climb away. The film and droplets drain on the way
out and never modify the physics or damage rules.

Low and high graphics share the dive effects. The lens tint, animated
waterline and droplets are a single blended screen quad with no
framebuffer copy or second world render. The underside uses animated
surface normals and a stylized refraction window, not a full fluid or
ray-tracing simulation. Underwater movement layers a kick, sculling,
torso pitch and cloth damping on top of the same avatar rig. The cape
collides with the seabed while submerged, not the dry ground plane.

Verification: exercise C / Space and touch Down / Up. Confirm
multiple intermediate frames at the waterline, a dry view after the
film drains, a moving swim pose, and retained inland/ocean/shore
behavior. Use `tests/water-transition-e2e.mjs` and the existing water,
coastal and dive-view checks.

### Living water and weather front

Treat near water as a small rendering window, not another global map.
Its tiled mask hides only the older terrain/water surface in wet cells;
the resolved bed, pebbles and fish are rendered behind the same moving
transparent water surface. Cells that meet land or touch water at
another elevation cannot join into a single sheet. Long swells use the
existing sea phases. Short wind waves, rain rings, shoal foam, and
broken caustic patterns are separate frequency bands. Keep the
bathymetry and physics waterline authoritative: ripple details are
presentation, not new depth data.

Weather integrates unmodified MIT AllWeatherJS air and storm-front
modules (pinned in src/vendor/allweather/README.md). The moving front
uses the current map position and wind bearing, runs 30 seconds,
delays thunder by distance, and then returns to Live or Simulated
weather. The same rain and wind feed rain streaks, water waves and
coastal effects. The live feed is unchanged. Three.js still has one
renderer and retains the existing mobile quality controls.

Try World map → Water Watch → Sandy shallows · Lake Michigan at noon.
At low altitude, look for the sand bed, caustics, pebbles, and yellow
perch. Try Open-ocean swell · Atlantic, then Menu → Options → Try a
storm front. The full weather demonstration is in the game, not an
iframe pointing to the external demo.

### Shorelife and shallow-wave behavior

Bake only the geometry forms you need from WeedsJS. The pinned build
selects cattails, sedges, common reeds, pondweed, bubble-tip anemone,
table coral and feather alga; the game decodes compact position,
normal, color and index buffers and pools instanced draws. Shore life
is procedural, not a mapped species survey. St. Clair Flats uses
shallow freshwater and a land/water boundary. This reef pass uses a
survey-derived bed in Great Barrier Reef waters. Baked geometry does
not import the upstream demo maps or its renderer.

Keep the root stable, bend the tip. Wind bends emergent stems,
water drift moves flexible reef organisms and underwater growth,
and table coral stays rigid. Separate site budgets let low-power
devices keep fewer plants without detaching the species from the bed.

The WateryJS integration runs finite-depth shoaling from a small
depth lookup rather than solving for every render pixel. The local
shader uses the upstream short shore-wave packets, Fresnel interface
and two-leg water-column lighting. These change coastal appearance;
they do not change Meridian's seafloor or flood logic. The upstream
glacier demonstration is not included.

Try World map → Water Watch → Reed beds · St. Clair Flats, or
Underwater Flight → Reef garden · shallow dive. Preserve creative
credits by shipping both MIT notices with the game. Upstream pins
and the mesh generator belong beside the derived geometry.

### Meridian: material-specific destruction (2026-12-21)
- Grow instanced trees and scrub only in mapped park/vegetation polygons, excluding roads, buildings,
  water, steep slopes and polygon holes. The plant locations are seeded scenery rather than individual surveyed trees.
- Preserve spring reactions under everyday contact and wind; bushes strip into small twigs/leaves, while
  woody trunks break, leave a stump and carry their crown over. Rigid debris uses the existing fixed-step
  box solver against sloped terrain and buildings rather than a cosmetic cloud.
- Keep a lightweight body on intact nearby cars; switch to distinct rigid parts once wrecked.
  Metal uses a deformed body mesh before failure, glass shatters and wheels/doors/hood/bumper/chassis
  separate with different inertia. Use delayed, bounded game pulses and distance falloff. Heat damage may
  trigger a stylized explosion; a hard collision does not have to become a fireball.
- Destruction Lab is a resettable empty-prop test. These are gameplay coefficients and simplified
  geometry, not real-world failure-time predictions. Breakable vegetation is localized to loaded map
  detail; effects reset on fast travel or world re-anchor. Smaller meshes and hard budgets protect mobile.

### Meridian: street-level visual audit (2026-12-21)
- At-grade road and close park/water geometry must follow the **drawn terrain triangles**, rather
  than sample an analytic height at the corners of a wide strip. Drop duplicate segments, keep
  one width and color through joins, and clip tile borders. Keep elevated bridge decks separate
  so the cure does not flatten bridges. Do not use a second broad map stripe under the road.
- Polygon holes survive tile-edge clipping if the original polygon is triangulated before clipping.
  Use the loaded terrain mesh for tree roots, wheels and pedestrian placement; offline foliage
  should not disappear on the assumption that an aerial photo exists.
- Procedural roofs must stay inside their source footprints. The inset for a concave roof requires
  a point visible from the entire footprint; otherwise keep the exact flat footprint.
- Check actual rendered frames at eye height and on a steep road, not just from orbit.
- The bridge-side screenshot still showed a floating strip without depth below the deck. Add a
  soffit and sparse representative supports below elevated road decks. Use mapped game bed depth
  where available for seating; these supports are scenery, not surveyed bridge engineering.

### Miami mobile waterfront
- A coarse land grid and streamed elevation disagreed around Biscayne Bay. Use the offline OpenStreetMap coastline mask there before trusting elevations; dense cities and islands can occupy the same coarse coastal cell as the sea.
- Keep sea polygon geometry level. River and lake surfaces still follow their local terrain. Keep bright aerial-image samples out of open-sea shading, and soften repeated ripples and extreme visual displacement without changing the flood or player-response simulation.
- Check the screenshots from street height and at 274 m, not just from the original New York checkpoint. Miami fixture: OpenStreetMap contributors (ODbL) via OpenFreeMap and AWS Terrarium elevation. The separate bake tool records the sources.

### Miami shoreline geometry and touch zoom
- A 25 m terrain triangle is not a coastline. In Miami, one shader-clipped sea surface follows the 1/8000-degree OpenStreetMap mask, handling Biscayne Bay, the causeways and Atlantic beachfront in the same viewport. Ordinary terrain and duplicate mapped sea geometry defer to it above water. Outside this patch, the normal global terrain still applies. Underwater rendering still uses the existing depth data.
- Adjacent ocean LODs use nearly the same sea height and exactly the same color model. Screen-space filtering removes high-frequency crests at grazing angles instead of letting them form stripes.
- Keep flight controls and HUD attached to the visible viewport even when a phone browser magnifies or pans. Preserve browser zoom; normalize input deltas for its scale. Verify via mobile browser page magnification, not just viewport width.

### Miami phone flight review
- Reproduce a report at its original altitude. A shore-level test will not reveal a rectangular colour seam seen from 8–20 km.
- Blend coverage transitions into ordinary water; never treat a detail rectangle as a coastline. Keep the same ocean pigment and damp patterns smaller than a screen pixel.
- A map line tagged `bridge` is not a measured deck. Near Miami, distinguish the low Venetian approach from the main MacArthur navigation span instead of making bridge height proportional to every clipped map fragment. References: [NOAA Coast Pilot 4, chapter 12](https://www.nauticalcharts.noaa.gov/publications/coast-pilot/files/cp4/CPB4_C12_WEB.pdf) and [Miami-Dade TPO waterborne transportation report](https://www.miamidadetpo.org/library/studies/mdtpo-feasibility-of-implementing-a-waterborne-transportation-network-in-mdc-final-report-2025-05.pdf). The game profiles are approximations, not surveys.
- In a playable touch HUD, disable native text selection and callouts only on the play surface and controls. Leave ordinary menu text and form inputs alone.

Expanded the baked OpenFreeMap ocean mask at zoom 11 from the Miami scene to the South Florida region for aerial flight; preserve the finer zoom-14 mask around Biscayne Bay. The outer transition is offshore at normal test altitudes.

### Road realism: routing, paint, and player support
- Do not promote visual crossings or metre-scale proximity to connections. Keep the wider snap only for compatible continuations at opposing tile edges.
- Treat a road label as a separate map feature: match its line and layer before displaying any real name.
- Reuse bridge profiles for traffic, rendering, and player driving. A height-and-direction check prevents a car underneath from teleporting onto the upper road.
- Add faded markings in the asphalt shader rather than creating additional strips of geometry. When a map does not supply lanes or surface, use class-appropriate game defaults and describe them as estimates.

### 3D street kit
- Six original meshes: cantilever street lamp, slatted bench, bike rack, lidded bin, planted concrete pot, and utility cabinet. Lamps have separate instanced lenses, with warm/neutral tints and a day/night fade; one batched at-night ground-spill pass, no point-light cost per pole.
- Road side, mapped width where available, implied urban context and actual terrain determine the placement. Stay out of traffic lanes, bridge decks, building footprints and water. Fixture positions are generated, not exact street inventories.
- Use one instanced batch per type plus lenses, hard-capped on phones. Shorter draw distance for small props and no street kit at high altitude or underwater. Cache the layout until its tile / elevation changes; first-party generated assets need no download.

### Map streaming under pressure
- Evict the old texture, material and bitmap together, even when a replacement is in flight. Reject callbacks that no longer own the chunk slot, including when a returning player reuses the same chunk key.
- Cap shared aerial decoding, draw and close tiles as they complete, and give roof photos a separate, small job budget. On phones use 512px roof photos and at most two active terrain paint jobs. This fixes observed resource-lifetime bugs; it does not identify the cause of a specific device crash without reproducing it.

### Authored Chicago rescue route
- Use a known real-world anchor and require a compatible mapped span. Use its rendered deck height for the rescue and landing rather than guessing from ground or water.
- Introduce a clear dispatch, approach at playable altitude, use real controls to get within arm's reach, then report the outcome through the existing rescue ledger and news.
- Keep the route opt-in, the incident fictional, and the standard global sandbox intact. Acceptance needs flight, land, hold-to-rescue and the resulting headline in a touch browser, not just direct calls to finish the mission.
- If a surface elevation sample traces a bridge superstructure, it must not set the water level. In mapped downtown Chicago River cells, the water mesh, flight immersion and terrain use one nominal regulated height, not live gauge data. Local geography: [Chicago Riverwalk](https://chicago.gov/city/en/sites/chicagoriverwalk/home/learn.html); water level context: [USACE Chicago waterway manual](https://water.usace.army.mil/cda/documents/wc/3364/OBrien%20WCM%202024_Redacted.pdf).

### One detailed bridge, not a blanket street-art system
- DuSable's two matching mapped upper carriageways anchor original steel trim, outside walkways, railings and lamps. Keep decor outside vehicle lanes and use the rendered walkway height for feet. No new map imagery or high-poly assets.
- Two reusable mesh batches for the landmark, with range/altitude visibility and explicit disposal on change of local frame. Don't switch on the former blanket storefront system to dress a single landmark.
- Architectural references: [Chicago Architecture Center](https://www.architecture.org/online-resources/buildings-of-chicago/michigan-avenue-bridge-dusable-bridge/) and [1918 rail and bridge drawings](https://www.chicagoloopbridges.com/bridges12/MS12/MICH12-3.html). These guide the game interpretation; it is not an engineering model or a surveyed replica.

### Downtown Chicago riverbank pass
- Add the missing DuSable elevation tile from AWS Terrain Tiles to the offline starter pack. The coarse fallback raised some sampled Riverwalk points by about 20 m; the detailed tile keeps them near the regulated river level.
- Base the small walkable shoreline treatment on the named OpenStreetMap Chicago Riverwalk path, not on street centerlines. One static draw for mixed stone paving, masonry, bollards and seating, with a matching foot surface. Leave traffic geometry alone and drop the mesh when changing frames.
- [City of Chicago Riverwalk history](https://chicago.gov/city/en/sites/chicagoriverwalk/home/site-history.html) is art direction, not a survey. Detail covers the DuSable approach only and does not claim exact paver or furniture locations.

### Local road conventions and names
- Paint is a visual approximation, not an inventory: yellow separates opposing traffic in [Brazil](https://www.gov.br/transportes/pt-br/assuntos/transito/noticias-senatran/perguntas-sobre-seguranca-de-transito), [Kenya](https://transport.go.ke/sites/default/files/2023-07/Part%205b%20-%20Road%20Markings.pdf), [the United States](https://mutcd.fhwa.dot.gov/pdfs/11th_Edition/mutcd11thedition.pdf) and [Canada (Ontario example)](https://www.ontario.ca/document/official-mto-drivers-handbook/pavement-markings); ordinary white center lines in the [UK](https://www.gov.uk/guidance/the-highway-code/road-markings), [NSW](https://standards.transport.nsw.gov.au/_entity/annotation/a533bf88-1032-7b27-89e2-19ce9c1d520f) and [New Zealand](https://www.nzta.govt.nz/assets/resources/traffic-control-devices-manual/docs/part-5-traffic-control-devices-for-use-between-intersections.pdf). UK, NSW and NZ visual dash modules are based on common examples, not all allowable patterns.
- Honor a mapped single lane or an unpaved surface by omitting the center stripe. Don't infer no-passing markings, parking restrictions, or exact traffic rules where the data does not supply them. Encode paint variation in the existing vertex attribute instead of adding meshes.
- Use mph while driving in the U.S. and UK, km/h in the other tested regions. Preserve the mapped local-script name and show the English alias alongside it only when the provider supplies a distinct alias.

### World coverage pass
- Every bundled zoom-14 street tile now includes both its zoom-12 ground and zoom-9 overview. The audit caught a missing pair for the lower Columbia River; source: [Mapzen Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/).
- A stalled map worker has a deadline. A dead one is removed, and valid embedded, hosted starter, or device-cached geometry can still render. Optional building enrichment gets a short time budget independent of the base map.
- Distinguish a mapped town, mapped natural area, streaming, and overview-only in the UI. Do not claim high-detail coverage or invent landmarks when a map tile is missing.

### Building rubble: bounded sampling without a frame crash
- A requested fragment count is a budget. Corner samples can clamp to the same position, and a tiny piece may not have space for that many distinct sites. Switch to whole-piece sampling after repeated misses, use only accepted sites for clipping, and keep existing debris if there is no usable cut.
- Verify the real game pipeline as well as the math. `tests/rubble-crash-e2e.mjs` uses mapped buildings in Bihar Colony, Karachi, at phone width. It lifts and throws one, forces a repeatable corner hit on its rubble, then checks 90 more game updates and a render. The unfixed build throws a TypeError from the shatter path; the fixed build continues. This is not a physical-iPhone test.

### Country labels are not town surveys
- Check one anchor per map entry before checking routes. Use higher-detail
  source shapes for small islands and enclaves, unwrap the date line before
  polygon tests, and distinguish offshore fallback from an actual match.
- An empty vector tile at an inland or coastal centroid does not prove a
  country lacks street data. Check an independently sourced inhabited
  point, then test its actual arrival and HUD in the game.
- Compact topology by packing the original quantized deltas, not by
  throwing away already sparse shoreline coordinates. Keep the single-file
  build under budget and test the bundled and streamed paths separately.

### A nearby region is not the right region
- Separate the country lookup from the state/province lookup. Once a country
  is known, a different country's lone polygon is not a valid fallback.
- Fix a single mislabeled island using a bounded, attributed island shape.
  Write canton and city as separate labels when their names match.
- If an overview sample misses an inhabited place, retest from a reliable
  town or station coordinate before declaring the map tile empty. Confirm
  the player can search for the place and read the actual street on the HUD.

### A destination should not wait on another continent
- Cancel old-frame worker requests, release the counters immediately, and
  reject old callbacks by generation. Preserve already completed geographic
  elevation/cache entries. Apply the same pattern to painted terrain and
  far-city jobs, not only near street geometry.
- Cache dense vector tiles in compressed form with a separate raw-size cap;
  decompress on read. Do not enlarge raw allocations or cache unbounded data.
- When detail source outages make a popular city unusable, place a verified
  starter tile beside the game's own hosted files. Test arrival while the
  third-party providers deliberately hang.
- A good shoreline mask alone cannot repair a corrupted elevation field.
  The Tórshavn comparison eliminated the cliffs only after replacing the
  local altitude samples with an independent real surface model; keep
  geographical source and artwork claims separate.

### Census-driven crowds without pretending to track people
- A national total is only a fallback growth factor, not a street census.
  Keep the global 2020 GHS-POP grid, sample WorldPop Global2's annual
  census-derived estimates in small local geographic cells, and prefer
  the more local estimate. Keep annual population estimates distinct from
  real-time pedestrian measurements.
- One bounded nine-cell API batch after settling, a bounded persistent
  cache, a request deadline and rate-limit backoff make this safe during
  map exploration. Only virtual game coordinates are submitted.
- Local resident density must constrain the **total** neighborhood
  crowd as well as per-street weights. A real rural town with a dense
  road graph should not fill to the desktop crowd cap. The first browser
  trial showed 480 pedestrians in Saguache; this prompted the aggregate
  density limit and immediate road graph invalidation on teleport.
- Increase the representation budget with measured frame headroom, not
  simply by raising the cap on every phone. Preserve the lighter startup
  mode and old baseline budget on weaker devices.

### More realistic vehicle activity from local population and mapped transport
- The initial non-US simulation filled to a device cap even in rural locations;
  fixed demand on every mapped drivable link using resident density, road class,
  lanes/surface and a time-of-day curve. Constrain the neighborhood total with
  density but allow intercity arterial flow. The vehicle CDF weights length and
  density, not number of vertices; skip overlapping spawns.
- Merge lane and surface metadata into the simulation (not merely road
  rendering). Use the same half-width formula, center single-lane one-way
  carriageways, and preserve local traffic side. Check following/yielding
  against same-level agents so a bridge does not stop traffic underneath.
- Great Britain's DfT open annual count-point data gives a source-specific
  override only near a matching numbered reference. A point must not stand in
  for an arbitrary nearby or parallel road. Retain official estimated versus
  counted distinction and do not describe annual flow as live sensor data.
- Test both busy and rural locations and night, change representation budgets
  only with measured frame headroom, and preserve a light-mode baseline.

### Civilian vehicle art, motion and contact
- Use a neutral trim material for glass, grille, plates and lamps: an instance
  paint multiplier should tint only the painted shell. Match the trim surface
  to the tapered shell, and offset front glass and fascia beyond the bevel;
  the first showroom render exposed a hidden windshield and lamps.
- [Three.js InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html):
  batch detail and update instance matrices/colours explicitly. A hub-centred
  wheel unit rotates from signed travelled distance divided by tire radius;
  steering applies only to front sockets. Use merged static far wheels and
  cap near detail, avoiding per-car light objects or unbounded geometry.
- The existing grip-limited bicycle model remains intact, with distinct
  approximate specifications and visible pitch/bank. A swept oriented
  rectangle test stops player cars tunneling into parked/traffic cars;
  reject vertical separation and transfer mass-dependent impulse only on
  closing motion. Keep superhero destruction/gameplay physics separate.
- Procedural engine, tire and collision audio uses a small, lazily unlocked
  Web Audio graph instead of one oscillator per traffic vehicle. Verify
  actual phone-width rendering, wheel matrices and local driving in-game;
  a controlled test collision is a game test, not physical crash modeling.

### Dec 22 visual streaming audit: terrain, roads, facade and foliage

- Observed a floating terrain/road strip in an offline Wales arrival. A partial same-detail city rebuild was discarded on the next frame after its dirty flag was cleared. Allow the existing rebuild to complete; prefer nearby stale terrain alongside new near chunks instead of waiting until the full horizon is built. Add a budget-by-budget regression to prevent recurrence.
- Coarse terrain rings overlap finer chunks during progressive streaming; large elevation differences can place a coarse polygon over streets. Mask coarse triangles inside continuous finer coverage, retaining one-cell overlap at unrefined borders. Update the existing index buffer only when the chunk inventory changes and leave the gameplay ground-height source unchanged.
- Road shader grain must read as fine asphalt, not large checker squares. Keep existing country marking codes and reduce coarse grain. Use restrained window tint variation within each facade. Both are procedural, not surveyed surface colors.
- Original foliage uses irregular layered crowns, small secondary clusters, vertex tint variation and overlapping conifer boughs. Keep the same instancing, plant sizes, sway, collision/destruction and mobile caps. No external meshes or services added.
- Sampled Chicago, Tokyo, London, Nairobi, Sao Paulo, Sydney and Saguache plus New York street/park/bridge views, Wales and three dive sites. This is representative visual QA, not proof of every town or photographic accuracy. Marked-road tests and real geography stay separate from art direction.

### Dec 22 worldwide visual atlas and on-demand global starter tiles

- Full audit: all 241 world map entries have a decoded Terrarium elevation raster and an in-boundary regional anchor; 233 source tiles with roads, 230 with building footprints; 217 local crops have both. Rendered all 241 plus 19 additional named settlement and rural samples, using the production City mesh builders and materials in an isolated local-tile renderer. 219 base street crops. This is not live gameplay or a claim of photographic accuracy.
- A cached hosted starter pair is now prepared for 260 coordinates. The data is OpenStreetMap via OpenFreeMap and AWS Terrain Tiles, not Google Maps. An optional build-time inventory validates vector/elevation data, reports absent source features, and allows missing-provider tiles to fall back to the unchanged live request path. Do **not** add global arrivals to the launch service-worker precache; visited areas retain the existing save/cache behavior.
- Reproduction: set MERIDIAN_WORLD_TILE_CACHE to a private local directory for the existing `tools/audit-world-coverage.mjs --tiles` audit. Stage world assets with `npm run build:web`; the global stage can read the same flat tile cache, or pull from the approved sources. To render the coverage atlas, bundle `tools/world-visual-harness.mjs` via esbuild to /tmp/world-visual-harness.js, then run CHROME=/path/to/chrome node tools/run-world-visual.mjs --available-only with MERIDIAN_WORLD_TILE_CACHE and MERIDIAN_AUDIT_SHOTS. It renders available pairs, reports absent data, and deliberately doesn't invent any road or building.
- Real photos: GO TOKYO official Marunouchi Naka-dori image (https://www.gotokyo.org/en/destinations/central-tokyo/tokyo-station-and-marunouchi/) shows mature trees on both sides. Add only along matching OSM name; measured locations and species are not surveyed. Photo candidates are source/reference material, never silently included as game assets. Kenya's highway-authority gallery https://kenha.co.ke/photo-gallery/ and 2022 infrastructure report support the elevated Nairobi Expressway. São Paulo's municipal 2025 photo report https://coleta.prefeitura.sp.gov.br/documents/d/sp_urbanismo/apres_5arosce_250813#page=22 and description https://prefeitura.sp.gov.br/web/comunicacao/w/noticias/129339 document paved tree-lined public space and a reflecting pool. Wales reference https://www.geograph.org.uk/photo/7829696 could not be downloaded. Wikimedia Commons photo-metadata calls encountered HTTP 429 and were stopped; do not retry with alternate identities or treat candidates as inspected photos.
- Praça da Sé actual game test reproduced the water-column surface sitting as much as 1.06 m below rendered terrain. Sample inland mapped water from the same drawn surface, and moderate tiny pond waves and reflections; the precise pond water surface now stays 0.19 m above the ground at all sampled points. Surveyed water depths and sea physics remain separate.
- Local hosted gameplay check with third-party providers blocked passed in Majuro, Koror, South Tarawa, Adamstown, Port-aux-Français, Nouméa, Monrovia and Cotonou. It verifies built-in starter data, not the full offline planet. General street-level art and four supplemental sparse crop cases still require investigation.

### Dec 22 sparse atlas closure
- For weak source coverage, choose a nearby *mapped road* with real building
  footprints and decoded elevation, then validate it in actual gameplay.
  Twelve reviewed arrivals now have hosted roads, terrain and buildings.
  Four former sparse locations were fixed; see docs/world-photo-audit.md
  and src/data/reviewed-world-arrivals.json for coordinates and provenance.
- Finer island shapes solve coarse-map mismatches, but high-resolution does not
  guarantee topology: quantization collapsed Vatican to a line. Use independently
  verified geometry, test actual points on both sides, and prioritize local
  detailed boundaries only where they contain the query. Retest all 241 entries.
- Preserve the original 3D engine and asset budget. District materials use
  existing shader attributes, no extra building geometry or copied photos.
  The visual reference is not a claim of exact facades. Host arrival tiles
  on demand; physical iPhone and individual streets remain separate QA.

### Dec 22 real building courtyards
- Never drop inner polygon rings when extruding real city maps. Use optional
  sparse ownership/count/coordinate arrays so legacy baked buildings keep
  working. Earcut triangulates the roof with holes; winding inner walls
  toward the courtyard is essential. Preserve the source building slot for
  selection, collapse, damage, and tile streaming.
- Collision, roof landing/raycast, interior floor geometry, net footprint
  area, and filtered building-detail budgets must use the same ring metadata.
  Clearing/unloading a tile must delete sparse per-slot data.
- Quantization and simplification can damage narrow courtyard walls: preserve
  the unsimplified exterior where practical, validate triangle area before
  admitting holes. Audit 367 cached source tiles: 8,282 courtyard rings,
  6,209 roof meshes verified, zero residual area mismatches. Four initial
  failures were resolved by the topology change.
- Actual photos help identify architecture; source geometry alone does not
  establish facade materials or ground-level access. Reuse the A/B visual
  harness and four in-game reviewed spots for future improvements.

### Dec 22 full building-attribute layer
- Check the actual provider payload, not only the advertised schema. Overture
  December PMTiles really carries roof shape/height/direction, roof and facade
  material/color, including in Vienna, Paris, Barcelona, Tokyo, Hong Kong,
  Nairobi, Sydney, São Paulo and Midtown. OpenMapTiles alone drops these tags.
- Preserve existing map topology, feature slots, traffic and destruction state.
  Match only geometrically compatible footprints with compatible vertical
  levels; reject conflicting ambiguous choices. Optional later data must
  enrich exact resident IDs and centroids rather than rebuild the city.
- Render roof geometry and collision from the same slope triangles; cap
  construction within the actual mapped footprint and tagged total height.
  Do not fill courtyards, invent unknown roof types or infer exact façades.
  Explicit tagged color beats local photographic palettes. Municipal photos
  guided bounded Paris/Barcelona palettes, not image texture copying.
- Avoid shipping the full Overture tiles. The compact identity/coordinate
  codec round-trips exact attributes and saves hundreds of kilobytes in the
  standalone HTML (tested under 16 MiB). Legacy NYC uses the stable baked
  footprint key and separate snapshot.

### Dec 22 recognizable landmarks and public wayfinding
- Never clear a radius around a landmark. Use overlap of actual model-part
  and source footprints with a vertical interval check. Triangulate both
  outlines (including concave outlines and courtyard holes) before clipping.
  For newly reviewed models additionally restrict replacement to identified
  source map feature IDs. Track record identity across slot reuse and restore
  source footprints on unload unless actually destroyed. Cancel stale
  landmark collapse callbacks on frame change; reseat on finer terrain.
- Nairobi KICC (105m), Bogotá Torre Colpatria (196m), and Montevideo Palacio
  Salvo (95m per city tourism) were modeled from mapped footprint rings and
  local public photos. Exact heights and mapped overlap tested, but façade
  ornaments and model shapes remain approximations. Batch repeated facade
  panel geometry in one mesh per part rather than one mesh per window.
- Read public names from the real POI layer; preserve local script and type.
  Use an on-demand same-site directory from hosted arrival tiles, filtered
  by public destination type, sharded by name prefix, capped and deduplicated.
  Do not claim complete global coverage, display commercial trademarks as
  simulated ads, or use private addresses. Avoid adding permanent HUD clutter.

### South African rural/urban coverage (Dec. 22)
- A sparse OSM building tile can have many mapped roads but almost no buildings. Never fill by guessing. Match and stream independently attributable Overture building footprints after base map arrival, with a separate same-site starter inventory for verified sparse regions.
- In six specific Winburg/Sandton tiles, 9,129 additional independent candidates were eligible before resident caps. Actual phone-width rendering picked 666 and 1,250 supplemental buildings at the two arrivals. Distinguish source counts from in-game resident counts.
- Verify the actual highway graph against terrain and local government sources, and street HUD on the playable ground; a valid city point does not verify a rural road seam. Six actual tiles connect the N1 to Winburg. Tests, sources and remaining photo differences belong in the geography and visual audit, not a blanket global accuracy claim.

### Local road markings
- Paint is part of a city's cultural fidelity. Use source-backed regional conventions without claiming exact street paint. South Africa distinguishes the yellow traffic-left edge from the white right edge; a one-way reverse geometry must swap sides, while major two-way roads use yellow outside edges.
- Pack shader categories and sub-fields so large real lane counts cannot carry into the neighboring paint family. Test both direction encodings and actual map tiles.
