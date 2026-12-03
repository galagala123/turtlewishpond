# Turtle Awakening — playable iteration 0.2

Status: Approved for a local playable iteration by the product request on 2026-12-03.
Parent: Shellshine Spec/Design 0.1. This addendum supersedes their cosmetic-only interaction and single-aura budget where specified below.

## Scope and acceptance

- Keep existing browser progress and 5/15/30/60/100 thresholds. At 5 the turtle gains a crystal crest, at 15 large translucent water wings, and at 30 a larger crown and a pond-wide Ripple Burst. Higher ranks amplify the silhouette.
- Add happy hop/landing reactions and a readable next-form preview. Reduced effects uses static forms and text.
- Add three clearly marked bloom targets on each bank side. Clicking a target from the toss zone aims one normal coin at it; existing button/Space still uses normal random landing. Aimed hits use the same server-side geometric hit calculation. Bloom completion is a local presentation goal, has no additional shine, currency, wish quality, or rewards, and is reset after all three bloom.
- Ripple Burst reveals a bounded, timed wave of flowers across the water, without additional toss messages or land callbacks. Targets and flowers are procedural code-native geometry.
- Preserve one toss/one shine/one server count, blocking, network compatibility and local persistence. Newly rendered effects observe viewer reduced-motion settings and remote distance culling.

## Contracts

Database/migration: Not applicable. API: Not applicable; no new protocol fields. Existing coordinates carry aimed landings. Cross-service behavior: existing server rechecks hit. State: local bloom mask and a short-lived presentation sequence, no durable entitlement. Permissions/secrets/providers/deployment/irreversible operations: Not applicable.

## Verification

Rank and charge regressions; aim-target geometry/three-target reset; single landing callback; bounded celebration cleanup and reduced motion; typecheck, tests, build, browser observation of full forms and bloom response.

## Local verification evidence — 2026-12-03

- 65 tests passed across 12 files, including bloom geometry/distinct-target counting, single enhanced landing callback, bounded flower tide cleanup, and immediate reduced-effects handling.
- Production build (including TypeScript checking) and dist compliance check passed.
- Browser observed crown/water-wing silhouette, target button and 1/2/3 keyboard aiming, three-pad completion, flower tide, happy hops, and Ripple Burst triggering the same flower tide.
- Raised the railing camera to show the interaction area; added accessible numbered aiming buttons in addition to water-surface clicking.
- Implemented and locally verified only. Not CI verified, committed, merged, deployed, or business accepted. Local development service remains available for product review.
