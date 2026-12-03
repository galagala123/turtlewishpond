# 龟龟灵光成长系统（Shellshine）技术设计

- Version: 0.1
- Status: Approved for implementation — paired with Spec 0.1
- Date: 2026-12-03
- Parent Spec: `docs/specs/turtle-shellshine-v0.1.md`
- Target workspace: `Wishell`

## 1. Summary

Add a browser-local lifetime progression domain, procedural turtle cosmetics, a toss-charged enhanced toss, and two optional multiplayer protocol fields. The design deliberately keeps raw progress client-side and keeps the server authoritative only for the existing meaningful shared facts: accepted toss count and hit result.

The change is additive. Old messages without the new optional fields remain valid, and older clients ignore fields they do not know.

## 2. Current seams

- `src/main.ts` owns the current local daily `myCoins` counter and turns `World.onSelfToss` into HUD updates.
- `src/game/world.ts` owns toss eligibility, local/remote toss playback, message handling, and near-effect filtering.
- `src/game/turtle.ts` owns each turtle's render group and animation state.
- `src/game/effects.ts` owns coin flight and splash effects.
- `src/ui/hud.ts` owns counts and action controls.
- `src/net/protocol.ts` defines `PlayerState` and `TossEvent`.
- `server/index.ts` validates toss locations, recalculates hits, rate-limits tosses, increments the daily count, and relays the canonical toss.

The new module boundaries follow those existing responsibilities instead of placing progression logic in rendering or HUD code.

## 3. Proposed modules

### 3.1 `src/progression/shellshine.ts`

Pure domain module containing:

```ts
export type ShellshineTier = 0 | 1 | 2 | 3 | 4 | 5

export interface ShellshineRank {
  tier: ShellshineTier
  id: 'plain' | 'glimmer' | 'streak' | 'ripple' | 'radiant' | 'star'
  threshold: number
  label: string
}

export interface ShellshineProgress {
  schema: 1
  lifetimeShine: number
  rippleCharge: number
}

export function rankFor(total: number): ShellshineRank
export function progressToNext(total: number): { current: number; target: number | null; remaining: number }
export function increment(progress: ShellshineProgress): ShellshineProgress
```

Threshold data lives in `GAME.shellshine.ranks`; presentation labels live with the domain definition or a future content/i18n layer, not inside the HUD.

### 3.2 `src/progression/shellshine-storage.ts`

Small adapter around the existing safe `load`/`save` functions:

- Loads and validates `progression.v1`.
- Performs one-time seeding from same-day `myCoins` only when the new record is absent.
- Persists after each completed self toss.
- Exposes no network behavior.

### 3.3 `src/game/shellshine-visuals.ts`

Owns procedural persistent and transient turtle visuals:

- `ShellshineAura` attaches to `Turtle.view` and updates from a coarse tier.
- Materials/geometries are shared by tier where possible.
- Tier 0 removes/hides the aura.
- The renderer reads a `reducedMotion` flag and substitutes static states.

This keeps `Turtle` responsible only for attaching/updating/destroying the visual helper, not for milestone logic.

### 3.4 Extend `src/game/effects.ts`

Introduce an effect style rather than branching on progression throughout the flight loop:

```ts
export type TossFlourish = 'none' | 'ripple_burst'

interface CoinStyle {
  trail: 'none' | 'short' | 'long'
  flourish: TossFlourish
  tier: ShellshineTier
  reducedMotion: boolean
}
```

`throwCoin` accepts `CoinStyle`. Trail points and burst particles use pooled meshes or a single `THREE.Points` batch. Phantom coins are trail/afterimage samples and never create additional flights or landing callbacks.

### 3.5 `src/ui/shellshine-panel.ts`

Owns the rank detail popover/list. `Hud` owns only the compact pill, progress bar, and skill button wiring.

## 4. Configuration

Add to `src/config/game.ts`:

```ts
shellshine: {
  storageSchema: 1,
  maxStoredShine: 10_000_000,
  ranks: [0, 5, 15, 30, 60, 100],
  skillUnlock: 30,
  skillChargeTosses: 5,
  remoteFlourishMinIntervalMs: 8_000,
  remoteEffectRadius: 22,
  particleCaps: { regular: 16, burst: 60 },
}
```

The rank labels and visual recipes are typed alongside the thresholds so reordering or deleting a tier fails type checking/tests.

## 5. Client data flow

### 5.1 Boot

1. `main.ts` loads validated `ShellshineProgress` after loading the existing `myCoins` value.
2. If absent, the storage adapter seeds it from today's local coin count and persists it.
3. The derived tier is passed into `World` construction and into the HUD.
4. The initial self `PlayerState` includes the coarse tier.

