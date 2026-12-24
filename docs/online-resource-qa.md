# Online avatar lifecycle: stability pass, 2026-12-24

Base: 4cf1be53de35fd0aed8e8ab926374a1d4c21ec55. Latest Claude app, multiplayer, regional and world rendering changes retained.

## Reproduction and fix
The new online system removed remote hero meshes but disposed only the cape geometry and skeletons. Individual costume meshes/materials and other private visual resources remained registered with Three.js. The local costume change also disposed geometry but not old materials. Distinct ownership is important: the sculpt geometry cache is shared between avatars, while costume parts, materials, capes and skeletons belong to each avatar.

A small teardown helper detaches owned scene roots and disposes each unique geometry/material/skeleton once. Shared sculpt geometries survive. The online departure, distance cull, look update and disconnect paths use the same existing teardown. Old costume resources are freed on look changes. No changes to world data, player movement, remote protocol, server, game features or defaults.

## Evidence
- New resource lifecycle tests failed on clean base (owned geometry and costume material disposals missing); both pass with the fix. Five repeated remote removals, one repeated call per object, and costume changes exercise shared/owned resource handling.
- All 722 Node tests passed; standalone HTML built at 33.1 MB.
- Actual game rendered with Chromium/SwiftShader at emulated 390×844 touch viewport. Six local simulated peer joins and departures; no public matchmaking/network messages. Existing renderer geometries after each departure:
  - Base: 143, 150, 157, 164, 171, 178 (seven leaked per cycle).
  - Fixed: 132, 132, 132, 132, 132, 132 (stable plateau).
  - During each fixed peer appearance: 140. The avatar remained visible before departure, label and root cleanup worked, the player's shared torso mesh remained intact, and no frame or page errors were reported.
- Run: npm test; npm run build; CHROME=/path/to/chromium node tests/online-resources-e2e.mjs dist/meridian.html
- This is a concrete GPU geometry churn fix, not proof of overall FPS or physical iPhone/PC performance. No live shared server load/real player activity tested.
