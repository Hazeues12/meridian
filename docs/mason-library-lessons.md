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
