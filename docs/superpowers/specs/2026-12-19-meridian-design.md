# Meridian — Design (working title)

Date: 2026-12-19 · Owner: Hazzybae (Earland Mason) · Status: approved in chat ("lets do it … push this game to its limit … everything we put into one game")

## Intent and why
A browser 3D open world where you play a Superman-class hero on the **real Earth**: real terrain, real coastlines and borders, and real city layouts (real building footprints and heights, real streets). GTA-style freedom: no mission rail, you choose what to answer, you can wreck things, and the city remembers. Personal playable prototype, not a public release (stated "I think" reading, not contradicted).

"Everything we put into one game" = one world, one save file, every earlier project plugged in as a **system module**.

## Goals
1. A playable loop that works cold: start → fly → choose an incident → feedback → next objective → save → reload → resume (Mason Library, Game dev §1).
2. Flight that feels great over real terrain; speed tiers up to a global "travel" speed.
3. Systemic sandbox: powers, destruction and physics produce the "do almost anything" feel, not authored content.
4. One Consequence Memory save schema that every system reads and writes ("power remembers", Young Blood).
5. Real data baked into the build so it runs offline and can be verified here.
6. Honest status: every system is labelled live / partial / stub in-game and in the README.

## Non-goals
- Full-planet city detail. New York is the dense slice; other places are real terrain plus labelled procedural stand-ins.
- Multiplayer, mobile-perfect controls (touch works, not tuned), photoreal art.
- Streaming live map tiles at play time (the elevation host has no CORS; baked instead).

## Anti-goals (would be a failure even if it "works")
- A blank screen when WebGL/data fails (must fall back and say so).
- Procedural stand-ins passed off as real data.
- One giant file (alt-history lesson): modules, bundled for delivery.
- Invented borders or coastlines (Forge of War lesson): only real data.
- "Fixed" claims without a test.

## Constraints
- Superman, the S-shield, Metropolis and the Daily Planet are DC's: **original hero** with the same power set (default codename placeholder in `src/config/hero.js`, trivially renamed/reskinned).
- Browser-first, WebGL via three.js; software-GL in the build sandbox (2 CPU, no GPU), so perf is checked by frame-stepped tests, not claimed for mobile.
- Single deliverable: one self-contained HTML (works from file://), data baked in.
- Data licences: Natural Earth (public domain), OpenStreetMap via OpenFreeMap (ODbL, attribution shown in-game), AWS Terrain Tiles (attribution shown).
- No token/credit metering (alt-history stated). AI flavour, where used, always has an authored fallback.

## Approaches considered
| | What | Trade-off |
|---|---|---|
| **A. three.js + baked real data (chosen)** | Own engine; bake NYC vectors, elevation, coastlines, borders into the build | Fully destructible/hackable, offline, testable here. Costs: I write streaming/LOD/physics myself; only baked places are real-detail |
| B. CesiumJS + photorealistic 3D tiles | Streams Google-grade global mesh | Best look, whole planet. Needs API key and online, can't destroy the mesh, ToS limits; can't be tested here |
| C. Unreal/Unity | Native engine | Best visuals/physics. Not browser-first, can't be built or tested in this environment |

Chosen: **A**, because destruction + systemic sandbox are the game, and it's the only option I can verify end to end.

## Decided by the user
- First slice: **New York** ("go" default; no city named).
- Original hero (default), own characters can be dropped in.
- Everything-in-one-game scope.

## Systems (one module each, one save)
| Module | Source of the idea | Status target this build |
|---|---|---|
| core: save schema, clock, bus, selfCheck, error boundary | Mason Library | live |
| world: real terrain, NYC city, water, roads, parks, sky/day-night, weather | Experiments 041–046 | live |
| hero: flight tiers, ground mode, cel-shaded avatar, physics cape | Experiments 018–022 | live |
| powers: strength/throw, heat vision, freeze breath, super-hearing, x-ray | Superman fantasy | live |
| destruction + rigid-body debris, building damage/collapse | GTA feel | live |
| ambient life: traffic, pedestrians | GTA | live (basic) |
| incidents: 3-phase (Recon / Intercept / Aftermath), fires, crashes, collapses, storms, flood, hostage, villain | Neo Soul City combat | live |
| reputation: public trust, rumor engine, news ticker, district memory | Neo Soul City + Young Blood | live |
| world crises on real borders, option cards, advisor | Pax Historia / alt-history game | partial |
| military threats: armour/air with component damage, penetration vs slope | Forge of War | partial |
| civilian life: apartment, job, ticks, secret-identity heat | Neo Soul City (BitLife) | partial |
| fortress + companion, repair/crafting | Dust survival RPG | stub → partial if time |
| radio: procedural stations + slot for own music files | Young Blood radio | partial |
| Primordia (deep-time ecology), Seeker's Codex powers | — | not wired (no honest fit yet); extension slots exist |

## Left to the builder
Exact tuning numbers, particle looks, UI layout details, procedural city stand-in style, the incident/rumor content text.

## Verification
Node unit tests for pure systems (save, reputation, incidents, damage math, projection), plus a headless-Chrome run: no console errors, frames render, scripted play (fly, use each power, trigger and finish an incident, save, reload, resume) with screenshots. Source-only vs mock vs browser vs real-device results reported separately.
