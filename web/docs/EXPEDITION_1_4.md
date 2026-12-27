# Expedition 1.4 · Mission mastery

This prototype builds on [Expedition 1.3](EXPEDITION_1_3.md) at `f225418`. Normal prices, combat, authored formations, stars and unlocks are unchanged. The Expedition-only distribution ID is `expedition-only-prototype-1.4`. Keep the revision in its build-info file with every observation.

## 1. Campaign flow

Start Campaign, mission cards and Next open the same illustrated briefing. Review enemy counts and tactics, choose a difficulty and select **Begin Mission** once. The new deployment starts after the artwork loads. A failed transition can be cancelled without losing the previous deployment. Switching away during loading requires explicit resume.

Results replace the inactive controls with the outcome, rating, replay and navigation. Economy and Combat Analysis expand below them. Phone upgrade choices move ahead of the roster in portrait and beside the field when landscape width permits.

## 2. Reading the battlefield

Lane markers flag an exposed firing line, a Tank without a piercing shot, a critical defender, a protected escort or an imminent slam. A weapon behind a target cannot cover it. Alerts use living enemies and the next five seconds of arrivals. Two short messages take precedence over teaching tips. The pulse prompt counts targets on acid and requires the action to be available. Final-wave telemetry separates enemies on the board from pending spawns.

Astro Joe X and Startrell use joint masks on the existing illustrations. The Flagship staggers its muzzle flashes while preserving simultaneous projectile launches. Credit pulses follow actual income events. Cracks track Asteroid health. Specialization glyphs distinguish paths without color. Reduced motion keeps static information. The comparison build retains the original artwork.

## 3. Optional objectives

Every objective requires a standard Normal campaign win. Spending includes all deployments, upgrades and terrain tools. Salvage returns credits without undoing a purchase. Exceeding a goal never ends the mission.

| Mission | Medal | Requirement |
| --- | --- | --- |
| First Contact | Light footprint | Three shields, spend at most 850 |
| Canyon Escalation | Set the pace | Call two or more waves early |
| Broken Ground | Small crew | At most 11 deployments including replacements |
| Bridge Under Siege | Traffic control | Slow four moving aliens simultaneously and keep three shields |
| Into the Nest | Leave no one behind | Zero defenders lost to attacks |
| Heart of the Swarm | Surgical defense | Three shields, spend at most 1,030 |

**Randomized formation** shuffles lane assignments. Share the mission, difficulty and seed (0–4294967295) to repeat a formation. Retry keeps the seed. Reviewing another briefing returns to standard Normal. Practice awards no stars, unlocks, badges, medals or records.

### Reproduce the strategy checks

From `web/` after `npm ci`, run `node scripts/research/expedition-1.4.cjs`. Each policy runs on 30 consecutive simulation seeds starting at 3352019. The script asserts expected medal results on the standard seed. It evaluates the objective independently of browser saving. Purchases are attempted every two simulation seconds in lane order, filling the first legal column with Astro Joe and the second with Augie unless noted.

| Mission | Policy | Default spend | Wins / 30 | Medals / 30 |
| --- | --- | ---: | ---: | ---: |
| First Contact | Astro Joe X in column two | 810 | 30 | 23 |
| Canyon Escalation | Call waves three and four early | 900 | 30 | 30 |
| Broken Ground | Stop after eleven | 800 | 21 | 21 |
| Bridge Under Siege | Use the field when four are moving | 955 | 30 | 30 |
| Into the Nest | Hold the formation | 900 | 30 | 30 |
| Heart of the Swarm | Add a Joe in each boss lane | 1,000 | 30 | 30 |
| Heart of the Swarm | Rapid Cadence in both boss lanes | 1,030 | 30 | 30 |
| Heart of the Swarm | Two barriers and one pulse | 1,015 | 30 | 30 |
| Heart of the Swarm | Extra Joe in every lane | 1,200 | 30 | 0 |

The finale rewards targeted spending while the more expensive formation remains a winning strategy. The eleven-deployment policy is sensitive to lane assignments. These 270 trials test feasibility for scripted strategies. Real players may find different solutions.

## 4. Records and debrief

Mission Control shows medals and independent bests for lowest spending, fewest losses and fastest simulation time. The three values may come from different wins. New records use a separate local key, `ava-mastery-v1`. Older stars and challenge badges need no migration. Confirmed campaign reset clears all three categories. A storage warning indicates when records are available only in this tab.

Combat Analysis shows the first breach, spending split, plated finishing blows by defender, damage sustained by Asteroids, unique aliens slowed and peak simultaneous slows, and actual pulse hits and damage. A repeat hit counts again. Overkill earns no extra damage. Sector and chapter results celebrate progress. Upgrade, medal, sector, boss defeat and final breach sounds follow the existing FX controls.

## Verification and remaining validation

Use [Testing and CI](TESTING_AND_CI.md) for both configurations. Run `npm run verify:builds` for rules, type checking, builds, asset verification, standalone parity and animation checks. The [reviewed source list](../art-source/expedition-1.4/reviewed-source-blobs.json) preserves the earlier baseline. The public-control mastery scenario plays First Contact, rotates at victory and reloads saved records. The longer journey covers all six missions.

Use the [existing player handoff](../playtest/RELEASE_HANDOFF.md) for independent sessions, device checks and spoken feedback. Confirm how players interpret the budget, lane warnings and seeded practice before revisiting balance. Publication remains pending.
