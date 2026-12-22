# Player menu and accessibility pass — 2026-12-22

Scope: the existing Meridian engine and Claude's world simulation are unchanged. These changes apply to the shared world menu/map everywhere; they do not establish geographic coverage or verify every destination.

## Fixes
- Native checkboxes use boolean DOM attributes; unchecked preferences no longer masquerade as checked.
- Menu and map have labelled dialog semantics, visible keyboard focus, Tab/Shift+Tab containment, Escape close, and focus restoration after tab rerender or returning to play. Text input and menu key presses do not leak into game movement or mute. Pending key rebind and held movement/powers are cleared when leaving the menu; touch controls synchronize immediately.
- Phone menus have safe-area padding, 44 px minimum interactive targets, dark readable form inputs, wrapping rows, and a locally scrolling threat table. Larger text survives reload and is offered before the longer list of options. Advanced external keyboard bindings remain available on touch devices.
- Controls includes the current training step, skip/replay, and the actual selected hero's touch-button labels. Quick actions remain alongside the existing keyboard/controller legend.
- The file picker is keyboard accessible via a native button. Save-code input and sliders have accessible names.

## Verification
- 465 Node tests and the standalone HTML build passed.
- Real desktop and 390×844 emulated touch browser: menu, focus boundaries, active tab, held input release, text-entry isolation, map, resume and larger text persistence passed. All 15 menu tabs fit the tested phone width without page-wide horizontal overflow under larger text; threat table can scroll locally. Reviewed phone screenshot.
- Existing touch flight/menu checks and player mission/navigation browser exercise also run.
- This is browser emulation, not a physical iPhone or assistive-technology certification. Future passes: offline install/recovery, actual first-run onboarding, smaller-screen and screen-reader/device QA.

## Compatibility with Claude's new world build
Reapplied this narrow UI patch onto upstream c8ea62014c835aae790775f85c1c80c99b9e46dc after Claude published the living-world changes. No map packs, world simulation, hero skill logic or other Claude work was overwritten. Merged build: 477 automated tests pass, 17.6 MB standalone build, exact browser desktop and phone menu regression (no horizontal overflow) passed. An earlier save-recovery browser run timed out on navigation; the diagnostic rerun passed all four checks on both the prior upstream and the candidate. No persistent save regression reproduced.
