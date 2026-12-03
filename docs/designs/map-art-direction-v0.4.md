# Three pond destinations — art direction 0.4

Status: Implemented and locally verified after the map-upgrade request on 2026-12-03.

## Delivery contract

All three existing playable maps receive a new versioned panoramic painting and distinct runtime lighting, water and decorative ambience. Garden: cherryblossom dawn, oversized flowering tree/moon gate, floating amber lanterns and petals. Fountain: golden-hour coastal courtyard, civic arch, animated ring jets and festoon bulbs. Tropical: moonlit waterfall garden, pearl moon, cyan water and fireflies. Scene navigation presents real map thumbnails.

Preserve the existing walkable terrain, island/bridge coordinates, toss probabilities, progress and server protocol. Decorative additions have no collision geometry, entitlements or extra gameplay callbacks. Keep original source art; game loads compressed v2 backdrops. Asset preparation must reproduce the v2 selection.

## Rendering design

- `src/themes/atmosphere.ts` owns theme-specific light/exposure/water palettes and bounded ambient counts.
- `src/game/atmosphere.ts` owns one bounded decorative group per scene, using instanced lanterns/droplets, shared meshes and a single point-cloud batch. No additional point lights or post-processing pass.
- Existing environment assembly uses theme lighting and harmonizes sprite colors. Water uses theme sky reflection and a restrained caustic glow.
- Reduced effects freezes ambience and water time, hides motes and droplets, keeps static landmark geometry. Existing OS/user preference propagates through World to Environment.
- Versioned PNGs under `assets/source/themes/<id>/background-v2.png`, compressed JPEGs and metadata under `assets/generated/themes/<id>/`.
- Each backdrop has a consistent terrace baseline and sink of 0.16. Disable the old plaque overlay because the new garden painting does not use the old plaque coordinates.

## Complex-change checklist

Database/migrations: Not applicable. Public/internal network API compatibility: Not applicable. Cross-service behavior: Not applicable. Transactions/concurrency: Not applicable. State machines: Not applicable; only decorative animation time changes. Permissions/secrets: Not applicable. External providers: AI image generation used at authoring time only; no new runtime external requests. Deployment architecture: Not applicable. Irreversible operations: Not applicable; originals retained. Dependent implementation tickets: Not applicable; one coherent map-art iteration.

## Verification required

Build/typecheck, existing gameplay/server suite, bounded-ambience and reduced-effects tests, visual browser inspection of each map and postcard selection. Inspect all generated artwork before shipping. Keep local verification distinct from deployment and business acceptance.

## Image generation

Built-in image generation used, three new opaque panoramas. Exact prompts are in `docs/designs/map-art-prompts-v0.4.json`; generated sources are registered in `assets/CREDITS.md`.

## Observed local evidence

- 71 tests passed across 13 files, including no-extra-light geometry bounds and reduced-motion freezing for each theme.
- Final TypeScript/production build and dist compliance check passed (88 output files).
- Browser inspected Garden, Fountain and Tropical scenes, their new water/lighting and decorative geometry; no shader errors observed. The map postcard button successfully navigated across themes while preserving local progress.
- Side extensions use small, alternating edge sections at their natural aspect rather than stretching a sliver across the full backdrop; central landmarks are not used in these extensions.
- Compressed paintings total approximately 1.6 MB. Original source paintings remain in place; three v2 PNG originals and JPEG derivatives are stored in the repository workspace.
- Local preview available; not committed, CI verified, merged, deployed or business accepted.
