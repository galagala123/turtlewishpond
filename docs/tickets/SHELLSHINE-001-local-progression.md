# SHELLSHINE-001 — 本机永久成长与首档龟龟灵光

- Type: AFK vertical slice
- Status: Locally verified (not committed, CI-verified, merged, deployed, or business-accepted)
- Parent Spec: `docs/specs/turtle-shellshine-v0.1.md`, Version 0.1, Approved
- Technical Design: `docs/designs/turtle-shellshine-v0.1.md`, Version 0.1, Approved
- Target repository/workspace: `Wishell`
- blocked_by: None

## End-to-end delivery behavior

A player sees a Shellshine goal in the HUD, gains one browser-local lifetime shine when each self-thrown coin lands, keeps that progress across reloads/themes, and visibly unlocks the Glimmer aura on the fifth toss. The existing daily Mine and server total remain separate.

## Acceptance criteria

- A versioned, validated local record stores lifetime shine and skill charge; an absent record seeds lifetime shine once from the current same-day `myCoins` value.
- Rank derivation for `0 / 5 / 15 / 30 / 60 / 100` is pure, configured, and unit-tested at boundaries and invalid inputs.
- HUD shows current shine, next rank, and accessible determinate progress before the player's second toss.
- The fifth completed local toss unlocks a persistent Glimmer aura and non-blocking announcement exactly once.
- Reload restores progress/aura; local storage failure degrades to in-memory progress without blocking tossing.
- Existing daily Mine and server `todayCoins` semantics do not change.

## Out of scope

- Passive coin trails, Ripple Burst visuals/input, remote rank visibility, cloud sync, accounts, random rewards, new art assets.

## Expected verification evidence

- Unit tests for rank/progress/storage migration.
- Existing test suite, typecheck, and production build.
- Browser evidence showing HUD progress, fifth-toss unlock, and reload persistence.

## Authorization boundary

May edit local progression, HUD, turtle rendering, configuration, tests, and related docs. Must not add network fields, accounts, analytics, paid/random mechanics, or modify approved Spec/Design behavior.

## Verification evidence — 2026-12-03

- Browser: Shellshine HUD/rank panel rendered; fifth toss unlocked Glimmer aura; reload restored total and aura.
- Automated: `tests/shellshine.test.ts`; full suite 59/59 passed; production build and dist compliance check passed.

