# Player experience: input safety and controller compatibility (2026-12-22)

Independent of Claude's movement, powers, archetype and world changes; this updates the existing keyboard/mouse/touch/Gamepad input bridge rather than changing game physics.

- Losing focus or switching apps releases held controls, queued actions, mouse deltas/buttons and analog touch axes. Losing mouse pointer-lock releases mouse fire.
- Sliders, buttons, text and selection controls keep native keyboard behavior rather than also triggering gameplay. Escape still closes game menus. Mousewheel events in overlays no longer change flight speed.
- The standard Gamepad A button now generates a one-time jump in addition to held climb. Right stick provides manual look regardless of frame rate and cancels autopilot exactly as mouse look does. Partial or blocked controller APIs no longer produce invalid movement or errors. Disconnect/reconnect clears button history.
- Remapping keys clears the previous held actions, eliminating a stuck movement when a held key is remapped.

Verification: all 459 unit tests passed, including 6 new input tests; standalone full-engine browser build passed; simulated standard gamepad exercised manual autopilot interruption and limited axes in the actual game; existing landscape phone touch test passed all 9 checks, including independent two-finger stick/climb, release, camera drag, touch fire and menu/map. No browser page errors in those checks. A physical controller and physical iPhone are not tested; this does not introduce a new action system.
