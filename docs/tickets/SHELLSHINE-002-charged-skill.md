# SHELLSHINE-002 — 投币充能的 Ripple Burst 与降低特效

- Type: AFK vertical slice
- Status: Locally verified (not committed, CI-verified, merged, deployed, or business-accepted)
- Parent Spec: `docs/specs/turtle-shellshine-v0.1.md`, Version 0.1, Approved
- Technical Design: `docs/designs/turtle-shellshine-v0.1.md`, Version 0.1, Approved
- Target repository/workspace: `Wishell`
- blocked_by: `SHELLSHINE-001`

## End-to-end delivery behavior

At 15 shine, the player's regular coins gain a passive trail. At 30 shine, a ready Ripple Burst button and `R` shortcut appear. Using it performs one normal toss with an enhanced visual, consumes charge, and five later normal tosses refill it. A persistent Reduce effects control and the system motion preference replace moving flourishes with static readable feedback.

## Acceptance criteria

- Streak rank adds a bounded passive trail without changing toss count, landing, hit, or wish behavior.
- Ripple Burst is ready on first unlock, uses the normal toss path, and consumes persisted charge at release.
- Exactly five later completed normal local tosses refill charge; the enhanced toss does not charge itself.
- Radiant/Star ranks progressively enhance aura and visual-only afterimages without adding flights, land callbacks, hit checks, or counters.
- HUD/button/keyboard states expose locked, charging, ready, busy, and out-of-zone states accessibly.
- Operating-system reduced motion and a persistent in-game Reduce effects setting disable trails/afterimages/flashes while retaining text/static state.
- Transient effects obey configured particle caps and reuse shared geometry/materials where practical.

## Out of scope

- Multiplayer relay, competitive effects, new rewards, new art/audio downloads, cloud persistence.

## Expected verification evidence

- Unit tests for charge transitions and reduced-effects selection.
- Existing test suite, typecheck, and production build.
- Browser evidence for normal trail, skill charge/refill, maximum-rank flourish, and reduced mode.

## Authorization boundary

May edit client toss flow, effects, HUD/input, local preferences, configuration, tests, and related docs. Must keep one real toss/one landing callback and must not change hit probability, reward selection, or server statistics.

## Verification evidence — 2026-12-03

- Browser: Ripple unlocked at 30, activation changed the HUD to `0/5`, five normal tosses restored readiness, and Reduce effects persisted/toggled.
- Automated: progression/charge boundary tests; full suite 59/59 passed; production build passed.

