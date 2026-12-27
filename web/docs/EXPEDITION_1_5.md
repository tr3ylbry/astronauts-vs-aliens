# Expedition 1.5 · Special Operations

Development prototype based on [1.4](EXPEDITION_1_4.md) at `6af836c`. The full comparison game and `expedition-only-prototype-1.5` share the same simulation. No public release or Labs pin change.

## 1. Keep the battlefield in view

In focused phone landscape, **Crew** opens the roster beside the grid. **Field** returns focus to the selected cell. The panel combines paging, Unit Stats, specializations, Salvage, available terrain tools and compact warnings. At 844 × 390 it uses the spare width beside the six lanes. Smaller screens can scroll the controls. Enlarge still provides a pannable view. Page widths use whole cards and the selected card returns after rotation.

Choose **Pause → Inspect Field** to open a read-only snapshot. Check next-wave spacing and expand any lane for HP, plating, escort cover, slow effects, slam status, defender health and upgrade options. Close the dialog to return to pause. Resume explicitly. No extra simulation controls are exposed.

## 2. Give returning players another objective

Open **Campaign → Special Operations**. Each sector's second Normal win unlocks a fixed four-wave encounter. No practice or difficulty modifiers. Play Again keeps the operation. Picking another destination clears it.

| Operation | Complete first | What to watch | Commendation |
| --- | --- | --- | --- |
| Blackout | Canyon Escalation | Supply pays at seconds 5, 10 and 15 of every 40. Growers, calls, salvage and bounties still work during outages. | Solar Reserve |
| Crossfire | Bridge Under Siege | Two escorted columns change from 0.9 to 1.8 seconds between arrivals per lane. Save piercing support for the spread formation. | Bridge Sentinel |
| Containment | Heart of the Swarm | Two armored pushes end with twin bosses. Reinforce, block and time acid pulses. | Swarm Warden |

Operation wins persist as cosmetic IDs under `ava-operations-v1`. They cannot advance the chapter, change bests, award challenge badges or earn mastery medals. Campaign reset clears this key too. No migration of existing records. Normal, standalone, Hard and challenge combat and schedules are unchanged.

## 3. Make the next decision visible

Briefings and inspection show schematic formations. Horizontal position represents time after the first arrival. Rows group related arrivals before lane shuffling. Mint dots show regular arrivals, orange squares mark Tanks, blue dots mark ManHunters and large red dots mark Gargantua. The operation forecast explicitly names the two heavy lanes. Normal keeps its existing warning windows.

Hover or focus a legal affordable tile. The line begins at the muzzle, the ring marks the nearest reachable target and the shaded span estimates same-lane splash at its current position. Barriers and growers use a stop line and plus sign. The preview cannot predict movement during projectile flight. Hit, shield, specialization, loss and terrain accents reuse existing rendering paths. Reduced motion retains the static indicators.

## 4. Explain costs, pacing and results

The wallet is spendable cash. Medal spending counts all purchases, including upgrades and field tools. Refunds never lower it. Previews show the projected total without vetoing purchases. Early calls show the bonus, time saved and overlap risk, with a separate optional FX cue. Combat Analysis compares Normal wins against previous independent spending, loss and time records. Chapter completion includes commendations. Failed runs keep their existing bests.

## Reproduce the balance checks

Run `node scripts/research/expedition-1.5.cjs` in `web/`. The script uses public simulation commands with seeds 3352019–3352048. It attempts a purchase every two game seconds in the first legal space per lane. Seven strategies × three operations × 30 lane shuffles give 630 runs. Each cell below is **wins / all shields held** out of 30.

| Strategy | Crossfire | Blackout | Containment |
| --- | --- | --- | --- |
| Joe, Augie, Joe across all lanes | 30 / 0 | 26 / 21 | 0 / 0 |
| Joe and Moon Zeus | 0 / 0 | 14 / 2 | 18 / 0 |
| Joe and Augie, reserve Joe X for the two heavy lanes | 30 / 30 | 27 / 27 | 30 / 4 |
| Reserve plus opening Money Bush | 30 / 25 | 30 / 30 | 20 / 1 |
| Reserve plus barriers and available field tool | 30 / 30 | 27 / 27 | 30 / 30 |
| Reinforce with Augie | 30 / 30 | 28 / 27 | 27 / 4 |
| Reinforce with barriers and available field tool | 30 / 30 | 27 / 23 | 0 / 0 |

The controller queues the first response four seconds into wave four. The combined strategy queues barriers at eight seconds. Field actions start at seven seconds when available, requiring at least three targets for acid. Alternate seeds are a design probe. These results establish viable defenses, not player win rates or a guarantee that every wave needs a unique solution.

## Verification and follow-up

Run `npm run verify:builds`, then `npm run test:e2e -- expedition-1.5.spec.ts` and `npm run test:release -- expedition-1.5.spec.ts`. The Crossfire journey uses a saved unlock, purchases through the UI, reads the displayed lanes and verifies the award after reload. The [complete workflow](TESTING_AND_CI.md) also exercises the existing campaign, audio, accessibility, artwork and release checks.

[Player handoff](../playtest/RELEASE_HANDOFF.md) covers the remaining independent sessions, Safari rotation and spoken navigation. Confirm that players recognize the spacing change and choose a response before adding another sector. [Publication decisions](RELEASE_FINALIZATION.md#owner-checklist) remain separate.
