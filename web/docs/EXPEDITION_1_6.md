# Expedition 1.6 · Tactical Mastery

This is a development prototype. It builds on [Special Operations](EXPEDITION_1_5.md) at `c437948` and the subsequent README update at `a321aa2`. The comparison game and `expedition-only-prototype-1.6` share the same simulation. The historical releases, Java project, attribution, artwork and Labs hosting contract remain separate.

## Battlefield

A portrait scroll offset survived rotation. The old Crew button scrolled the page back, masking a clipped first lane and Pause control. Focused play now aligns once when crossing into compact landscape, after layout. It defers while a dialog owns focus and leaves field zoom, pinch zoom, ordinary resizing and manual panning alone. The reverse transition reveals the active specialization or selected card. An explicit **Back to Crew** action complements Escape and the compact **Field** control. The browser test starts scrolled, checks both edges of the field and the HUD before opening Crew, then rotates while inspecting Augie and again during tactical pause.

**Wallet** shows available credits. The secondary mastery strip shows remaining allowance and a labeled cumulative spending meter on budget missions. Card, upgrade and tool previews show projected spending and any excess. Refunding a unit cannot undo spending.

## Reading combat

- **Wave Roster & Tactics** and **Inspect Field** show arrival offsets from wave start, distinct shapes, a legend and exact times on demand. Groups A–F describe the schedule before shuffling. No seeded row enters the diagram. Only the established five-second warnings, the existing Heart of the Swarm boss exception and advanced operation intelligence identify battlefield lanes.
- On the field, × counts live pressure and + counts multiple inbound enemies. Prioritize slam, exposure or a passed target, critical health, missing armor coverage, shelter, an acid opportunity and concentrated pressure. Each lane gets one marker and the strip shows at most two warnings. Active lane facts take precedence over a later forecast in that lane.
- A blue roof marks actual shelter. A bar marks shelter or plating that stops at least half the damage. A split mark includes both partial and full penetration below that resistance threshold. Existing field pulses, damage flashes, loss, income, splash, boss and final-wave cues remain. Static geometry and text work with reduced motion.
- Placement and specialization previews use current positions. Rings show the nearest reachable target, dots mark splash and a double ring marks Heavy Rail’s second target. The preview and combat share splash and secondary-target predicates. Neither forecasts future motion or promises a kill. Touch users see both estimates before a specialization purchase.
- Pause and inspect any of six lane summaries for armed coverage, incoming pressure, health and effects. Closing inspection leaves the game paused. The display reads a snapshot and queries the existing schedule without issuing simulation commands.

## Optional operation mastery

Win the second Normal mission in a sector to open its operation. A victory still earns the existing commendation. A distinction also requires **all three shields** and the condition below. No action is blocked and awards grant no combat power.

| Operation | Distinction | Exact condition |
| --- | --- | --- |
| Blackout | Night Watch | No successful deployment or specialization from the first wave-four spawn onward. The actual wave transition determines the cutoff, including a call that moves the start to three game seconds away. An order applied before that tick is safe. One applied after the transition counts. Salvage is safe. |
| Crossfire | Elite Twelve | At most 12 successful deployments. Replacements count and salvage never subtracts. Specializations and the field tool use no deployment slots. |
| Containment | Guard Detail | No enemy kill of a defender with positive base damage. Count bites and adjacent Gargantua slams. Growers, Asteroids and voluntary salvage are exempt. Removing a defender exposes its lane. |

Failed orders do not count. Operation objectives evaluate authored operations alone. Normal, Hard, challenges, standalone and randomized practice cannot contribute. A new `ava-operation-mastery-v1` set contains only known operation IDs. It is independent of `ava-operations-v1`, `ava-mastery-v1`, `ava-campaign` and `ava-challenge-badges-v1`. Existing wins stay valid without retroactive distinctions. Replay combines awards, a loss cannot revoke them, and confirmed reset clears campaign records including this key without changing player settings. Unreadable data remains untouched and blocked storage falls back to session memory with a warning.

## Balance and replay

The preserved 8,220-run investigation motivated optional objectives. The [paired study](EXPEDITION_1_6_BALANCE.md) repeats 183 strategies or timing variants over 30 seeds on each implementation. Shared outcomes matched across all 5,490 pairs. Joe → Augie → Joe kept all shields in 3,000 campaign controls including challenges and Hard, yet earned no operation distinctions. Each operation had multiple solutions at six-second decision intervals. A Joe X and Augie line excelled in Crossfire but earned only 6/30 when every wave was called early. No prices, combat values, schedules or rewards were retuned. See the study for all nine units, eight specializations, overkill, salvage, positioning and field timings. Scripted feasibility cannot establish human difficulty.

