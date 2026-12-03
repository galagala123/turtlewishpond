# SHELLSHINE-003 — 多人阶位展示与技能转发保护

- Type: AFK vertical slice
- Status: Locally verified (not committed, CI-verified, merged, deployed, or business-accepted)
- Parent Spec: `docs/specs/turtle-shellshine-v0.1.md`, Version 0.1, Approved
- Technical Design: `docs/designs/turtle-shellshine-v0.1.md`, Version 0.1, Approved
- Target repository/workspace: `Wishell`
- blocked_by: `SHELLSHINE-002`

## End-to-end delivery behavior

Nearby players see another turtle's coarse Shellshine aura and server-accepted Ripple Burst flourish, while raw shine and local charge remain private. The server sanitizes optional protocol fields, recalculates the normal hit, increments the real coin count once, and prevents repeated remote flourish spam until five accepted normal tosses recharge it.

## Acceptance criteria

- Optional coarse tier and flourish fields are backward-compatible and whitelist-sanitized; missing/invalid values become tier 0/no flourish.
- Raw lifetime shine and local skill charge never enter the protocol.
- One Ripple Burst request produces at most one accepted toss, one canonical hit calculation, and one `todayCoins` increment.
- After a relayed flourish, the server requires five accepted normal tosses and the configured minimum interval before relaying another flourish.
- Blocked players produce no visible aura/trail/burst for the blocker; distant remote transient flourishes are culled.
- Local multi-tab behavior handles the optional fields consistently enough for development verification.
- Older-style messages without new fields still pass server integration tests.

## Out of scope

- Server-verified entitlement, stable identity, cloud saves, leaderboards, database changes, deployment architecture changes.

## Expected verification evidence

- Server integration tests for field sanitization, hit/count invariants, charge gate, and compatibility.
- Two-client browser evidence for remote tier/flourish, blocking, and distance culling.
- Existing test suite, typecheck, production build, and a high-player transient-object sanity check.

## Authorization boundary

May edit protocol types, connection normalization, WebSocket validation/rate state, multiplayer rendering, tests, and related docs. Must not transmit raw progression, weaken existing toss validation, introduce persistence/identity, or modify approved Spec/Design behavior.

## Verification evidence — 2026-12-03

- Browser: two local tabs saw two ranked turtles and relayed the enhanced toss without exposing raw progress through peer state.
- Automated: server tests cover tier sanitization, one-count invariant, canonical hit path, and five-toss remote flourish recharge; full suite 59/59 passed.

