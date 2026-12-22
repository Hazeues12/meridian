# Player experience: mission and route continuity (2026-12-22)

Independent of Claude's world, archetype, physics and combat work. This pass changes how existing destinations, missions and rescue calls are selected and followed.

## Confirmed gaps repaired

- The previous HUD could prefer an incidental rescue over a chosen travel route, display a story title with bearings for an unrelated destination, or leave the rescue hazard bar visible on a different objective. An explicitly requested route, story or rescue now has clear ownership; automatic alerts cannot steal an active travel route. Selecting a dispatch call stops autopilot, not the story itself.
- Normal destination arrival used a 600 m threshold even for story clues (40 m). The story now owns its own precise arrival rule. Restored guidance uses the current clue/mission target, not an old waypoint.
- Destinations were transient despite saved story progress. A destination and its owner are now stored with the current game. The player resumes manual guidance after reload; autopilot deliberately never resumes automatically. Cancel Route persists, and fast travel cancels unrelated routes and invalid local rescue tracking.
- The map now shows the selected waypoint and a compact active-route card with cancellation/manual switch. Coordinate results support Fly there and Autopilot, not just instant travel. When stationary, the HUD shows distance/compass rather than an invented ETA.
- Mission abandonment and replacing an in-progress story require a second explicit tap. The Missions panel resumes the current story without resetting it. If an unrelated national alert previously blocked the final confrontation, the existing retry timer now advances when play resumes.
- Completed calls no longer remain pinned; the earlier dispatch regression test intentionally kept using the old tracked ID after the rescue finished. The updated test checks the actual incident until completion and asserts the stale pin is cleared.

## Verification

- 465 unit tests pass (6 new cases), including destination ownership, safe reload, old-save migration, exact story waypoint, separate route control, and the blocked-confrontation retry.
- Standalone full-engine build succeeds. New 390×844 touch-emulated browser workflow passes: start Rising Water, request a real rescue call, select a coordinate waypoint, switch to manual, reload, cancel, resume story and reload, check accidental abandon/switch confirmation, fast travel without resuming old autopilot. No page errors.
- Existing desktop + phone dispatch test verified 12 and 8 rescued civilians respectively.
- Existing full autopilot test flew New York to Philadelphia (~130 km) and descended in 85 game seconds.
- Existing mission test verified contact → three traces → Halcyon alert, Gridlock's two boss phases, Mire and Halcyon behavior. Basalt's tall-building walking target assertion fails identically on both the previous exact build (fb894afc tree) and this candidate in the standalone Houston sequence: `walking:-1` with boss present. This is a pre-existing combat/terrain-stream fixture or gameplay gap, not evidence of a new mission-guidance regression. The suite stops there so Vesper is **not** verified by that run. Claude's combat/world work should evaluate the nearby tall-building availability and its target fallback; no change to that mechanic in this patch.
- Browser tests are emulated viewports, not physical iPhone/controller hardware. Gameplay, source data, hero progression rules and renderer budgets remain unchanged.
