# Meridian — street-life detail pass · 22 December 2026
The four owner-provided photographs suggest sculptural projecting neon signage,
illuminated rooftop lettering and busy, legible street crossings. They are visual
references only: no pixels, commercial logos or real proprietary artwork are copied.

## Implementation
- Existing mapped-business façades now have three stable, original treatments:
  painted boards, neon-outline lettering, and metal/channel names. Neon uses the
  existing texture array, not a new point light for every shop; the sign's hours
  still affect its nighttime brightness.
- Upright vertical letters (including Latin and CJK) on projecting blade signs,
  with wall brackets in the shared bounded support batch. One eligible ground
  floor sign per placement and neighboring-building clearance checks.
- Suitable tall mapped hotel/office footprints can get supported illuminated
  crown nameboards, attributed to their existing fictional business names.
  Roof supports require a nearly level supporting roof. Roof positions are estimates, not claims of real-world signage or exact roofs.
- Early browser screenshots exposed detached signage during city streaming. Shop signs and building-mounted ads now require the building to actually be present in the rendered cell; crossing paint waits for rendered road detail.
- Hot-district ad fallback uses existing fictional brands rather than internal
  IDs. Existing screens and civic signs remain.
- Appropriately wide, walkable, non-grade-separated signal road approaches get
  white crossings and inbound stop lines. Crossings originate on actual local
  road arms, not the average intersection centre; follow the road class width
  and near-terrain triangle grid. Short segments, private, motorway, ramp,
  rough and non-walkable approaches are skipped. Left/right driving affects
  the stop line. One batched mesh, at most 36 approaches on low-power devices
  and 100 elsewhere. Existing traffic signals and NPC timing remain intact.
  Crossing paint is inferred, not a globally surveyed inventory. This does not
  reproduce the exact Shibuya scramble layout or add diagonal crossings.

## Research sources
- [Three.js InstancedMesh docs](https://threejs.org/docs/pages/InstancedMesh.html)
  and [DataArrayTexture docs](https://threejs.org/docs/pages/DataArrayTexture.html).
- [Japan MLIT Tokyo Port guide](https://www.mlit.go.jp/kankocho/cruise/detail/018/)
  identifies Shibuya crossing; use it for future location-specific reference.
- [FHWA MUTCD 11th edition, Part 3](https://mutcd.fhwa.dot.gov/pdfs/11th_Edition/part3.pdf)
  describes high-visibility bar/ladder crosswalk markings as design reference.
  The simulation is not a surveyed or certified traffic-control engineering model.
- Existing OpenStreetMap / OpenFreeMap road and named-business data and
  Overture mapped signal packs retain existing data attribution.

## Verification
Unit suite: 488 passed; added five checks covering actual arm alignment,
stop side, exclusions, terrain anchoring/cap and stable, upright sign art.
Hosted local build road-source audit retained 19,396 / 19,396 qualifying
features in 56 test tiles; full production build retains its fail-on-omission gate.
Physical iPhone and every Earth city remain unverified.

Phone-size hosted local browser (390×844, WebGL): NYC 36 crossing
approaches / 2,130 vertices; Tokyo 35 / 2,220 vertices. All vertices finite
and attached to loaded road cells. New York showed 19 shop boards and 60
screens; Tokyo 8 boards and 34 screens at the measured frame, with four neon
boards including an actual tall Japanese-letter sign. No page or shader errors.
The corrected Tokyo scene now draws buildings behind signage; some signs
can be legitimately occluded by foreground buildings. Visual fidelity is
still stylized, not photorealistic. Original sources remain unchanged.
