# Offline and first-play reliability — 2026-12-22

Preserves the shared 3D engine, maps, Claude's world simulation and user saves. Only the offline distribution/cache controls and first-play copy/name rendering changed.

## Improvements
- The opt-in hosted offline pack now includes the existing game shell, worldwide overview and launch map packs plus all 111 supplied street-furniture data groups and 62 planet/space textures already shipped by the game. These are existing local game assets, not new third-party downloads, a complete Earth map or live data.
- Download in bounded batches; a failed installation must not activate an incomplete version. An existing installed version remains available during a failed update. Readiness checks count missing files. If device storage evicts files, Repair offline pack fetches only the missing files, keeping the valid ones and player progress. Normal online play can also restore a missing shell asset.
- World Map shows pinned local map usage separately from supplemental building tiles. Confirmed Clear saved areas removes only this game's pinned map data. The rolling map cache, offline game pack, other site scopes and character/save storage are deliberately kept. The device can still evict data later.
- New hero creation now presents device-appropriate first-play instructions, uses the actual touch power names, and preserves names containing HTML-sensitive characters on rerender.

## Local verification
- 478 automated tests pass, including missing-file detection, failed and successful repair, and scoped pinned-cache clearing.
- Locally built hosted fixture includes original launch maps, Japan and South Africa starters, and all existing street/texture files. Optional world-arrival, admin, expanded-name and GB traffic build feeds disabled for this fixture (production CI retains its normal full build). Offline shell manifest: 287 files, 51.89 MB uncompressed stored assets.
- Browser test `tests/offline-play-e2e.mjs` exercises first hero creation, interrupted initial download, retry, cache eviction, repair, airplane-mode-style browser network loss, reload, Tokyo mapped streets/buildings and scoped clear. Actual device/Safari storage and offline install behavior are not certified.
- Full detailed worldwide offline travel requires per-area map downloads; unvisited/unbundled areas have global overview only. Online photos, remote feeds and some name/traffic/extra building records are not guaranteed offline.

Expanded browser run passed with the real service worker: interrupted download was rejected and its staging cache removed; retry verified 287 files; intentional eviction repaired; network-disabled reload restored the named hero; Tokyo, Chicago, London, Nairobi, São Paulo and Sydney each loaded mapped roads and 3D buildings offline. Saving the Tokyo area while offline pinned four actual available local tiles (not a complete neighborhood), and confirmed clearing left the hero and game pack intact. No page errors in the run. Future optimization: incremental offline pack updates could reduce repeat download bandwidth on frequent game releases.
