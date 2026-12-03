# Pond HUD layout iteration 0.3

Status: Implemented locally for the requested UI polish, 2026-12-03.

## Presentation changes

- Merge the repeated growth count and large narrative panel into one small companion card with portrait, current form, next threshold, progress bar and rank popover.
- Use warm cream surfaces, restrained jade/gold accents, subtle borders, and quieter utility controls.
- Separate the left movement joystick from the central action dock. Give Toss and Ripple primary emphasis, charge pips and desktop key hints; keep Wish/Sit/Emote secondary.
- Put the three-lily goal in a separate compact panel. Reflect the actual local bloom bitmask on each numbered aim button; disable during a one-shot action.
- On desktop place the lily panel on the right so it does not cover the central turtle. Adapt to phone portrait/landscape; at <=370px move Sit to the More menu while preserving its keyboard shortcut.
- Close rank/emote popovers on outside click and Escape. Keep dialogs above all HUD surfaces.

## Contracts

Database/migrations, network protocol, server statistics, authorization, external providers, deployment architecture and irreversible operations: Not applicable. Existing local bloom callback includes its existing bitmask for accurate UI highlighting; gameplay, persistent progression and toss results are unchanged.

## Local evidence

- Inspected desktop, 390px portrait, 320px portrait, and 844x390 landscape in browser. Fixed a 320px action-row overflow and checked visible button bounds.
- Browser observed rank panel opening/Escape dismissal, regular toss, bloom highlight and charge pips.
- Existing 65 tests passed. Typecheck/build and dist compliance checks passed; no new UI-only implementation-mirroring tests were added.
- Not committed, CI verified, merged or deployed. Local development server remains available for review.