### 5.2 Regular toss completion

1. `World.toss()` snapshots the current self tier and builds a normal toss style.
2. The coin lands; the existing landing callback runs exactly once.
3. `WorldEvents.onSelfToss` becomes `onSelfToss({ hit, flourish })` but remains a single callback per completed coin.
4. `main.ts` increments both the existing same-day `myCoins` and the lifetime Shellshine record.
5. It derives old/new tiers, updates HUD and `World.setSelfShellshineTier(newTier)`.
6. If the tier changed, `World` triggers the local unlock visual and sends a dirty player state so peers see the new coarse tier.

### 5.3 Ripple Burst

1. HUD or `R` calls `World.rippleBurst()`.
2. `World` checks normal toss preconditions, Shellshine tier, and that local charge is `5 / 5`.
3. It calls the same internal toss builder with `flourish: 'ripple_burst'`; no separate counting path exists.
4. Charge is persisted as `0 / 5` on the configured release frame.
5. Each later completed normal local toss increments charge by one; the flourish toss does not charge itself.
6. The server accepts one toss, recalculates one hit, increments `todayCoins` once, and decides whether the flourish may be relayed from its own per-connection normal-toss charge.
7. The local client plays the requested flourish; remote clients play only the server-canonical flourish field.

Refactor `World.toss()` and `World.rippleBurst()` through one private `startToss(flourish)` function so counting, animation, networking, and landing cannot diverge.

## 6. Protocol changes

Add optional fields:

```ts
export interface PlayerState {
  // existing fields...
  shellshineTier?: 0 | 1 | 2 | 3 | 4 | 5
}

export interface TossEvent {
  // existing fields...
  flourish?: 'ripple_burst'
}
```

Rules:

- Missing `shellshineTier` means tier 0.
- The server clamps/normalizes the tier to an integer in `0..5` before storing/relaying player state.
- Missing/unknown `flourish` means no flourish.
- After relaying a flourish, the server requires five accepted non-flourish tosses before it relays another; it also applies the short configured minimum interval.
- The server never receives raw shine or trusts tier as an entitlement.
- `LocalConnection` follows the same field normalization where practical so local multi-tab testing matches WebSocket behavior.

Compatibility is additive at the JSON level. A mixed deployment may temporarily show tier 0 or a normal toss on older clients, but toss counting and hits remain compatible.

## 7. Server state and concurrency

Extend the per-connection server record with `flourishCharge` and `lastFlourishAt`, both in-memory and scoped to the connection. A new connection starts with a ready flourish because the server cannot verify browser-local persistent charge. After one relayed flourish, charge becomes zero; each accepted normal toss increases it to a maximum of five. A flourish requires charge five and the short minimum interval.

The server message handler is single-process/event-loop serialized today, so charge comparison and assignment occur synchronously in the accepted toss branch. No lock or transaction is required. If the server is later horizontally sharded, flourish throttling may remain connection-local because it protects rendering, not an entitlement or economy.

The daily coin counter is incremented once in the existing accepted toss path. The new field must not introduce another increment call.

## 8. Rendering design

### 8.1 Persistent aura

- One `THREE.RingGeometry` mesh under the turtle, using shared additive materials by tier.
- Optional small accent sprites/points at Star Shell, capped and updated without dynamic lights.
- Remote aura visibility follows the turtle visibility/block state automatically because it is attached under `Turtle.view`.

### 8.2 Coin trails

- Prefer a fixed-size ring buffer rendered with `THREE.Points` or a small line geometry.
- A flight owns indices/range, not standalone texture/material allocations.
- Clear trail ranges when the flight ends.

### 8.3 Burst

- Reuse existing ripple texture and additive blending.
- Add a gold/teal material variant and pooled point sprites.
- Tier controls count/shape only; the landing callback remains singular.
- Remote burst and trail creation is skipped when beyond `remoteEffectRadius`.

### 8.4 Reduced motion

Resolve `matchMedia('(prefers-reduced-motion: reduce)')` at boot and subscribe to changes. Also load a boolean `reduceEffects` preference using the existing safe storage adapter and expose it in the More menu. Effective reduced mode is `userReduced || mediaQuery.matches`. In reduced motion:

- no trail samples or phantom afterimages;
- persistent aura becomes a non-rotating ring;
- burst becomes one static ring that fades slowly;
- text/banner still announces an unlock.

## 9. UI design

`Hud` gains:

