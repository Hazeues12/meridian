# Graphics reset diagnostics (2026-12-27)
Base: 8860021cee2e8b4a1a8d7f60059aae37d714eec3. Preserves the three subsequent world/rendering changes after the scan recovery release.

## Observed defect
At WebGL context loss CrashWatch records a failure and enables lighter mode. The existing restored event resumed gameplay, but left the failure set permanently. A normal close/reload after successful restoration was consequently counted as an unexpected close, confusing stability diagnosis. The base build in Chromium (390×844, software WebGL, actual WEBGL_lose_context) showed failure "webgl-context-lost" after restoration, zero recovered records, and recovery tier 2.

## Change
A matching recovery clears precisely the graphics-context failure and retains one recovered incident in the bounded five-entry local diagnostics. Recovery mode stays active; normal closing is clean; unresolved/fatal frame errors still count as failures. Options distinguishes recovered graphics resets from unexpected closes. No world, art, or gameplay changes.

## Verification
- All 756 Node tests passed (one added regression).
- Baseline actual loss/restoration test failed at retained failure marker; candidate passed real loss, restore, diagnostic, normal reload and no duplicate incident. Candidate had zero page errors and tier 2 after restore.
- Standalone local browser test: `CHROME=/path/to/chromium MERIDIAN_TEST_ROOT=dist/candidate node tests/crash-recovery-e2e.mjs`.
- Physical PC/iPhone, actual GPU driver reset and simultaneous tabs remain unverified. This addresses false crash diagnostics, not every cause of a real crash. Multi-tab crashwatch test was inconclusive on the previous base.
