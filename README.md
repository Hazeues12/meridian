# Meridian

A browser game: an original flying hero over the real Earth. Online, real buildings, roads, water and terrain stream in wherever you fly, in every US state and beyond; New York is also built in, so it works offline.
One world, one save file, one clock. Ideas from the earlier games (Forge of War, Neo Soul City, Pax Historia) plug in as system modules,
and the table below says honestly which parts are fully playable and which are smaller versions or not connected.

The hero is original. Superman, his symbol, Metropolis and the Daily Planet belong to DC, so none of them are used.
Edit `src/config/hero.js` to rename the hero or change the look.

## Play

Two builds:

- **Web (`npm run build:web` → `dist/web/`)**: for GitHub Pages or any static host. A 0.8 MB page plus a 2.8 MB world map; New York's 5.8 MB downloads in the background. Streams real map data everywhere, so it needs an internet connection.
- **Single file (`npm run build` → `dist/meridian.html`)**: about 12 MB, runs from disk and inside the Claude app. Pages opened from disk can still stream when online, but the Claude app blocks outside downloads, so there the bundled New York and downtown Chicago/Los Angeles tiles are available; other areas lack detailed buildings.

Both need WebGL; a browser without it shows a message instead of a blank page. On a phone or tablet, on-screen touch controls appear automatically (add `?touch=1` or `?touch=0` to the address to force them on or off).

Fly over Manhattan. Emergencies find you: follow the objective card and the red beacon. Fires are put out with freeze breath (right mouse),
collapsing buildings are braced by holding E, drones and rogue machines are stopped with heat vision (left mouse), and people are rescued by hovering close and holding E.
Leave a fire alone and the building eventually comes down. How people in each district feel about you is saved.

| Key | Action |
|---|---|
| Arrow keys | Up / Down: forward and back · Left / Right: turn |
| W A S D | Forward, back, and slide sideways |
| Mouse | Look and steer (click the game to capture the mouse); without it the camera settles behind you |
| Space / C | Up / down (jump on foot) |
| Shift | Boost one speed tier |
| R / G or wheel | Speed tier up / down (1-5 sets it) |
| F | Fly / walk |
| B | Brake |
| Left mouse | Heat vision |
| Right mouse | Freeze breath (puts out fires) |
| Q | Grab a car or machine, press again to throw |
| E | Get into the nearest car / get out. At an emergency, hold E to rescue. |
| E (hold) | Rescue people / brace a failing building |
| X | X-ray: see-through hole in nearby walls |
| V | Super-hearing: find far-off emergencies |
| M | World map: quick travel to all 50 states and 919 world cities |
| T | Radio station |
| N | Mute |
| U | Hide or show the HUD |
| Z | Camera distance |
| Tab | Menu |
| H | Help |
| Tab → Options | Invert vertical look (off by default), look speed, turn speed |
| Tab → Options → Keys | Move any action to another key; larger text; copy, paste, save or load a save file to play on another device |

These are the Paragon's controls. Every key above can be changed in Options.

## Hero types

You create your hero at the start (and can change it from Options). Each type moves, fights, saves people and recharges in its own way, and has its own skill tree (Menu → Skills) that you unlock with experience and practice. A short guided first outing teaches each one.

| Type | Moves | Left mouse | Right mouse | Shift | Energy from | Space |
|---|---|---|---|---|---|---|
| Paragon | Flies | Heat vision | Freeze breath | Boost | Sunlight | Flies up |
| Velocity | Runs up to Mach 3, on water and up walls | Lightning punches | Whirlwind | Bullet time | Momentum (running) | Cannot |
| Tidecaller | Swims fast, leaps on land | Water jet | Wave | Surge | Water | Cannot |
| Weaver | Climbs, swings | Web shot | Web net | Swing | Web fluid | Cannot |
| Colossus | Giant leaps | Smash | Thunderclap | Super leap | Rage | Cannot |
| Arcanist | Levitates | Homing bolt | Ward dome | Portal (2 km) | Mana (meditating) | Portal |
| Blink | Teleports | Blink / blink-strike | Snatch, or jump a threat away | Tap: 3 km jump · hold: jump anywhere | Stamina | Blinks to orbit |
| Kinetic | Levitates | Force push | Stasis bubble | Boost | Focus (holding still) | Rises in a force bubble |
| Pyre | Flame flight | Fireballs | Absorb fire | Boost | Heat (sun, fire) | Burns up like a rocket |
| Bastion | Armoured suit flight | Pulse cannon (hold) | Homing micro-missiles | Boost | Battery (land and stand still) | Seals the suit and flies up |
| Fulcrum | Falls in any direction | Gravity well | Lift field (hold) | Crush down from the air | Pull (solid ground) | Falls upward |
| Rime | Skates on ice, across water | Ice shards | Frost wave | Ice ramp and glide | Chill (water, cold, night) | Cannot |
| Arclight | Leaps | Chain lightning | Electromagnetic pulse | Bolt dash (400 m) | Charge (storms, dense city) | Cannot |
| Kaida | Aura flight | Spirit shots (hold) | Spirit wave (hold to charge, let go) | Instant step (60 m) | Spirit (stand still) | Flies up in her aura |
| Wildform | Changes form: cheetah runs, hawk flies, bear leaps | Claws | Roar | Change form | Wild (parks, open country) | Cannot |
| Veil | Leaps; phased, floats through walls | Phase strike | Sleep touch | Phase on/off | Focus (solid and still) | Cannot |
| Nightjar | Leaps, glides on the cape | Strike combo | Smoke bomb | Grapple and zip | Gadgets (still on a rooftop) | Cannot |
| Verdant | Leaps, rides vines up | Thorn volley | Roots | Vine lift (hold) | Growth (sunlight) | Cannot |
| Umbra | Runs | Shadow tendrils | Darkness dome | Shadow step (250 m) | Shade (night) | Cannot |
| Echo | Leaps | Sonic blast | Echolocation (faster rescues) | Boom jump | Resonance (noisy city) | Cannot |
| Minim | Leaps | Sting darts | Grow into a giant (hold) | Shrink on/off | Particles (always, faster small) | Cannot |

Phones show each hero's own buttons.

## Missions and villains

Ten original villains each have a home city and a story mission there (Menu → Missions): meet a contact at a real landmark, find three traces the villain left nearby (a gold beacon and the arrow guide you), then stop them. Boss fights have three phases: at two thirds health the villain calls helpers that shield it until you break them; at one third it gets faster and desperate, with short openings where it stops and takes double damage. Mire breeds sludge crawlers that go for people, Halcyon drags satellites down onto the city (shoot them down), Basalt walks from tower to tower smashing them, and Vesper hides behind portals you must close first.

## Space