- a compact Shellshine progress pill near the existing counts;
- one progress bar with accessible `role="progressbar"`, `aria-valuemin`, `aria-valuemax`, and `aria-valuenow`;
- a hidden-until-unlocked Ripple Burst button;
- a visible numeric charge label from `0/5` to `5/5`;
- methods `setShellshine(progress)` and `setSkillState(state)`.

The existing More menu gains a checked/unchecked `Reduce effects` control. Changing it updates persistent/self effects immediately and stores the preference locally; it sends no network field because each viewer controls rendering on their own device.

The normal Toss button remains primary. Ripple Burst uses a distinct shape/icon and text so color is not the only distinction.

The skill shortcut handler in `main.ts` ignores `R` while a modal is open, matching other keyboard actions.

## 10. Failure behavior

- Invalid/missing local record: use a validated zero/seeded record; gameplay remains available.
- Local storage write failure: keep progress in memory for the page lifetime; show no blocking error.
- Unknown remote tier/flourish: normalize to tier 0/no flourish.
- Skill request rejected by server charge/rate guard: other clients see a normal toss; the sender still sees its local cosmetic effect. This mismatch is acceptable because the effect carries no result or entitlement.
- WebGL resource pressure: distance culling and particle caps degrade transient effects first; base toss and splash remain.

## 11. Security and authorization boundary

- The browser owns local shine and may modify it. This is acceptable because Shellshine grants only cosmetic rendering and access to a visual-only skill.
- The server owns accepted toss count, canonical hit result, and remote flourish rate limiting.
- A client may claim a higher cosmetic tier; the server clamps shape/range but does not verify unlock history.
- No new secret, credential, permission, payment, or personally identifying field is introduced.

## 12. Verification plan

### 12.1 Unit tests

- Rank boundaries: `0, 4, 5, 14, 15, 29, 30, 59, 60, 99, 100`, and large values.
- Invalid local records: negative, fractional, `NaN`, wrong schema, and excessive values.
- Migration seeds from same-day `myCoins` only when no new record exists.
- Progress-to-next calculations at every threshold/max rank.
- Protocol sanitization for tier and flourish values.

### 12.2 World/effect tests

- Normal and Ripple Burst use the same landing/count callback once.
- Visual afterimages never invoke landing callbacks.
- Skill locked/ready/casting/charging transitions and persistence.
- Reduced-motion style selection.
- User `Reduce effects` persistence and precedence over the system preference.
- Blocked or distant remotes do not create new flourish effects.

### 12.3 Server integration tests

- Accepted Ripple Burst increments `todayCoins` once.
- Server recalculates hit independently of requested value.
- A second flourish before five accepted normal tosses, or inside the minimum interval, relays as a normal toss.
- Optional fields omitted by an older client still work.
- Invalid tiers/flourishes are normalized and never echoed verbatim.

### 12.4 Manual evidence

- Two-browser recording showing rank aura and one remote Ripple Burst.
- Reload recording showing rank persistence.
- Reduced-motion recording or screenshots.
- Performance capture in a synthetic high-player scene, with transient object counts and frame timing.
- `npm test`, `npm run typecheck`, and `npm run build` outputs.

## 13. Rollout

- Ship as one compatible release after all client/server tests pass.
- No data backfill beyond the local same-day seed.
- No feature flag is required for v1 because the new protocol fields are optional and the feature is client-local/cosmetic. A config boolean may still be useful for rapid visual disablement, but it is not an authorization control.

## 14. Complex-change checklist

- Database schema or migration: **Not applicable.** Browser-local versioned data only; no database exists for this feature.
- Public/internal API compatibility: **Changed.** Two optional protocol fields; compatibility rules are in section 6.
- Cross-service behavior: **Changed.** Browser and WebSocket server coordinate flourish normalization/rate limiting.
- Transactions or concurrency: **Changed, low risk.** In-memory per-connection charge/rate guard in the serialized message handler; section 7.
- State machines: **Changed.** Rank derivation and skill charge states; Spec section 8 and Design section 5.
- Permissions or secrets: **Not applicable.**
- External providers: **Not applicable.**
- Deployment architecture: **Not applicable.** No new process, service, store, or routing component.
- Irreversible operations: **Not applicable.**
- Multiple dependent implementation tickets: **Expected.** Tickets must wait until Spec/Design approval and must be vertical slices, not database/API/UI-only work.

## 15. Authorization boundary for implementation

Implementation agents may modify client code, WebSocket protocol/server validation, tests, and documentation inside this workspace as required by approved tickets. They may not:

- add paid/random mechanics or change toss odds;
- introduce accounts, cloud persistence, analytics, third-party calls, or new asset downloads;
- copy/reference runtime assets or code from the inspiration game;
- modify approved Spec/Design contracts without returning the discrepancy to planning.

