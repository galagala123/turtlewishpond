# 龟龟灵光成长系统（Shellshine）产品规格

- Version: 0.1
- Status: Approved for implementation
- Date: 2026-12-03
- Owner: Product planning
- Research: `docs/research/2026-12-03-turtle-progression-reference.md`

## 1. Problem

The current coin loop has a satisfying throw, splash, hit glow, and daily counter, but every toss has essentially the same consequence. Players can understand the whole interaction after one or two tosses, so there is little reason to keep tossing or return later.

The reference game demonstrates a stronger loop: every basic action advances a visible meter; milestones reveal a new look or capability; later capabilities change the spectacle of the next action. This spec adapts that pattern without copying its card-pack theme, art, code, text, random rewards, or economy.

## 2. Product intent

Turn free coin tossing into a deterministic, readable turtle-growth loop:

1. Toss a coin.
2. See Shellshine progress advance immediately when it lands.
3. Reach a known milestone.
4. Unlock a persistent visual upgrade or a visual skill.
5. Use the upgraded turtle in any pond and let nearby players see the result.

The system must preserve the existing calm, non-competitive identity. It is spectacle and self-expression, not power, luck, or monetized progression.

## 3. Goals

- Give the player a clear next goal after every toss.
- Deliver the first persistent change within the first minute of active tossing.
- Add one active skill that changes the feel of a toss without changing its odds or value.
- Make unlocked ranks visible to nearby players while disclosing no raw progression count.
- Work with the existing turtle sprites and Three.js scene; no new art asset is required for v1.
- Keep all tossing, wishing, and progression free and deterministic.

## 4. Non-goals

- Combat, damage, enemies, leaderboards, or player-versus-player advantages.
- Random unlocks, loot boxes, rarity rolls, paid progression, purchasable coins, or a game currency.
- Changing hit probability, blessing-card selection, or server coin-count semantics.
- Cloud saves, accounts, cross-device progression, or recovery after browser storage is cleared.
- A branching skill tree, inventory, collectible catalogue, quests, or daily streaks.
- New turtle sprite sheets or copied reference-game visuals.

## 5. Player-facing terminology

- System name: **Shellshine**
- Progress unit: **shine**
- Active skill: **Ripple Burst**
- Production UI remains English to match the current HUD. Internal planning may use “龟龟灵光”.

These terms are decorative and non-religious.

## 6. Progression model

### 6.1 Counting rule

- A locally controlled coin adds exactly `1` lifetime shine when that coin lands.
- Every completed toss counts, whether it hits or misses.
- Remote tosses never advance local progression.
- A Ripple Burst still counts as exactly one toss and one shine.
- Existing server `todayCoins` behavior remains unchanged: one accepted toss equals one server coin.
- Shine never resets by day and is shared across all pond themes in the same browser profile.

### 6.2 Deterministic milestones

| Lifetime shine | Rank | Permanent reward |
| ---: | --- | --- |
| 0 | Plain Shell | Existing presentation |
| 5 | Glimmer | Soft gold ground ring and a brief shell glint on idle |
| 15 | Streak | Every self-thrown coin gains a short gold/teal trail; regular splash gains a few sparks |
| 30 | Ripple | Unlock the active skill **Ripple Burst** |
| 60 | Radiant | Brighter two-tone aura; Ripple Burst gains three purely visual afterimages |
| 100 | Star Shell | Star-shaped aura accents and the largest Ripple Burst finale |

Thresholds are configuration, not scattered constants. v1 ends at 100; further shine remains recorded for future ranks.

### 6.3 Progress visibility

- The HUD shows a compact Shellshine pill with current total and progress to the next rank, for example `Shellshine 12 · 3 to Streak`.
- A thin determinate bar fills between the current and next threshold.
- At the maximum v1 rank it reads `Shellshine 100 · Star Shell`; the stored total may exceed 100 but the compact label caps its displayed progress state at the current max rank.
- Clicking/tapping the pill opens a small rank panel listing all v1 milestones and the player's current rank.
- On unlock, show a 1.2–1.8 second non-blocking banner and a burst centered on the player's turtle. The player remains controllable after the current toss animation ends.

## 7. Ripple Burst skill

### 7.1 Unlock and input

- Unlocks at 30 lifetime shine.
- A `Ripple Burst` button appears beside the normal toss control; keyboard shortcut is `R`.
- It can be activated only while the player is in a toss zone, is not busy, and normal toss cooldown has elapsed.
- When unavailable, the button explains the reason through disabled text/title: locked milestone, move to railing, current action, or incomplete charge.

### 7.2 Effect

- Ripple Burst performs one normal server-accepted toss with the same landing distribution and hit calculation.
- The coin has a longer trail and brighter arc.
- Landing creates a larger gold/teal ripple, upward sparks, and a brief pulse on the turtle.
- At Radiant rank it adds three afterimages following the same trajectory. At Star Shell it adds star accents and a short scene-local light sweep.
- Afterimages are visual only: they are not separate coins, do not affect hit calculation, do not increment any counter, and do not create extra wishes or rewards.
- Nearby players see the flourish. Players outside the normal effect distance do not render it.

### 7.3 Charge

