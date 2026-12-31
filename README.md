# Astronauts vs Aliens

**Expedition** is a TypeScript and Phaser continuation of a Java tower-defense game. You defend six lanes, balance income against immediate threats and try to survive four waves per mission to earn campaign stars.

[Play the hosted build via Labs](https://treydmarktech.com/labs/astronauts-vs-aliens) · [Browser guide](web/README.md) · [Testing and CI](web/docs/TESTING_AND_CI.md)

The hosted RC.4 experience and the `modernization` branch are different checkpoints. This branch documents the [Expedition 1.6 prototype](web/docs/EXPEDITION_1_6.md), including optional operation mastery, formation timelines and lane-by-lane combat analysis. The [balance study](web/docs/EXPEDITION_1_6_BALANCE.md) compares the same 5,490 scenarios in each build of 1.5 and 1.6. For build ownership see [repository consolidation](web/docs/REPOSITORY_CONSOLIDATION.md).

## From a desktop game to a phone-sized battlefield

A larger canvas alone does not make a lane easy to select. The browser edition has to keep the battlefield legible, preview a decision and preserve the same combat rules while controls change. Compare the [economy checks](web/tests/economy.test.ts) with [simulation tests](web/tests/simulation.test.ts). A browser journey asks a different question: can a player actually issue that command?

The [1.3](web/docs/EXPEDITION_1_3.md) and [1.4](web/docs/EXPEDITION_1_4.md) notes explain how battlefield focus, practice and lane warnings evolved. Start with one standalone map before trying the campaign.

## Run the browser edition

Use Node.js 22.12 or newer and npm. GitHub Actions uses Node 24.

```sh
cd web
npm ci
npm run dev
```

Open the local Vite address. In another terminal in `web/`:

```sh
npm run check
npx playwright install chromium
npm run test:smoke
```

The first command runs unit checks and the build. Chromium smoke coverage is not the entire campaign or a hardware test. Follow [Testing and CI](web/docs/TESTING_AND_CI.md) for the broader suites and prerequisites. For a bug, include the build, map, wave, viewport and command sequence.

## Original project and credits

The original Java game was built for CSC 335 in 2019 by the four contributors listed below. Trey Bryant maintains the independent browser continuation. The [school-project-2019 tag](https://github.com/tr3ylbry/astronauts-vs-aliens/tree/school-project-2019) preserves the original and [master](https://github.com/tr3ylbry/astronauts-vs-aliens/tree/master) retains the historical branch.

* **Mauricio Herrera** - [Github](https://github.com/mauherrerag)
* **Adrian Bao** - [Github](https://github.com/BaoAdrian)
* **Trey Bryant** - [Github](https://github.com/tr3ylbry)
* **Tim Lukau** - [Github](https://github.com/mothydula)

The original setup used Java 8, JavaFX, Eclipse with 1.8 compiler compliance and JUnit. Its entry point is [AstronautsVsAliens.java](src/game/AstronautsVsAliens.java). Those are historical instructions, not prerequisites for the browser game. For the original setup and Java examples, see the [historical README](https://github.com/tr3ylbry/astronauts-vs-aliens/blob/master/README.md).

Development builds retain original comparison material. The [Expedition-only release target](web/ASSET_CREDITS.md#expedition-only-release-candidate) excludes the retained school rasters. Release packaging and public access to historical source are separate decisions. See [asset credits](web/ASSET_CREDITS.md) and [release checks](web/docs/RELEASE_FINALIZATION.md) before proposing distribution. A public repository or playable build does not clear the art for other projects.