Every planet, the Moon and the 20 major moons are where they really are today. Moon orbits come from JPL Horizons (baked into the game, accurate to a fraction of a degree for years); planets and moons spin by the IAU constants, and moons keep one face to their planet. Maps are real: Solar System Scope (CC BY 4.0) for the planets, the Moon and Saturn's rings; USGS Astrogeology mosaics from NASA missions (public domain) for the moons, Pluto and Charon. Mimas comes from Cassini's global map, and Deimos and the five big moons of Uranus from Viking and Voyager 2 maps by Caltech/JPL/USGS. Parts no spacecraft photographed (Pluto's and Charon's far sides, much of Triton, and the northern halves of Uranus's moons, which Voyager 2 could not see) are artist fill. Maps load only once you leave Earth.

## Hosted map starter packs

GitHub Pages serves real map snapshots for the **downtown Chicago and Los Angeles** jump points from this repository. Each pack includes a 3×3 detailed vector tile area, overview tiles, and central elevation tiles. Nearby buildings, roads and terrain can load from Meridian's own host without the corresponding provider request. Outside the bundled tiles, the game still streams from its existing providers. This is not a planet download or a fully offline web build; the single-file build includes New York and the downtown Chicago and Los Angeles tiles.

The [starter manifest](data/starter-map/manifest.json) lists the exact source snapshot, tiles, and size. Vector data: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL](https://opendatacommons.org/licenses/odbl/1-0/), via [OpenFreeMap](https://openfreemap.org/) and [OpenMapTiles](https://openmaptiles.org/). Elevation: [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/). The underlying bundled tile files are provided alongside the source. Refresh deliberately with `node tools/fetch-starter-maps.mjs`; builds do not fetch tiles automatically.

## What is real and what is not

| Status | System | Notes |
|---|---|---|
| live | Real-Earth terrain and world map | Online: real elevation streams in at about 30 m detail near you (USGS in the US), so mountains, valleys and city heights are real. Offline: a coarse worldwide grid. World map with 241 country and territory entries, 919 initial cities and quick travel to all 50 states. |
| live | Real map on the ground everywhere | Online, every patch of ground out to about 2,000 km is painted from real OpenStreetMap data: every street within about 30 km, highways and main roads beyond, interstates, rivers, lakes, coastlines, forests, farmland, parks, airports and building footprints near you. Towns are filled from the density of their real streets, and far away from the positions of real towns, so their outlines there are an estimate. Where the map has no land-cover data the ground is plain countryside colour. Offline and inside the Claude app, the plain colours only. |
| live | Far skyline | Real buildings as boxes with real heights out to ~18 km (10 km on phones), window rows by day and lit windows at night; simple on purpose so whole skylines stay cheap. |
| live | Crime ladder: petty to world-ending | Six tiers with real rarity: bag snatchers and joyriders about every 45 s of play, street crime every few minutes, major emergencies, city disasters (sometimes several at once), named villains from Act 2, world-ending events in Act 3 at most once a week of real time. Rehearse any tier from the Threats tab with no consequences. |
| live | Restraint and catching | Contact with people is graded by closing speed (under 18 m/s safe, up to 45 injured, faster kills); catch falling people at matched speed and set them down; supersonic booms low over people break windows. |
| live | Neighbourhood wellbeing | Every ~1 km area has a 0-100 score that disasters, losses and your damage lower and rescues, clean catches and patrols raise. Hurting areas see more street crime. It never ends the game. |
| live | Six original villains | Undertow, Gridlock, Lodestar, Eclipse, The Swarm and Stormbringer attack their home cities (Miami, Atlanta, Chicago, Seattle, Detroit, Oklahoma City); 30 minutes to get there; the authorities or your vault afterwards. |
| live | World-ending events | An asteroid you meet in space and push off course, or Eclipse's sunshade whose five anchor nodes you ram while your sunlight fails. |
| live | Solar power and growth | Energy recharges from the real sun at your location and live cloud cover; overcharge to 150 in orbit. Five powers level up to 10 from use. |
| live | Sonic boom, wake and orbit | Vapour cone and boom at Mach 1, spray or dust when skimming low, and the whole planet below you from about 15 km up. |
| live | Story, secret identity, choices | Three acts, an original cast that texts you about what you did (J), a reporter closing in on your identity, decisions about beaten villains. |
| live | Live Earth (opt-in) | Real USGS earthquakes (M5+) and US National Weather Service warnings become relief missions where they happen. Off by default. |
| live | Photo mode, controller, accessibility | P for a free camera and PNG save; full controller mapping with rumble; reduce motion, super-hearing captions, colour-blind safe markers. No key remapping yet. |
| live | Lift and throw buildings | Grab (Q) lifts cars, machines and whole buildings up to about 250,000 tonnes at full energy (mass from the building's real volume). Thrown buildings smash into others and break into storeys when they land. |
| live | Drive any car | E gets into the nearest car: real per-model mass, acceleration, top speed and grip, understeer and skids, crashes that damage buildings by crash energy. Z gives a driver's-seat view with an interior. |
| live | Ragdoll people | People hit by cars, falling blocks, thrown objects, landing shockwaves or a fast fly-past tumble with physics. Hard blows are fatal. |
| live | Cloth cape | ~1.4 kg cloth pushed by air from your motion plus the real wind; folds, flaps, slides over the body. Walls and roofs push it back out. |
| live | Real time, seasons and time zones | Real date and time, sun at your exact longitude, local time zone in the HUD, winter colours by latitude and hemisphere; fast-day option. |
| live | Built-in city maps | Offline street-level coverage around eight city centers, plus the larger New York pack. World map → Built-in city maps. |
| partial | Packed Earth in the Claude app copy | That copy may not download maps, so satellite ground, NASA city lights, elevation, water, main roads, place names and population travel with it for the whole planet. New York and about 45 big cities have real streets and buildings; elsewhere side streets and houses are estimates placed from real population, and the status card says so. The live site has the real street map everywhere |
| live | City lights on the ground at night | Towns, streets and motorways glow from low flight to the edge of space; brightness from NASA Black Marble 2016, gathered onto mapped roads close up. Painted light: it does not light walls |
| live | Place names from the air | Cities, towns and villages named over the map from about 450 m up; only big cities from very high. Can be switched off |
| live | Aerial photos of the ground (US) | Public-domain aerial photos (USDA NAIP via USGS, ~2 m as served) under painted roads and water, all 50 states and Puerto Rico; low buildings near you get their real roof colours. Painted map elsewhere, offline, or inside the Claude app. |
| live | Live weather and clouds | Current weather where you are (Open-Meteo, or the US National Weather Service): rain, snow, fog, storms, real wind, cloud cover, snow on the ground. Clouds drift with the wind and part when you fly through. Simulated inside the Claude app or offline. |
| live | Building heights and missing buildings | Nearby tiles can add Overture Maps footprints after base roads and buildings are playable. Added geometry gets collision and counts against a device budget. Slow enrichment never prevents base play. Many mapped heights are unknown and estimated. |
| live | Building exteriors | Facade style from each building's height and footprint (inferred: the map data has no architecture for most buildings; Overture's richer tags cover only a few percent): glass curtain walls that reflect the sky on towers; ledges, cornices and ground-floor shops on offices and flats; houses get real pitched roofs along their long side in shingle colours, or clay tile in the far South; warehouses and factories get ribbed metal, roller doors and high strip windows; gravel roofs with plant rooms on flat roofs; street-level grime. |
| live | New York City | 188,184 real building footprints and heights built into the game, so New York works even offline and inside the Claude app. |
| live | Every US state (and the rest of the world) | Online, real buildings, roads, water, parks and place names stream in around you from OpenStreetMap wherever you fly. Many buildings outside big downtowns have no height in OpenStreetMap, so those get an estimate from their footprint. Offline or inside the Claude app, the bundled New York and downtown Chicago/Los Angeles tiles are available; other areas lack detailed buildings. |
| live | Flight and ground movement | Five speed tiers up to 12 km/s, swept collision with buildings, walk/run/jump on the ground. |
| live | Heat vision, freeze breath, grab and throw | Real damage to buildings, cars and machines; energy and exhaustion. |
| live | Own-brand cars | Seven invented makes (Corvane, Ridgeway, Halvorsen, Kestrel, Sunline, Haulmark, Metrolux) plus a Bastion armored truck: sedans, SUVs, pickups, vans, taxis, box trucks and buses with shaped bodies, wheel arches, sloped glass, separate tyres and rims, lights and mirrors, glossy paint that reflects the sky, in real-world paint frequencies. No interiors. |
| live | Hero and pedestrian models | Original hero with heroic proportions, bending elbows and knees, a classic flying pose and a cloth cape. Pedestrians have heads, swinging arms and legs, varied skin tones, clothes and heights, and run when they panic. Low-poly, no faces or hairstyles. |
| live | Destruction and collapse | Energy-based impacts. A falling building breaks into storey blocks with real rigid-body physics (mass from its volume, gravity, momentum, spin, friction); a block that takes a hard enough blow shatters into Voronoi fragments, smaller near where it was hit, by energy per kilogram against its material (brick breaks easiest, reinforced concrete holds together longer and shows its steel bars). The smallest rubble is gravel particles, glass towers shed glass shards, and settled pieces become static scenery so a debris field costs little. The top topples the way it was hit, storeys give way from the break down, neighbours hit hard enough come down too, parts on a collapsed base lose their support. About 160 moving pieces at a time. |
| live | Traffic and pedestrians | Every mapped road uses modeled traffic from resident density, class, mapped lane count and hour; matching US FHWA HPMS and Great Britain DfT annual flow records override estimates. Busy roads fill, quiet streets stay quieter, and traffic thins at night. Sidewalk crowds use WorldPop and JRC census-derived population estimates, paths, nearby floor area and the game hour. Offline and inside the Claude app, the bundled census data and available roads stay usable. Traffic resets when you move a long way. |
| live | Reputation, rumors and news | Trust and fear remembered per 1 km area anywhere on Earth, spreading rumors, authored headlines. The AI headline hook exists but nothing is connected to it. |
| live | Save and load | Autosaves to this browser. A corrupt or old save is replaced with a fresh one and you are told. |
| live | Original hero | Not Superman: the name, shield and Metropolis belong to DC. Edit src/config/hero.js to change the look. |
| live | Building interiors | E facing a wall on foot walks you in: generated storeys from the real footprint (windows, corridor and rooms or open plan, stairs, furniture, people). Trapped people in emergency buildings are inside: hold E to carry them out. F flies out through a window. |
| live | X-ray vision | See-through walls plus the people inside within 70 m, filled by time of day; people trapped in an emergency show red and the HUD counts them. |
| live | Super-hearing | Far-off emergencies on the map and compass, and heard from their real direction: cries for help, fire, sirens, water, machinery; heartbeats of trapped people within 250 m. |
| live | Emergencies (8 types) | Fire, pileup, collapse, hostage drones, armored truck, rogue machine, burst water main (geyser and street flooding) and storm surge (sea water over low ground). Freeze breath ices the water over. |
| live | Radio and sound | Synth stations, procedural sound, super-hearing, and your own catalog: load all your tracks once (Options), they play in order on station 5 and stay in this browser. |
| live | World crises (from Pax Historia) | Fictional crises on the world map; in-person options are field missions (fly there, stay ten seconds, calming moves count more). Tension sets emergency frequency. No war simulation. |
| live | Vehicle combat (from Forge of War) | Runaway armor column emergency: armored vehicles drive the streets and fire at you. Armor zones and slope decide penetration; hull, engine, turret and crew take damage. Heat vision and ramming; commandeer a bailed-out vehicle (E) and fight with its gun. |
| live | Civilian life sim (from Neo Soul City) | Secret identity in the world: civilian clothes (K), no powers while out of the suit, suspicion when seen changing; a real workplace for your job and two-minute shifts that pay; missed shifts cost fixed-hours jobs. |
| live | Fortress and companion | Found it on open land anywhere (Menu → Fortress); fly home from the menu. Parts stand around the spire and give bonuses (energy recovery, archive of emergencies, cheaper powers, more resources). Landing refills energy; the companion drone meets you. |
| stub | Primordia evolution sandbox | Not integrated: there was no honest way to make it a system of this game. |
| stub | Seeker's Codex powers | Not integrated: the lore has no mapping onto this hero. |
| live | Towns, villages and countryside | Online, every building in the Overture maps (OpenStreetMap, Microsoft, Google and East Asian footprints) shows out to about 20 km (7 km on phones): full ones near you, simple houses beyond, thinned out past about 5 km. In a check of 200 random small towns, 168 had 50 or more mapped buildings in their map square, and a typical one had about 1,500. A few remote places are still bare because no open map has them. |
| partial | Estimated houses | Where satellites see a town, or the map names a village, but no open map has its buildings, the game adds houses along the real streets. These are guesses: the street is real, the houses are not. |
| live | Forests and trees | Trees stand where satellite land cover (ESA WorldCover through Overture) shows woods, scrub, farms or gardens, out to 3.6 km (1.1 km on phones). The kind of ground is real; each tree is not surveyed, except mapped street trees in 87 city centres. |
| live | Shops, signs and parody brands | Every named shop in the map data gets a sign on the wall it stands behind, almost anywhere on Earth: real position and kind of business, goofy changed name. Coverage is as good as OpenStreetMap is there: dense in big cities, thin in many towns and villages. Business details, slogans and founders are invented. No real logos. |
| live | Bridges, ramps and interchanges | 7,278 real bridges carry their recorded kind, main span and height (Wikidata): suspension and cable-stayed towers and cables, arches, stone viaducts, trusses, lifting, swing and bascule spans, covered sheds. All other mapped bridges are beam bridges with girders, parapets and piers. Decks clear what they cross, the streets that meet them ramp up, long bridges run level across map edges, and you can land on any of them. Towers, piers and decks near you are solid and breakable: a lost tower drops the span it held, cables snap, cars and walkers go down with it, traffic stops at the gap, and it is rebuilt after two days. Cables themselves are not solid, railway bridges carry no trains, and member sizes and strengths are engineering estimates; in a check of 80 random places, 190 of 1,199 crossings still lack full headroom, three in four of them footpaths. |
| live | Hold up a falling bridge | A long span that loses its support hangs and sags for 13 to 32 seconds before it falls. Fly under it and press Grab to hold it: the cars and people on it drive and walk off, and aiming your beam at the glowing seam at each end welds it back. Let go or run out of energy and it comes down. Now and then a barge or a truck fire weakens a real bridge near you. Bridges that did fall are rebuilt from both ends by crews over about 10 minutes to a few hours of real time, with cranes at the gap. The physics of holding is a game rule, not engineering. |
| partial | Trains, subways above ground, light rail and trams | They run on the real mapped tracks around you, stop at the stations the map names, slow for bends, and leave through the real tunnels. Elevated lines such as the Chicago L and New York's 7 are drawn now; they were missing before. Beside a standing train, the interact button gets you on and off. You can stop a train by standing in front of it, and rarely one runs away. Times between trains are typical for the kind and hour, not published timetables; there are no buses on routes, no underground platforms, passengers are not simulated, and flying through the side of a train does nothing. In the Claude app copy only the packed big cities have trams and elevated lines. |
| live | Road tunnels | Drive, walk or fly in at the mouth and out at the other end. The routes and portals are the map's own, such as the Holland Tunnel; depth, width and lining are estimates, deep enough to pass under the river bed. Each has an open cut down to the mouth, lights, traffic and walls you can hit. Underpasses too short to get under the ground are left out, and where the rest of a tunnel has not loaded yet there is a wall until it does. |
| live | Parked cars and car parks | Cars line the kerbs of town streets and fill the marked bays of mapped car parks. Any one near you is real: get in and drive, lift it or wreck it. How full they are is an estimate from population, country and hour (hardly any kerb parking in Japan). Rows are drawn where the map has parking aisles. |
| live | Lane arrows at junctions | Turn arrows on the approaches to traffic lights, pointing only where a road goes. The lane count is the map's where it is recorded and typical for the road where it is not. |
| live | Bus stops, passengers and commutes | In 33 cities, from New York and London to Tokyo (Toei), Hong Kong and Mexico City, stops, route numbers, destinations and due times are the operators' published ones for an ordinary weekday, on a lit board at the stop; when a run is due and no bus is on its way, one comes round from up the road. Live site only. Elsewhere shelters stand at the map's stops or likely spots, and bus numbers are the game's own. People wait, get on and off, and ride to work. No delays, weekends or holidays. |
| live | Families, friends and lives that carry on | People have a household and a friend, and talk about them. Whoever you have talked to is remembered in your save, and tells you what has changed since: a new job, a baby, a dog. All invented; no real person is described. |
| live | Street sound | Footsteps that change with the ground, chatter that grows with the crowd, passing traffic, trains with wheels, brakes, door chimes and horns, and the echo of a tunnel. All synthesised, from what is really around you. The chatter is not words. |
| live | Underground stations and trains | Go down the stairs, wait on the platform, ride under the real streets and come up at another real station. 29 systems, from New York and Mexico City to Paris, Berlin, Tokyo (Toei lines) and Delhi, use their operators' published track, run times and departure minutes for an ordinary weekday. Elsewhere a line is strung between the mapped stations and marked as estimated. Hold Boost to doze between stops. Where the map shows the line in the open, the train climbs out and you see the city go by. Stations have the look of their network, 16 designs in all; no single station is surveyed. |
| live | Headlights that light the road | The nearest cars throw light on the road and on whatever stands in front of them: 8 cars on computers, 2 or 3 on phones. They cast no shadows. |
| live | Trees that belong to the place | Acacias on the savanna, eucalyptus in Australia, cacti in the Sonoran desert, cypress and stone pine round the Mediterranean, palms where they grow, and cherry trees in Japan that blossom from south to north in spring. By region, not surveyed tree by tree. |
| live | Japan's real building shapes | Real roofs, setbacks and heights from the national survey (Project PLATEAU, MLIT, CC BY 4.0) in 446 areas: full roof shapes in 263 of them, surveyed blocks in the rest. They load around you from the survey's own server on the live site; the Claude copy carries the middles of Shibuya, Shinjuku, Ginza, Asakusa, Umeda and Dotonbori. They break and fall like any building. Colours and windows are the game's. |
| live | Atlantis and your own underwater city | Atlantis stands on the real Ampère Seamount west of Gibraltar: find it, talk to its people, and wake its four ring lamps. Playing the ocean hero, you can found a city on the seabed almost anywhere, build eight parts to three levels, and watch people move in and earn resources for you. Menu, Under the sea. The cities and people are invented. |
| live | Ocean currents and tides | The sea carries you with the real current, and its level rises and falls with the real tide (Open-Meteo, live site), shown on the shore, under ships and for swimmers. Where the water leaves the bed, you can walk on it. Without that data the tide is worked out from the moon and sun and is only typical. High water is held to 2.2 m, because the map's shores have no sea walls. |
| live | Shops with stock, deliveries and staff | Shelves empty through the day and fill when the truck comes; scarce things cost more. Trucks pull up and people carry the crates in; wreck one and that shop runs short. Whoever serves you is someone who works there. Hold E at the counter to buy, tap E for the next thing. Demand and delivery days are invented for each shop. |
| live | Courier runs and shares in shops | Menu, Life: carry parcels between real shops against the clock, or buy up to half of a shop and collect what it earns while it is open. A shop in a wrecked building is closed for repairs and pays nothing. |
| live | Local money | Prices are written in the money of the country you are in, for about 190 countries and territories. Rates are rounded, fixed ones, not live. |
| live | Main story: The Meridian Line | Ten chapters that take you from New York to Quito, Reykjavík, Cairo, Singapore, Sydney, Tokyo and Greenwich, tie the ten villains together, and end in a choice that changes the game. Menu, Missions to begin; you can set it aside and come back. The places are real; the people and events are invented. Told in captions and phone messages, without voices. |
| live | Street lamps that light the street | Lamps light the road, pavement, walls, cars and people near them, shop windows spill light, and on wet ground each lamp has its reflection. Mapped lamp positions in 87 city centres, evenly spaced ones along the streets elsewhere. One light map within about 220 m of you: lamps cast no shadows. |
| partial | Cornices, balconies, fire escapes and rooftops | Real depth on the walls and roofs within 170 m (85 m on phones), by region: shared balconies in Japan, ironwork in Europe, fire escapes and water tanks in New York, water barrels round the Gulf and Mediterranean. Typical for the place, not surveyed from each building. Signs and balconies can overlap. |
| live | LED screens, tickers and billboards | Adverts play on big screens where shops crowd together, and on nearly every street-facing wall in 24 famous districts (Times Square, Shibuya, Dotonbori, the Strip and more). Scrolling tickers, rooftop and roadside boards, neon bulb signs, and tall buildings with lit crowns and running lights at night. Screen positions are inferred, not surveyed. |
| live | Interiors that match the business | Restaurants, shops, wards, classrooms, theatres, places of worship, garages, gyms, banks and more are furnished for what they are, with a counter where you can buy things. The layouts are invented: no public data shows real interiors. |
| live | Traffic lights | Real mapped positions in the middle of 87 cities (about 173,000 signals). Elsewhere they are placed where busy streets cross. Cars stop at red and people wait at the kerb. Timings are invented. |
| live | People with lives | Up to 4,000 people around you (1,800 on phones) each have a home, a job or school at a real mapped place, hours and a routine. Those out and about walk to where they are going; press E beside someone to talk. Ages, unemployment and jobs follow each country's World Bank figures. Nobody here is a real person. They have faces, five hairstyles, skirts, jackets and backpacks, children are small and older people go grey, and knees and elbows bend as they walk; faces do not talk or change expression. Beyond the walkers you can meet, up to 5,200 simple figures fill the streets. |
| partial | Street trees, lamps, hydrants and statues | Real mapped positions in 87 city centres (about 1.07 million trees, 26,000 statues). Statues and church towers use a few simple models of our own, not the real artworks. |
| live | Living ocean | 54 species appear only in map squares where they have really been recorded (OBIS, 8.5 million records) and at depths they swim at. Coral, kelp, seagrass, sponges, hot springs, ten famous wrecks at their real positions, light shafts and glowing deep-sea life. Bottom cover is worked out from depth and latitude, not surveyed. One hull model stands in for every wreck. |
| live | Hero paths | On top of each hero type's 12 skills, three long paths open at level 6: guardian, vanguard or pathfinder, with their own names for each type. One at a time; points come back if you leave. |

The same table is in the game under Tab → Status, generated from `src/config/status.js`. Keep that file honest when something changes.

## Known limits

- Pedestrian scramble crossings (Shibuya, Oxford Circus, Yonge-Dundas, Ginza, Orchard Road, Flinders Street) are painted at their real places; the bar layout is ours.
- Physics cost: a collapse with ~100 moving blocks costs about 6 ms per frame on this test machine's CPU; several big collapses at once will slow the game down.
- Live weather uses free public services; Open-Meteo allows a daily number of requests per player's internet address.
- Performance has only been measured on a software renderer (no GPU), which is far slower than a real graphics card. Frame rate on real hardware is untested.
- Audio has not been heard by a person: the sound code runs and its controls work, but I could not listen to it.
- Streaming needs the free OpenFreeMap and AWS Terrain Tiles services. If they are slow or down, cities fill in late or not at all; New York still works.
- Buildings without a height in OpenStreetMap (most houses, and many buildings in smaller cities) get an estimated height from their footprint.
- Tidal flats (Cook Inlet in Alaska, for example) can show small false ridges from the elevation data.
- Traffic and crowds reset when you move more than about 1.4 km. FHWA service data in the US and official British DfT annual road estimates supplement the global modeled traffic; crowd numbers are modeled from aggregated census-derived resident density, mapped paths, nearby floor area and time of day, not live phone-location or pedestrian tracking.
- Graphics has three levels (Tab → Options → Graphics). Shadows and bloom are only on Medium and High; phones start on Low.
- The painted ground map uses about 150–250 MB of graphics memory on desktop (a quarter on phones). Very wide views show a visible step where the map changes detail level, and full-detail 3D buildings only appear within about 7.6 km (simple boxes beyond that, to about 14 km).
- Elevation data stops at about 85° latitude, so the polar caps are approximate.
- Water bodies in New York are drawn but not simulated.
- World-ending events take place in a simplified space: the asteroid falls straight down onto its target, and the Earth seen from orbit is painted from the coarse world map.
- Live Earth uses USGS and NWS feeds only; NASA wildfire data needs a key and is not included.
- The save lives in the browser's local storage. Clearing site data erases it (Tab → Options → Reset save does it on purpose).

## Develop

```
npm install
npm test          # 167 unit tests, about 3 seconds (real map tiles from six states are in tests/fixtures)
npm run build:web # dist/web for GitHub Pages
npm run build     # bundles src/ and inlines data/*.pack into dist/meridian.html
npm run e2e       # real headless Chrome against dist/meridian.html (needs Chrome; set CHROME=/path if not /usr/bin/google-chrome)
npm run tour      # menu tabs, teleport and a 10-stop world tour in headless Chrome
npm run states    # streams real cities in six states through the network (PROXY=… if needed); pass a URL to test a served web build
node tests/touch-e2e.mjs  # phone layout and multi-touch
node tests/traffic-data-e2e.mjs  # real FHWA traffic counts in six East Coast cities, noon vs 3 a.m. (needs internet)
npm run bake      # rebuild data/*.pack (only if you change the data). Needs the raw tiles in cache/, which are not in the source zip: node tools/fetch.mjs downloads them
```

Layout: `src/core` (math, save, input, clock, guard), `src/data` (pack format and loader), `src/world` (terrain, city, sky, rain, markers),
`src/sim` (buildings, damage, physics, traffic, incidents, reputation, weather, crises, life, fortress, military), `src/hero` (flight, powers, avatar, camera),
`src/ui` (HUD, menu, map, audio), `tools` (bakers, build, screenshots). Design and plan: `docs/superpowers/`.

Conventions worth knowing: local frame is x east, y up, z south, in meters (`src/core/geo.js`); the depth buffer is logarithmic, so use geometric offsets rather than polygonOffset
and include the logdepth chunks in custom shaders; `game.skipRender = true` makes many-step simulation in tests fast.

## Data and credits

City lights at night: NASA Earth Observatory, Suomi NPP VIIRS Black Marble 2016 (public domain). Packed Earth: Sentinel-2 cloudless 2016 by EOX IT Services GmbH (CC BY 4.0, contains modified Copernicus Sentinel data 2016), WorldPop 2020 1 km population (CC BY 4.0), OpenStreetMap contributors (ODbL) through OpenFreeMap, AWS Terrain Tiles.

- Bridges: kind, span, height and clearance from [Wikidata](https://www.wikidata.org/) (CC0), fetched with `tools/fetch-bridges.py`; `tools/audit-roads.mjs` checks headroom and grades on random real tiles.
- Buildings, roads, water, parks and place names: © OpenStreetMap contributors (ODbL), served by OpenFreeMap. Elevation: AWS Terrain Tiles (USGS 3DEP, SRTM, GEBCO and others).
- Supplemental building footprints and heights: [Overture Maps Foundation, Buildings theme (ODbL)](https://docs.overturemaps.org/guides/buildings/).
- World: AWS Terrain Tiles; Natural Earth (public domain) via world-atlas.
- Satellite imagery outside the US and from high altitude: Sentinel-2 cloudless - https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 & 2017), CC BY 4.0.
- Weather: Open-Meteo (CC BY 4.0) and the U.S. National Weather Service (public domain).
- Live Earth (opt-in): earthquakes from the U.S. Geological Survey and warnings from the U.S. National Weather Service (both public domain).
- Villains, cast and places in the story are original. Real events from Live Earth are shown as they are reported and are not dramatised.
- Traffic counts: U.S. Federal Highway Administration, Highway Performance Monitoring System (public domain), fetched live from geo.dot.gov.
- Rendering: three.js (MIT). Everything else is original code.
- Crises are fictional scenarios between real countries. Vehicles and shells are generic. Nothing here predicts or comments on real events.

### Worldwide map data

The world map includes a bundled [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) 1:110m layer for major lakes and rivers in addition to the existing global land and elevation grid. Source layers: `ne_110m_lakes` and `ne_110m_rivers_lake_centerlines`; coordinates rounded to three decimals for the in-game overview. This layer is generalized and is not a street-level dataset.

The hosted game continues to stream worldwide detail wherever the providers have coverage. It keeps a rolling device-local cache of recently fetched vector and elevation tiles when browser storage is available. Cached tiles can still load if the provider or its tile catalog goes offline. The cache does not download unvisited areas, and the browser may clear it. An uncached area needs internet for detailed roads/buildings.

### Play offline

On the hosted site, open **World map → Download for offline play** while online. Wait for **Offline pack ready** before disconnecting. The browser stores the game, global overview, launch city and rural/Japan packs, the bundled street-furniture data and planet textures (tens of MB). If storage evicts files, **Repair offline pack** restores the missing files when online. Reopen the same URL in the same browser. Use **Save current area** while online to keep a small neighborhood around your current position anywhere with provider coverage. These tiles are kept separately from the rolling cache, up to 120 tiles. The World Map shows pinned usage; **Clear saved areas** requires confirmation and keeps your hero, progress and base offline pack. Outlying areas still show coarse terrain unless detail was saved or recently cached. External traffic counts and previously unvisited street data require internet. Browser storage can be cleared by the browser/device.

Claude and local-file users can still use the existing `npm run build` output (`dist/meridian.html`). No service worker or external tile request is required for the embedded packs. This does not change the save schema, controls, or map providers. The Claude host can still restrict WebGL, workers and network access; street rendering effects that require an unavailable worker can be reduced.

### Roads and vehicle identity

The game preserves mapped geometry from OpenStreetMap/OpenFreeMap instead of drawing fictional links between nearby cities. Detailed tiles clip crossing segments to the same edge, retain ramps and rural tracks where provided, and use direction tags when present. Ambient traffic looks for shared junctions and avoids changing roads across a height gap. Surface meshes do not simulate tunnels; the aerial layer shows mapped tunnels dimmed. This is not navigation-grade routing: missing roads, turn restrictions, anonymous roads and conflicting source geometry can still affect continuity. Older baked New York data remains compatible and has fewer road attributes.

Real place names and geographic features stay real. Traffic uses generic silhouettes with original in-world make/model names; real logos, signature grilles, proprietary liveries and one-to-one vehicle replicas are not used. Fictional names are creative labels, not a legal clearance assessment.

### Find smaller towns and jump to coordinates

**World map** searches 7,342 real place records from [Natural Earth 1:10m Populated Places v5.1.2](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-populated-places/), including regional towns missing from the original overview. Search by name, region, or country (accents are optional), or enter coordinates such as `61.58, -149.44`. The existing overview markers and US shortcuts are unchanged. The search itself requires no network in either build; uncached terrain and building detail still depend on map coverage. The dataset is a regional sample, not a directory of every settlement.

The compact public-domain index is checked in. Refresh it only when deliberately updating map data: download the [versioned source GeoJSON](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_populated_places_simple.geojson) and run `node tools/bake-places.mjs /path/to/ne_10m_populated_places_simple.geojson`. No service keys, schema changes, or runtime downloads were added.

### Rural road corridors

**World map → Rural routes** jumps to three real highway approaches with bundled road and elevation detail: Saguache (Colorado), Llanidloes (Wales) and Murchison (New Zealand). They are included in the web offline download and single-file build. Only the selected corridor tiles are bundled; other roads, terrain detail and traffic counts still depend on coverage and caching.

Run `node tools/check-rural-roads.mjs` or `npm test` to verify the bundled samples. The check uses the game’s tile decoder, one-way handling, and junction code, from a mapped highway segment to a town street across multiple tiles. It samples the bundled [AWS Terrarium terrain tiles](https://registry.opendata.aws/terrain-tiles/) with the game’s elevation sampler and uses the game’s approximate bridge profiles. This is validation against the source tiles, not an independent terrain survey. Passing means the sample road graph connects, not navigation-grade routing, a continuous drive test, all possible turns, or a statewide map. Vector data from [OpenStreetMap contributors via OpenFreeMap/OpenMapTiles](https://openfreemap.org/quick_start/); the tiles use the same snapshot and attribution as the city packs.

Rural offline terrain contains the z12 and z9 tiles beneath the three road corridors. Loaded terrain edges now interpolate across neighboring elevation tiles (including across the date line); a missing neighbor still uses an edge fallback. Cars sample terrain between road vertices on ordinary slopes while remaining on the elevated deck on bridges. Exact bridge shape, tunnels, and terrain beyond the bundled tiles are not guaranteed.

Rural offline packs include 14 matching OpenFreeMap overview tiles (z12/z10/z6), so a bundled route remains visible at wider views. If streaming fails, the terrain renderer draws a dimmer cached or bundled parent map only inside the failed detailed cell. It does not create missing street geometry, buildings, or directions. **Save current area** now reuses bundled/recent tiles and still saves available elevation during a vector-provider outage. Refresh or download the offline pack before going offline.

### Wildlife watch

Open **World map → Wildlife watch** to visit five habitats: mule deer in Colorado, grazing sheep in Wales, eastern grey kangaroos near Canberra, plains zebras in the Maasai Mara, and gulls over New York Harbor. The animals are original low-poly Three.js rigs with walking, hopping or flapping motion, shared mesh geometry, and a population cap (three on low-power devices). Ground animals follow the terrain and avoid mapped building interiors. These are curated game sightings, not live tracking or an exhaustive wildlife map. No external animal textures, models, or runtime data downloads are required, so the animals are also included in the offline and Claude-compatible builds; the surrounding map uses the existing data coverage.

Range references for the curated picks: [Colorado Parks and Wildlife](https://cpw.state.co.us/species/mule-deer), [Welsh Government](https://www.gov.wales/survey-agriculture-and-horticulture-june-2024-html), [Australian Museum](https://australian.museum/learn/animals/mammals/eastern-grey-kangaroo/), and [Maasai Mara National Reserve](https://masaimara.ke/endangered-wildlife-in-masai-mara/).

### Airport watch

**World map → Airport watch** runs two offline-capable autonomous Meridian Air shuttles on the [published JFK–BOS airport pair](https://www.jetblue.com/en/flights-from-new-york-to-boston). Choose **Boarding**, **Cabin**, **Takeoff**, or **Arrival** at either airport to jump to that stage of the simulation. The fictional, full-size twinjet carries 18 animated NPCs in its sample cabin. It boards and pushes back, follows mapped taxiways, accelerates on the runway, climbs, banks, descends, lands, taxis back, parks, and unloads. The cabin preview briefly shows occupied seats through a transparent fuselage.

Runway coordinates and widths come from [OurAirports](https://ourairports.com/data/); taxiway and apron geometry and public gate points come from the existing OpenFreeMap snapshot, © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) and [OpenMapTiles](https://openmaptiles.org/). Gate stands, final runway connectors, concourse scenery, and flight procedures are simplified; the route is a game path between real airports, not a published airway, ATC clearance, live schedule, or navigation product. Flight motion uses metre-scale geometry, net thrust/rolling loss, acceleration and braking, bounded banking and a nominal glide/flare curve, not a certified aircraft dynamics model. There is no paywalled feed or runtime aircraft download. The runway is drawn at the published field elevation; surrounding terrain still depends on existing map coverage.

### Shipping watch and street patrols

**World map → Shipping watch** jumps to a vessel at berth, casting off, or approaching a port. Two original 3D vessels run autonomously: the 164 m *Pacific Meridian* container ship on [Long Beach ↔ Honolulu](https://www.matson.com/matnav/services/hawaii.html) and the 107 m *Island Relay* tug-and-barge setup on [Honolulu ↔ Kahului](https://htbyb.com/sailing-schedules/). They slow near port, stop at their game berths, then sail back. Wake, roll and pitch are procedural. The port pairs are documented; the waypoints and berth placement are simplified game geometry, not live AIS, a hydrographic survey, actual carrier schedules or navigation instructions. The simulation is bundled for offline and single-file builds; surrounding port detail depends on the installed or streamed map data.

Harbor context: [USACE Long Beach channel study](https://www.spl.usace.army.mil/Portals/17/docs/projectsstudies/Appendix%20C%20Geotechnical%20Engineering%20OCT21.pdf), [U.S. Coast Guard Honolulu–Maui harbor charts](https://navcen.uscg.gov/sites/default/files/pdf/pawsa/WorkshopReports/PAWSA_Sector_Honolulu_Oahu_Workshop_Rpt_24_25Aug2009.pdf), and [OpenStreetMap water polygons](https://www.openstreetmap.org/copyright) via [OpenFreeMap](https://openfreemap.org/) snapshot `20261214_190122_pt`. Run `node tools/check-shipping-shore.mjs` to recheck sample points in the downloaded harbor polygons (network required). This checks mapped water at sampled reference points, not depths, pier clearances or traffic separation. A bundled shoreline mask prevents coarse elevation from filling the three harbor basins; regenerate it with `node tools/check-shipping-shore.mjs --bake-mask`.

**World map → Street patrols** visits the New York showcase. Fictional police patrol vehicles share the active road graph with civilian traffic; the New York area also gets an unarmed Meridian Guard relief truck. Units use the existing road directions, terrain and car-following logic. No tracking of real agencies, locations or deployments.

### Explore regions (worldwide systems)

Open **World map → Explore regions** to visit 16 hubs across the six inhabited continents. The street simulation resolves a road segment's jurisdiction from Natural Earth boundaries (with small-island/coastal fallbacks) and places its traffic on that region's driving side. The in-car camera, instruments, and exit door mirror accordingly. Original fleet mixes and police/relief colors vary by region; they are game design, not national vehicle registration counts or official uniforms. Unarmed relief trucks appear in the featured hubs; mapped roads are still required. See the [OpenStreetMap driving-side reference](https://wiki.openstreetmap.org/wiki/Right-_and_left-hand_traffic) for underlying jurisdiction conventions. Generalized borders and defaults do not model every border checkpoint or signed local exception.

**Airport watch** now has nine circuits (18 airports): JFK–BOS, Heathrow–Charles de Gaulle, Haneda–Kansai, Cape Town–Johannesburg, Sydney–Melbourne, São Paulo–Rio, Delhi–Mumbai, Singapore–Kuala Lumpur and Dubai–Doha. Each pair runs its own schedule for two original 3D airliners, with cabin NPCs, boarding, pushback, connected mapped taxi paths, takeoff, landing and parking. New runway geometry uses [OurAirports](https://ourairports.com/data/), with taxi/apron/gate data from the pinned OpenFreeMap OSM snapshot. See `src/data/air-circuits.js` for civil route references. Rebuild selected layouts with `node tools/fetch-intl-airport-tiles.mjs /tmp/mer-airports`, then `node tools/bake-aviation.mjs /tmp/mer-airports --international`. To refresh a subset without removing existing airports, pass `--ids=DEL,BOM,SIN,KUL,DXB,DOH` to both tools. Added airport runway coordinates and elevations from the public-domain OurAirports CSV snapshot downloaded 2026-12-23 UTC; OpenFreeMap tiles retain OSM attribution. Dubai uses an inferred stand-to-taxi connector validated against mapped apron polygons, not a surveyed stand or exact operational route. Sky paths and gate holds are simulation approximations, not actual flight plans. The offline Airport directory contains 4,009 unique scheduled-service airport codes across 233 country/territory codes from the same public-domain snapshot; location-only airports have no bespoke boarding simulation. Runway, taxi and apron surfaces at the 18 featured airports now blend into the coarse terrain at their simulated field elevation, using a bounded spatial grid. This prevents buried aircraft and floating pavement; it is not a survey of actual slopes. Terminal Watch adds gate-adjacent OpenFreeMap building footprint candidates for all 18 modeled airports; the terminal tag is not retained, so identification is inferred from mapped gates. Native City meshes preserve collision and destruction; duplicate source footprints defer to the streamed building. Glass/metal finishes, gate signage and apron equipment are original approximations, not exact architecture or placement. Rebuild using `node tools/bake-airport-terminals.mjs /tmp/meridian-terminal-tiles`; OSM contributors are credited under ODbL. The Airport Watch “Inside” button opens a playable inferred public concourse within a gate-adjacent building footprint, using bounded check-in counters, seating, information displays, baggage carousels, walking passengers and the game’s simulated flight board where space allows. One public hall, not a surveyed terminal floor plan or restricted-area layout. Public feature references: https://www.jfkairport.com/explore-jfk/airport-map and https://www.changiairport.com/au/en/fly/departure-guide/checking-in.html. Exits and collision use the existing interior system. Rebuild with `python tools/bake-airport-directory.py airports.csv`.

**Shipping watch** retains the two cargo services and adds original passenger ferries in the [English Channel](https://www.dfds.com/en/passenger-ferries/ferry-crossings/ferries-to-france/dover-calais), [Hong Kong](https://www.starferry.com.hk/en/service), [Cape Town–Robben Island](https://www.robben-island.org.za/tour-types/), [Sydney Harbour](https://transportnsw.info/routes/details/sydney-ferries/f1/090F1), and [Chile’s Chacao Channel](https://www.transmarchilay.cl/nuestra-ruta/). At each port players can jump to a berth, departure, or arrival. The shore check samples the routes against mapped water and an included harbor mask preserves coastal inlets on coarse terrain. These are game paths and models, not real-time ship positions or boating directions.

**Wildlife watch** adds [Nara Park sika deer](https://www.pref.nara.jp/site/park/1003.html) and [Patagonian guanacos](https://www.argentina.gob.ar/parquesnacionales/patagonia-austral/parque-nacional-patagonia/biodiversidad), while keeping the five earlier spots. Airport and vessel simulations, regional road rules and wildlife definitions are in both builds. Detailed unvisited roads, buildings and terrain generally still need streaming or a locally saved area. This is worldwide regionalization with featured content, not exhaustive coverage of every city, port, airport, route or habitat.

### Meridian map sources

The built-in city and rural tiles use [OpenFreeMap](https://openfreemap.org/) and [OpenMapTiles](https://openmaptiles.org/) with [OpenStreetMap data (ODbL)](https://www.openstreetmap.org/copyright). Elevation uses [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/). The versioned tile manifest identifies the vector snapshot; its original data tiles are included with the game and the offline download. Meridian constructs its own roads, terrain and 3D buildings from these sources.

### Rescue Dispatch

Open **Menu → Rescue Dispatch** to track a call already in progress or request a nearby rescue. Calls use the buildings and roads already loaded around you, including the built-in New York map. Follow the orange beacon, descend to street level, then hold **E** or **Rescue** on touch to brace or evacuate. Hold continuously; releasing resets progress for the current person, not people already saved. You can also close the menu and keep exploring without accepting a call.

### Real-data street crowds

Pedestrian density uses the **European Commission Joint Research Centre [GHS-POP R2023A](https://human-settlement.emergency.copernicus.eu/ghs_pop2023.php), 2020 resident population grid** (CC BY 4.0). Meridian aggregates the source 1 km Mollweide cells into 16 km equal-area cells and quantizes density; rebuild with `tools/bake-population.py`. This bundled, offline field sets the neighborhood's rough crowd scale. It is **not** live footfall, a census of people on a street, or a per-neighborhood demographic profile.

The online crowd system also queries the public **[WorldPop Global2 API](https://api.worldpop.org/v3/documentation)**, annual census-derived estimates (100 m source grid, modeled counts), in batches of nine approximately 1 km² cells around a settled virtual player. Data year follows the real calendar, 2015–2030; source coverage varies. No accounts, device location or individual records are used. Fresh cells are cached for 30 days; the bounded cache remains usable offline, and failed/rate-limited responses leave existing data intact. The bundled snapshot covers 153 local cells at 17 arrivals on six continents and 240 national/territory baselines (2020/2026 ratios, mapped via GeoNames ISO codes); a national trend calibrates the older global JRC grid only where detailed local data is absent, not a precise local census. WorldPop Global2 and GeoNames data: CC BY 4.0; source links in Status. Run `node tools/bake-census-starters.mjs` to refresh the bundled data after validating coverage. No real-time pedestrian counts are implied.

Within that area, OpenStreetMap contributors (ODbL) via OpenFreeMap/OpenMapTiles provide street and mapped path geometry; nearby building floor area further influences pedestrian placement. Crowds favor walkable blocks and pedestrian paths; where sidewalks are not mapped, qualifying street centerlines get inferred sidewalk offsets. Motorways, private/closed paths and cycle-only paths are excluded where tagged. In-game local hour changes the estimate, and phone/desktop limits cap the simulation. The normal phone budget starts at 120 and can reach 180 only with sustained frame headroom; desktop starts at 360 and can reach 560; recovery/light mode is lower. Menu → Status shows the local crowd count and source. Use `node tests/crowd-e2e.mjs` after `npm run build` to check offline crowd behavior.

### Water Watch

**World map → Water Watch** compares the Thames, Lake Michigan, and the Atlantic off the New York coast. OpenStreetMap/OpenFreeMap [water classes and waterway lines](https://openmaptiles.org/docs/schema/) drive detailed water shading where mapped. The sea uses longer swells, sun glints and wind-driven whitecaps; rivers use moving current streaks directed by mapped centerlines when present; lakes and ponds use shorter wind ripples. Weather changes the roughness and passing rain makes surface rings. Vessels sample the same underlying swell, with much less motion near berths. Open ocean also works from baked terrain, including offline.

This is a game simulation, not measured tides, depth charts, downstream velocity, real reflections of buildings, or swimming physics. Only water polygons with detailed map coverage get this pass inland; tiny waterway lines without polygons still use the existing map paint.

### Regional marine habitats

**World map → Marine Habitats** opens eight offline Three.js dive scenes. Visit the Great Barrier Reef, Kaikōura, the Solimões and Rio Negro near Manaus, Lake Michigan, False Bay, the Kerama Islands, and Portugal’s Peniche coast. Drag to orbit underwater and choose **Surface** to return to the world. Rigs are original game geometry: green turtle, clownfish, dusky dolphin, fur seal, boto, yellow perch, African penguin, sardine, humpback whale and mackerel. Fish school; dolphins use vertical fluke strokes; turtles and penguins use flippers; reef and kelp vegetation move separately.

The main world also changes sea, river, and lake tints near these regions and uses latitude-based ocean fallback colors elsewhere. Each dive links a habitat reference. The two Brazilian rivers' color contrast is based on [NASA Earth Observatory](https://science.nasa.gov/earth/earth-observatory/meeting-of-the-waters-79111/); species references include the [Great Barrier Reef Authority](https://www.gbrmpa.gov.au/learn/animals/great-8), [New Zealand DOC](https://www.doc.govt.nz/hikurangi-marine-reserve), and [WWF](https://www.worldwildlife.org/species/dolphin-and-porpoise/amazon-river-dolphin/).

These are curated ecosystem models, not live water chemistry, exact reef/depth surveys, wildlife sightings, or exhaustive coverage by country. Dive viewing does not enable player swimming or change real-world terrain. Open ocean and shoreline colors are still approximations, and mapped waterway coverage governs the detail along inland rivers and lakes.

### Ocean Flight and player-driven water

Open **World map → Ocean Flight** to start over the Atlantic shelf, deeper Pacific water, or the Great Barrier Reef. Hold **C / Down** to break the surface and **Space / Up** to return. The same player keeps steering underwater, with drag, lighter buoyant drift, reduced high-speed tiers, bubbles, deeper fog and seabed collision. This uses the existing AWS Terrain Tiles global bathymetry (coarse offline, finer where loaded), not a flat invented floor everywhere. The land mask and mapped harbor water constrain where entry works. Existing Marine Habitats remains an observation mode; nearby curated ocean sites also show swimming wildlife during a player dive.

Fast skimming creates a temporary dark trough with foam on both sides. Impact speed and angle change the spray and the size of an expanding wave. Boats ride that wave, and nearby habitat wildlife scatter from a fast pass. These are bounded superhero game effects, not ocean hazard models: no real tide predictions, navigational depths, global shoreline flooding, or complete freshwater/species coverage. River and lake surface rendering and the curated dive scenes remain; free-flight entry is currently saltwater only.

### Coastal inundation and environmental physics

**World map → Coastal Physics → Start harbor surge drill** runs an offline, local simulation on the bundled terrain. Rising sea cells feed adjacent land cells; water follows downhill paths, stops at terrain ridges, pools in connected low ground, then recedes. A strong player impact close enough to saltwater shoreline can start the same simulation. Weak impacts and impacts far offshore still make surface waves but don't create a land flood.

Floodwater slows the player and adds current while wading, makes traffic slow or stop, and moves loose objects according to depth and their mass. Wind is shared by flight, debris and glass; airborne objects use 9.81 m/s² gravity and drag relative to the moving air. Wet tires have less traction. Vehicle impact damage uses the velocity into the surface rather than all of a glancing car's speed. Existing material-specific debris fracture retains its own energy thresholds.

The coarse, bounded flood grid and forces are game approximations, not forecasts, flood-risk maps, real tsunami calculations, or a full fluid/structural simulator. Shore terrain detail varies with available map data. Existing burst-main and storm-rescue missions keep their existing gameplay.

### Japan and local Faroese elevation

The hosted build creates verified starter tiles for eight extra Japanese city
and town arrivals in addition to Tokyo's original starter. They are available
from World Map → Japan map arrivals. Nearby districts still stream and full
planetwide street detail requires a connection. Hosting builds stage the
additional map files before publishing; the portable single-file build does
not require those downloads. The archive can still be built with ordinary
`npm run build`.

For Tórshavn's locally corrected harbor elevations, see [the geography audit](docs/geography-qa.md).
Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence
and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and
ESA; all rights reserved.

### More realistic worldwide road life

Every mapped drivable link now has an estimated vehicle demand, using road class, local census-derived population density, available OpenMapTiles lane/surface tags and game hour. US FHWA HPMS matches override model estimates. Great Britain adds the [Department for Transport 2025 Annual Average Daily Flow](https://roadtraffic.dft.gov.uk/downloads) dataset (Open Government Licence v3.0): 18,433 numbered-road points, of which 1,184 are bundled near 12 destinations, with 64 optional region files staged in the hosted build. A point can override only a nearby segment with the same M/A/B road reference. DfT distinguishes counted and estimated annual flows; neither is a real-time traffic-sensor value. Divided one-way carriageways receive half of undirected counts. Unknown or unmatched roads retain the census-based model; no pretend traffic counts. The hosted regional files are loaded on demand and cached within a 350 KB budget, including offline restart; if the optional build feed is unavailable, bundled records and the global model still work.

More local street activity uses length-weighted vehicle placement, quieter local roads at night, clearance before new traffic appears, actual mapped carriageway widths and lane offsets, slower rough roads, following distance, pedestrian yielding, local footway pauses and walking headway. Original generic hatchbacks and compact delivery vans supplement regional fictional fleets. Baseline desktop/phone vehicle caps are 220/90 and may reach 280/120 with sustained frame headroom; pedestrian caps may reach 560/180. Light recovery mode remains lower. These are simulation budgets, not guarantees of phone frame rate or measured traffic everywhere.

Rebuild GB data using the official annual CSV zip and `python3 tools/bake-gb-traffic.py ARCHIVE --seed src/data/local/gb-traffic.json --hosted DIRECTORY`. Use `MERIDIAN_GB_TRAFFIC_ZIP` to point the web build at an already-downloaded source. No Google Maps dependencies.

### Civilian vehicle detail and handling
The generic original fleet now includes 12 civilian types (sedan, SUV, pickup, van, taxi, hatchback, compact city van, coupe, station wagon, minibus, truck and city bus). No copied logos or production vehicle meshes. Rounded/tapered body shells, separate neutral windows and grille/trim, doors and handles, plate and lamp housings, and spokes on independently rotating near wheels. The same meshes serve both streamed and offline regions. Only the closest 24 (touch), 48 (desktop), or 10 (light mode) vehicles receive separate animated wheel instances and glowing running/brake lamps; far traffic uses static merged wheels. No hundreds of per-car light sources.

Vehicle-specific approximate mass, acceleration, wheelbase, grip and top speed drive the existing bicycle model; road slope/acceleration pitch and turning bank are visual, not full raycast suspension. Player vehicle contacts use swept oriented body rectangles, reject bridges at different heights, and transfer mass-dependent horizontal momentum; low-speed contacts yield while strong impacts dent or release the existing physics body, preserving separate wreck parts. The interior adjusts for left/right driving side and taller van/bus/truck cabs, with animated needles and steering wheel. Locally generated engine/rev, road/tire/skid and contact sound use the existing lazily unlocked Web Audio mix. These are synthetic game audio and procedural models, not recordings or photorealistic licensed models.

`node --test tests/car-refinement.test.mjs` verifies neutral trim, hub sockets, wheel transforms, light states, collision separation, mass response and cabin variants. Run `node tests/car-refinement-e2e.mjs dist/meridian.html` with Chrome headless for a phone-size mapped Chicago drive and controlled collision. This is not a physical-iPhone performance benchmark.

### Street and airport NPC faces
Nearby citizens and the modeled airport-public-hall passengers use an original shared anatomical face mesh: contoured jaw, cheek and brow, attached ears, bridge/tip of nose, eyelids, sclera, iris and pupils, and separate upper/lower lips. Deterministic per-person facial morphs vary the proportions and resting expressions, and the eye surfaces blink asynchronously. This is stylized low-poly geometry, not scanned identities. The distant crowd meshes retain their existing 478- and 96-triangle silhouettes; the nearby full character (all wardrobe variants) stays under the previous 3,000-triangle budget. No new asset downloads, per-NPC face textures or extra street draw calls.

### Direction boards, motorway exits and road continuity
The game now constructs bounded 3D guide boards along the local road graph. Native names and exit numbers from the vector tile's motorway-junction points are retained; explicit OSM destination and destination:ref tags are used when supplied. Otherwise the board identifies the mapped route or an unambiguous connected named street, never a guessed distant city. An outgoing link must be legal in that direction, connected at the matching height/layer and not shut. Signs are scaled game approximations, not surveyed sign installations, exact sign distances or live directions.
Country palettes are based on official references for US, UK, Germany, France, Japan, Hong Kong, South Africa, Brazil, New Zealand and Australia. Other countries use a generic guide until individually verified. The text retains mapped native names and a second language when provided. No API keys or Google popups. The starter vectors omit OSM destination tags but do contain names, references and junctions; full intercity destination coverage remains data-dependent.

The geometry pass preserves stacked bridge decks on distinct levels, filters near-zero-length edges for traffic and rendering while retaining tiny clipped source features, and uses the same width model for street identification as driving. The offline audit tested all 39 bundled vector tiles with their real network geometry, not every road on Earth. The roads outside the bundled regions are streamed from available open data; exact signage and missing roads require further source verification.

Sources:
- OpenStreetMap motorway junction and destination conventions: https://wiki.openstreetmap.org/wiki/Tag:highway%3Dmotorway_junction and https://wiki.openstreetmap.org/wiki/Key:destination
- U.S. FHWA MUTCD, Chapter 2G: https://mutcd.fhwa.dot.gov/pdfs/11th_Editionr1/Chapter2gr1.pdf
- UK Highway Code: https://www.gov.uk/guidance/the-highway-code/traffic-signs
- German StVO: https://www.gesetze-im-internet.de/stvo_2013/anlage_3.html
- France: https://www.legifrance.gouv.fr/loda/id/JORFTEXT000000829916
- Japan MLIT: https://wwwtb.mlit.go.jp/chubu/kankou/pdf/r2/english.pdf
- Hong Kong Transport Department: https://www.td.gov.hk/en/road_safety/road_users_code/index/chapter_8_the_language_of_the_road/direction_signs_/index.html
- South African Road Traffic Signs Manual: https://www.transport.gov.za/wp-content/uploads/2023/02/V1C4.pdf
- Brazilian DNIT: https://www.gov.br/dnit/pt-br/rodovias/operacoes-rodoviarias/faixa-de-dominio/regulamentacao-atual/743_manualsinalizacaorodoviaria-30-04-2021.pdf
- NZTA: https://nzta.govt.nz/driving-skills/learn-to-drive/roadcode/general-road-code/about-driving/key-driving-skills/motorway-driving
- Main Roads WA: https://www.mainroads.wa.gov.au/technical-commercial/technical-library/road-traffic-engineering/traffic-management/directional-sign-guidelines/directional-signs-sign-face-layout-design-guidelines/

### World visual cleanup: scenery and elevated road topology
- Foliage uses a shared, geometry-keyed road corridor index. Widths come from the same lane geometry used for roads, including multi-lane divided roads, ramps, rail corridors and paths. Cross-tile boundaries are checked; inferred trunks cannot occupy the mapped corridor. Mapped trees are deduplicated and checked for water, buildings and a clear trunk location, rather than blindly placed in travel lanes. Near and distant vegetation both follow the drawn local terrain surface, and distant placement notices newly refined road/building/elevation data without requiring player movement. No extra crowd/plant render capacity was added.
- Street props and lamps recheck current building/water placement after map enrichment. Unsafe mapped lamps are excluded; valid nearby inferred lights remain when only a few mapped lamps survive.
- Modern bridge-chain and mid-air junction matching now separates road/rail/foot modes and explicit levels, checks endpoint proximity, and requires compatible seams, grade and heading before joining neighboring tile decks. Collinear mapped decks at distinct elevations receive vertical clearance, and collapsed road edges do not become circular bridge-floor collision platforms.
- Verified on all 39 source-controlled starter road tiles using corresponding Terrarium elevation rasters: 51,822 road features / 165,945 road segments, seven countries. The previous chain matcher mixed incompatible layers/modes in 92 real chains; the corrected one mixed none. At 21,841 sampled actual wide-road corridor points, the former distant-tree centerline mask would fail to exclude 3,729; the corrected clearance method rejected all 3,729. These are candidate geometry checks, not a claim that 3,729 trees actually existed. All road/deck coordinates and indices were finite and valid. Actual worldwide building details, source gaps, individual tree locations, and measured bridge clearances still require verification.
- Sources remain OpenStreetMap contributors via OpenFreeMap (ODbL), AWS Terrarium elevation, and Wikidata bridge records (CC0); no proprietary imagery or paid credits were used.
When the satellite land-cover service is unavailable, the distant forest now falls back to the loaded OpenStreetMap wood/park/grass polygons (including holes) instead of silently dropping all distant vegetation. Trees still follow the displayed terrain mesh and avoid the mapped road/building/water clearances; no trees are invented for unknown offline areas.