## Debrief

Combat history aggregates events into six lane records, one first-breach observation and at most eight upgrade totals. A weak set ties shelter to an actual hit on the breaching enemy. No per-frame history is kept. The facts distinguish an unarmed lane, a destroyed or salvaged last gun, a missing Tank counter and a passed firing line. Rebuilding later cannot change the advice. Suggested responses are possibilities.

**Combat Analysis → Lane Review** reports arrivals, peak pressure, eliminations, breaches, deployments, losses, first firepower and damage. **Specialization Review** counts damage from shots launched with each path, actual secondary hits and health absorbed after fortification. It never treats total upgraded damage as incremental damage. Field effects and defender hits are attributed separately. Mission Economy reconciles purchases, upgrades, tools, earnings and refunds. Next Mission remains the primary action where available. Sector wins can also open the corresponding operation briefing.

## Measurements

In a local Chromium/Metal comparison of the 1.5 archive (`3c401db`) and a clean 1.6 build (`db40083`, before the enlarged briefing fix), three alternating fresh browser contexts per version gave median Begin Mission readiness of 162 and 156 ms over loopback. Both fetched the same 21 initial images (914,097 bytes). The 41-file site grew from 3,568,806 to 3,587,598 bytes in that sample.

- At 390 × 844 → 844 × 390 after selecting Augie, the final scroll offset fell from 143 to 0 px. Pause moved from −80 to +63 px without shrinking the field. Six viewport changes accumulated 14.5 and 14.1 ms in style recalculation and layout respectively. A separate 150% zoom check caught the briefing growing past the right edge. Its width now follows its containing block and the action buttons can wrap. Regression checks include the launch button’s actual screen coordinates.
- A 2× Crossfire run with three early calls peaked at 38 enemies in both builds. The 95th percentile between animation callbacks with at least 20 active was 16.7 ms for both (423 and 428 samples). DOM and listener counts stayed flat across six restarts in each build. After forced collection the 1.6 JS heap grew by about 79 KB over that sample. This short run cannot rule out longer-term growth.
- Node 24 on Apple silicon ran eleven paired batches of 36 operations after two warm-up batches. Median elapsed time per simulated mission was 5.87 ms before and 5.71 ms with the new reporting. All 396 paired outcomes agreed. The difference is within run-to-run variability. These are local observations with no physical-phone performance claim.

## Verification and packaging

The [testing guide](TESTING_AND_CI.md) covers quick checks, regression and full runs. The initial implementation passed 334 rule tests and eight Chromium smoke checks. Discovery covers 330 comparison and 282 Expedition-only checks across Chromium, Firefox and WebKit, including the original campaign journeys. The build audit verifies 36 standalone parity cases, 248 Expedition poses and 419 historical animation frames. A separate opt-in [archive journey](../scripts/release/operation-mastery.mjs) uses a completed Normal save solely to enable operation selection, buys defenders with touch controls and checks award isolation after reload. The normal Crossfire victory test covers missing mastery without losing the commendation.

Build from a clean commit with `npm run verify:builds` and `npm run package:release`. Rebuild the Expedition-only site and repeat packaging to compare checksums. Extract into a new folder and check SHA256SUMS from inside site/. Serve the parent on loopback with the trailing slash. See the [browser README](../README.md) for archive checks. The ZIP includes the relative-path site, BUILD.json and its per-file SHA-256 inventory. Only the site directory belongs on a host. The pull request and its checks record the final revision, validation results and archive digest independently of these notes.

## Validation still needed

Use the [existing handoff](../playtest/RELEASE_HANDOFF.md) for five new participants, iPhone Safari rotation, interruption and sustained play, and actual spoken navigation. Screen sizes and DOM assertions cannot answer those questions. Generated design and terms acceptance, contributor scope, hosting and publication approval remain separate. No public distribution is authorized.

For 1.7, first observe whether people can anticipate Night Watch’s moving deadline, discover an alternative to the two-column Crossfire strategy and read the first-breach evidence well enough to change their next attempt. Test spaced, plated encounters before touching single-target paths. Recheck the value of evacuating wounded gunners on touch screens before changing salvage.
