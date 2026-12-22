# Player experience: local save and recovery (2026-12-22)

Workstream separation: Claude is working on world fidelity, signs/interiors, roads/bridges, materials/lighting, ocean, NPC/economy, archetypes/skill tree and gameplay physics. This pass is on player-facing persistence and failure recovery, keeping the existing save schema and avoiding changes to those simulation/data systems.

## Confirmed defects and repairs

- The pasted-code and file-load buttons wrote new progress and scheduled a reload, but the outgoing game saved its old state on `pagehide`. Reset had the same defect. Both now freeze saves once the storage transaction succeeds; an unsuccessful transaction does not reload or claim success.
- A malformed primary save formerly returned a new game immediately. A rolling previous valid snapshot is now retained; it is never replaced with malformed primary data. The player can explicitly restore that snapshot from Options. Reset deliberately clears both local snapshots.
- A corrupted or missing character record could bypass validation and fail boot. Validate its required shape and repair known fields without deleting optional subsystem progression. Storage failure and recovery notices are displayed. The export box works when clipboard permission or the clipboard API is unavailable.
- A non-array crash log could throw while starting CrashWatch. The log now falls back to an empty list, and lighter mode is read safely when local storage is blocked.

## Verification

- `npm test`: 453 passing tests, including four added cases for backup recovery, reset/quota behavior, character migration and preservation of optional progress.
- `npm run build -- --artifact`: standalone browser build, no build errors.
- `CHROME=/path/to/chrome-headless-shell node tests/save-recovery-e2e.mjs` at 390×844 mobile viewport: a failed import keeps the current game; real import/reload preserves new character/progress; previous save restored through menu; malformed primary recovered after reload; reset wipes both keys without resurrecting the outgoing session. No reported page errors.
- These checks are on an isolated test browser profile, not a real iPhone or user save. Backups are local and bounded; browser-wide storage deletion can still discard both, so keep export files for portable backup. If quota prevents an optional backup, the primary save can still succeed. Concurrent tabs may still contend (future work); no account-based save sync.
