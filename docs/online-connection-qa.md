# Online join and reconnect lifecycle (2026-12-25)

Base f726ef226e2d957e8d7ab886a2aa5b7eae689ec6. No intervening world/Claude commits at inspection. This pass changes only the player-facing connection lifecycle and menu; no shared-world server, movement, map, simulation or graphics feature changes.

## Reproduced bugs
- The saved online preference queued an untracked six-second startup connection. Leaving before the timer fired unexpectedly rejoined and wrote the flag back on.
- A WebSocket that opened but never received a welcome remained in Joining forever. Socket errors had no action; the menu only refreshed on a fixed timer, so slow responses could also leave stale status.
- Room switching retained an old roster; the roster response did not refresh the open menu.

## Fix and tests
Store and cancel startup, retry and handshake timers. A 12-second join timeout closes the stalled socket and exposes a retry/cancel state with the original bounded reconnect delays. Explicit leave resets preference and cancels retries; old socket messages are ignored. Clear stale roster/identity on room change. The menu updates on connection and roster events, not fixed polling delays.

Three regression tests failed on the clean base and pass now: cancel auto-join, timeout/close/cancel retry, delayed welcome/change room/roster isolation. All 725 Node tests passed, and the 33.1 MB standalone builds. Actual 390×844 touch-width browser test uses local fake socket messages through the Online menu: delayed welcome after 1.8s, roster refresh, Leave, second stalled join after 12s, Cancel reconnect, stale message ignored. Both sockets closed exactly once, no retry, online flag false, no stale roster/frame/page errors. No public online traffic, real server load, physical iPhone or PC verification.

Run: npm test; npm run build; CHROME=/path/to/chromium node tests/online-connection-e2e.mjs dist/meridian.html