- Ripple Burst is immediately ready when it first unlocks.
- Releasing Ripple Burst consumes its charge and sets it to `0 / 5`.
- Each subsequently completed normal local toss adds one charge, hit or miss. The enhanced toss itself does not recharge the skill.
- At `5 / 5`, the button becomes ready again. The HUD always shows charge numerically, for example `Ripple Burst 3/5`.
- Charge is saved in the same browser-local progression record, so waiting or reloading cannot refill it.
- The server relays a flourish only when that connection has accumulated five accepted normal tosses since its previous relayed flourish. A short hard minimum interval also protects remote rendering from reconnect/spam edge cases.

## 8. State transitions

### 8.1 Rank

`lifetimeShine` is the source value; rank is always derived from configured thresholds.

```text
coin lands
  -> increment lifetimeShine once
  -> derive rank
  -> if rank increased: persist -> update turtle -> show unlock feedback
  -> otherwise: persist -> update progress UI
```

Rank never decreases in v1.

### 8.2 Skill

```text
locked (shine < 30)
  -> ready (shine reaches 30; initial charge is 5/5)
  -> casting (Ripple Burst input accepted)
  -> charging 0/5 (coin release)
  -> charging 1/5..4/5 (normal coins land)
  -> ready 5/5 (fifth normal coin lands)
```

Moving away from the railing or starting another one-shot action makes a ready skill temporarily unavailable; it does not alter unlock state.

## 9. Persistence and migration

- Persist locally under a versioned record such as `progression.v1` with `{ schema: 1, lifetimeShine: number, rippleCharge: number }`.
- Validate loaded values: finite integer, clamped to `>= 0` and a defensive upper bound.
- On first launch after this feature ships, if the progression record does not exist, seed lifetime shine from the existing same-day local `myCoins.n`. This preserves visible effort from the current day without inventing older history.
- Clamp Ripple Burst charge to `0..5`; a newly migrated player already at or above 30 shine starts ready at `5 / 5`.
- Clearing browser storage resets progress. The rank panel must state `Saved in this browser`.
- No wish text, raw lifetime shine, or local skill charge is sent to the server.

## 10. Multiplayer visibility and privacy

- Other players receive only a coarse cosmetic rank/tier, not the local shine total.
- Other players receive whether an accepted toss carries the Ripple Burst flourish.
- A player's blocked list continues to suppress that player's turtle, coins, emotes, and new flourishes.
- The server remains authoritative for global coin count and hit recalculation.
- A client's claimed cosmetic rank is not a trusted entitlement and grants no advantage.

## 11. Accessibility and safety

- Respect `prefers-reduced-motion`: remove trails/afterimages and replace the unlock burst with a short static glow and text.
- Add a persistent `Reduce effects` control. Effective reduced mode is enabled when either the user chooses it or the operating-system preference requests it.
- Avoid rapid flashing; no element changes from dark to full white more than three times per second.
- Skill state and rank must not be conveyed by color alone; text and shape change as well.
- Aura and skill audio obey the existing mute state.
- All effects remain legible without audio.

## 12. Performance budget

- Persistent remote rank rendering uses unlit transparent meshes/material changes, not one dynamic light per turtle.
- No more than one persistent aura mesh per visible turtle.
- A regular toss adds at most 16 short-lived particles; Ripple Burst adds at most 60 at Star Shell.
- Reuse or pool transient geometry/materials; do not allocate a new texture per effect.
- Keep the existing 200-player room limit viable. Distance-cull remote trails and burst particles using the same near-effect concept as splash audio.

## 13. Acceptance criteria

1. A new player sees the next Shellshine milestone before making a second toss.
2. The fifth completed local toss unlocks Glimmer exactly once and the aura remains after page reload.
3. Missed tosses advance shine exactly as hits do.
4. The 30th completed local toss unlocks a ready Ripple Burst; using it consumes charge, and exactly five subsequent normal completed tosses refill it.
5. Ripple Burst produces one and only one server coin increment and uses the normal server-recalculated hit result.
6. A second client in the same room sees the sender's coarse rank and accepted Ripple Burst flourish, but never receives the sender's raw shine total.
7. A blocked player produces no visible new aura, trail, or burst for the blocker.
8. Reloading restores lifetime shine and derived rank; same-day legacy `myCoins` seeds progress only when no progression record exists.
9. With operating-system reduced motion or the in-game `Reduce effects` control enabled, all milestone and skill states remain understandable without trails, afterimages, or flashes; the in-game preference survives reload.
10. Existing toss, wish, room switching, daily server count, and local daily `Mine` counter tests continue to pass.
11. No paid, random, transferable, or outcome-altering mechanic is introduced.
12. No asset from the reference game is stored, linked at runtime, or shipped.

## 14. Success signals

For a consented playtest cohort, compare against the current build:

- Median completed tosses per session increases by at least 30%.
- At least 80% of testers can answer “what unlocks next?” after two tosses.
- At least 60% of testers who reach Ripple rank use Ripple Burst once without instruction.
- No more than 10% report that remote effects obscure their own turtle or the toss landing area.

Analytics instrumentation is not part of this spec; these may be collected through moderated playtests. Any production telemetry still requires the existing consent and privacy constraints.

## 15. Open decisions requiring approval

The draft recommends the following defaults. Product approval is required before implementation tickets are generated:

1. Use lifetime, browser-local progression rather than a daily reset or account-backed save.
2. Use deterministic thresholds `5 / 15 / 30 / 60 / 100`.
3. Make Ripple Burst visual-only, manually activated, and refilled by five normal tosses with no change to odds or rewards.
4. Let nearby players see coarse rank/flourish fields, and ship reduced-effects behavior in v1.

