import "./style.css";
import "./expedition.css";
import "./mastery.css";
import "./operations.css";
import { watchOrientation } from "./field-orientation";
import { updateObjective } from "./objective-track";
import { installUpgradePreview, updateUpgradePreviews } from "./target-preview";
import { operationMastery } from "./game/operation-mastery";
import { OPERATIONS, operationIds } from "./game/operations";
import { Commendations } from "./commendations";
import { waveTitle, formation, fieldIntel, purchaseImpact, changeReport, supplyStatus } from "./tactical";
import { CampaignRecords, mastery, objectives } from "./mastery";
import { laneAlerts } from "./lane-alerts";
import { debrief } from "./debrief";
import { ChallengeBadges } from "./badges";
import { ORIGINAL_COMPARISON } from "./distribution";
import { actionArrow } from "./icons";
import { COLS, ENEMIES, isBlocked, MAPS, ROWS, TOWERS } from "./game/content";
import {
  EXPEDITION_ENEMIES,
  EXPEDITION_TOWERS,
  EXPEDITION_ENVIRONMENTS,
} from "./game/art";
import type { EnemyKind, MapKind, TowerKind } from "./game/content";
import { Simulation } from "./game/simulation";
import type { Snapshot } from "./game/simulation";
import { MISSIONS, CAMPAIGN_ORDER } from "./game/missions";
import { DIFFICULTY_LABELS, DIFFICULTY_DETAILS } from "./game/challenges";
import type { MissionId } from "./game/missions";
import { validateContent } from "./game/validate-content";
import { CampaignSave } from "./campaign/save";
import { campaignSummary, CompletionRecorder, isUnlocked, rating } from "./campaign/progress";
import type { Completion } from "./campaign/progress";
import { CampaignBoard, campaignMarkup } from "./campaign/board";
import { AudioBus, DEFAULT_AUDIO_VOLUME } from "./audio";
import { AmbientMusic } from "./music";
import { CrewInspector } from "./crew-inspector";
import { ORIGINAL_PORTRAITS } from "./game/original-portraits";
import type { Battlefield } from "./battlefield";
import type { ArtManifest, ArtStyle } from "./assets";
import { coverage, crewDetails, waveCallDetails } from "./guidance";
import { laneThreats, placementWarning, threatAdvice } from "./game/threats";
import { labsReturn } from "./labs";
import candidate from "../scripts/release/candidate.json";
import { upgradesFor, upgradeFor } from "./game/upgrades";
import type { UpgradeId } from "./game/upgrades";

const app = document.querySelector<HTMLDivElement>("#app")!;
validateContent();
for (const op of Object.values(OPERATIONS))
  validateContent({ ...MISSIONS, [op.host]: { ...MISSIONS[op.host], waves: op.waves } });
const commendations = new Commendations();
const honors = new Commendations("Operation mastery");
let firstMastery = false;
let previousBest: ReturnType<CampaignRecords["best"]>;
const simulation = new Simulation();
const records = new CampaignRecords();
const badges = new ChallengeBadges();
const campaignSave = new CampaignSave();
const completionRecorder = new CompletionRecorder();
let campaignMode = false;
let completedAttempt = -1;
let completion: Completion | null = null;
const audio = new AudioBus((state) => {
  const button = get("sound-toggle");
  button.dataset.state = state;
  button.setAttribute("aria-pressed", String(state === "on" || state === "starting"));
  button.setAttribute("aria-busy", String(state === "starting"));
  button.setAttribute("aria-label", {
    off: "Enable sound effects", starting: "Cancel sound effects", on: "Disable sound effects",
    paused: "Resume sound effects", error: "Retry sound effects",
  }[state]);
  button.querySelector("span")!.textContent = {
    off: "Effects Off", starting: "Starting FX…", on: "Effects On",
    paused: "Resume FX", error: "Retry FX",
  }[state];
});
const towerKinds = Object.keys(TOWERS) as TowerKind[];
const base = import.meta.env.BASE_URL;
let selected: TowerKind | "salvage" | null = "astro";
let cursor: { row: number; col: number } | null = null;
let reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
let battlefield: Battlefield | undefined;
let assetBusy = false;
let assetRequest: {
  map: MapKind;
  style: ArtStyle;
  apply: () => void;
  resume: boolean;
  interrupted: boolean;
} | null = null;
let lastPhase = "";
let lastWave = 0;
let lastMap = "";
let ready = false;
let loadError = false;
let lastUiSignature = "";
let directionExplained = false;
let artStyle: "expedition" | "original" = "expedition";
let focused = false;
let zoomed = false;

let storedMotion: boolean | null = null;
try {
  const saved = localStorage.getItem("ava-reduced-motion");
  if (saved !== null) {
    storedMotion = saved === "true";
    reducedMotion = storedMotion;
  }
} catch {
  /* Storage can be disabled. */
}

const helmet =
  '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M11 29v-8a13 13 0 0 1 26 0v8l-5 10H16Z" fill="currentColor"/><rect x="15" y="15" width="18" height="13" rx="5" fill="#18303a"/><path d="M19 35h10" stroke="#f5a47d" stroke-width="3"/></svg>';
const missionReceipt = `
  <details id="mission-receipt" hidden>
    <summary><span>Mission Economy</span><span class="receipt-code" aria-hidden="true">ECON / 01</span></summary>
    <div class="receipt-terminal">
      <div id="receipt-summary" class="receipt-stats" role="group" aria-label="Crew and spending">
        <span><strong id="receipt-deployed">0</strong> deployed</span>
        <span><strong id="receipt-lost">0</strong> lost</span>
        <span><strong id="receipt-spent">0</strong> spent</span>
      </div>
      <table id="receipt-sources">
        <caption>Started with 230.</caption>
        <thead><tr><th scope="col">Credit Source</th><th scope="col">Spacebucks</th></tr></thead>
        <tbody>
          <tr><th scope="row">Outpost Supply</th><td id="receipt-supply">+0</td></tr>
          <tr><th scope="row">Defender Income</th><td id="receipt-growth">+0</td></tr>
          <tr><th scope="row">Alien Bounties</th><td id="receipt-bounties">+0</td></tr>
          <tr><th scope="row">Early-Wave Bonuses</th><td id="receipt-calls">+0</td></tr>
          <tr><th scope="row">Salvage Recovered</th><td id="receipt-salvage">+0</td></tr>
          <tr class="receipt-debit"><th scope="row">Crew Purchases</th><td id="receipt-purchases">−0</td></tr>
          <tr id="receipt-upgrade-row" class="receipt-debit" hidden><th scope="row">Unit Upgrades</th><td id="receipt-upgrades">−0</td></tr>
          <tr id="receipt-terrain-row" class="receipt-debit" hidden><th scope="row">Field Activations</th><td id="receipt-terrain">−0</td></tr>
        </tbody>
        <tfoot><tr><th scope="row">Ending Balance</th><td id="receipt-balance">0</td></tr></tfoot>
      </table>
    </div>
  </details>`;
const tacticalReportMarkup = `
  <details id="tactical-report" hidden>
    <summary>Combat Analysis <span class="receipt-code" aria-hidden="true">TACTICS / 01</span></summary>
    <div id="debrief"></div><div class="tactical-scroller" tabindex="0" role="region" aria-label="Scrollable defender performance table">
      <table class="tactical-table">
        <caption>Effective damage excludes overkill and includes splash. Finishing blows are attributed to the last damaging defender type.</caption>
        <thead><tr><th scope="col">Defender</th><th scope="col">Deployed</th><th scope="col">Spent</th><th scope="col">Lost</th><th scope="col">Salvaged</th><th scope="col">Damage</th><th scope="col">Plated Damage</th><th scope="col">Finishing Blows</th><th scope="col">Income</th></tr></thead>
        <tbody id="tactical-rows"></tbody>
      </table>
    </div>
  </details>`;
const returnUrl = labsReturn(import.meta.env.AVA_LABS_RETURN_URL, location.search);
app.innerHTML = `
  ${returnUrl ? `<a class="labs-return" href="${returnUrl}">Back to Labs</a>` : ""}
  <header class="site-header">
    <a class="wordmark" href="${base}" aria-label="Astronauts vs Aliens home"><span class="brand-icon" aria-hidden="true">${helmet}</span><span class="wordmark-copy" aria-hidden="true"><span class="wordmark-astronauts">ASTRONAUTS</span><span class="wordmark-versus">vs</span><span class="wordmark-aliens">ALIENS</span><span class="edition">${candidate.edition}</span></span></a>
    <nav aria-label="Main"><button id="campaign-nav" disabled class="nav-button" aria-haspopup="dialog">Campaign ${actionArrow}</button><span id="mode-label" class="nav-active">Standalone</span><button id="guide-open" class="nav-button">Field Guide ${actionArrow}</button><a href="https://github.com/tr3ylbry/astronauts-vs-aliens/tree/school-project-2019" target="_blank" rel="noopener noreferrer">The Original ${actionArrow}</a></nav>
    <span class="lab-mark">TREYDMARK<span>EXPERIMENTS IN PLAY</span></span>
  </header>
  <main id="mission">
    <section class="mission-heading" aria-labelledby="mission-title"><div><p class="eyebrow"><span class="signal-dot"></span> ${candidate.edition} <span class="eyebrow-line"></span> ORBITAL DEFENSE</p><h1 id="mission-title">A little space.<br class="mobile-break"> A lot to defend<span>.</span></h1></div><p class="mission-intro">A familiar crew. An unfamiliar frontier.<br>Build your defenses and hold the line.</p></section>
    <div id="launch" hidden><button id="launch-campaign" class="primary-button" aria-haspopup="dialog"></button><button id="quick-play" class="secondary-button">Quick Play</button><span id="launch-progress"></span></div>
    <div class="mission-bar"><div class="location"><span id="location-number" class="location-number">01</span><div><span class="micro-label">YOUR DESTINATION</span><h2 id="location-name">The Canyon</h2></div><span id="location-tag" class="location-tag">FIRST CONTACT</span><button id="map-open" disabled class="destination-button" aria-haspopup="dialog"><span id="map-open-label">Change Destination</span> ${actionArrow}</button></div><div class="mission-tools">${ORIGINAL_COMPARISON ? '<button id="art-toggle" disabled class="tool" aria-label="Show original art" aria-pressed="false">◈ <span>Expedition Art</span></button>' : ""}<button id="focus-toggle" class="tool" aria-label="Enter focused view" aria-pressed="false">⛶ <span>Focus</span></button><button id="play-guide" class="tool" aria-label="Field Guide">? <span>Guide</span></button><button id="sound-toggle" aria-label="Toggle sound effects" class="tool" aria-pressed="false" title="Toggle synthesized sound effects"><b class="fx-icon" aria-hidden="true">FX</b> <span>Effects Off</span></button><button id="music-toggle" aria-label="Play ambient music" class="tool" aria-pressed="false" title="Play original ambient music"><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M8 14V4l9-2v10M8 6l9-2" fill="none" stroke="currentColor" stroke-width="1.5"/><ellipse cx="5" cy="15" rx="3" ry="2" fill="currentColor"/><ellipse cx="14" cy="13" rx="3" ry="2" fill="currentColor"/></svg><span>Music Off</span></button><button id="audio-mix" class="tool" aria-haspopup="dialog" aria-controls="audio-settings" aria-label="Audio Volume controls" title="Music and FX volumes"><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M5 2v16M10 2v16M15 2v16M2 7h6M7 13h6M12 6h6" stroke="currentColor" stroke-width="1.5"/></svg><span>Mix</span></button><button id="motion-toggle" aria-label="Reduce decorative animation" class="tool" aria-pressed="${reducedMotion}" title="Reduce decorative animation">◌ <span>Reduced Motion</span></button><button id="restart" aria-label="Restart" class="tool" title="Restart Mission">↻ <span>Restart</span></button></div></div>
    <p id="save-warning" class="save-warning" role="status" hidden></p><p id="terrain-note" class="terrain-note">Open terrain. All nine defenders available.</p>
    <div class="play-layout">
      <section class="battle-panel" aria-label="Mission Control">
        <div class="telemetry"><div class="telemetry-item"><span class="micro-label">WALLET</span><strong id="credit-balance" class="credits" role="group" aria-label="230 credits available"><span aria-hidden="true">◈</span> <span id="credits">230</span></strong></div><div class="telemetry-item"><span class="micro-label">OUTPOST INTEGRITY</span><strong id="integrity" class="integrity" aria-label="3 shields remaining">◆ ◆ ◆</strong></div><div class="telemetry-item wave-item"><span class="micro-label"><span id="current-difficulty" hidden>HARD</span>WAVE <span id="wave-number">0</span> / ${MAPS.canyon.waves.length}</span><span class="wave-track" aria-hidden="true">${MAPS.canyon.waves.map((_, i) => `<i data-wave="${i + 1}"></i>`).join("")}</span></div><div class="time-controls"><button id="speed" aria-label="Switch to double speed" title="Simulation speed, independent of difficulty">1×</button><button id="pause" disabled aria-label="Pause Mission">Ⅱ <span>Pause</span></button></div></div>
        <div class="battle-scroll"><div class="board-stack"><div id="phaser" aria-hidden="true"></div><div id="battle-grid" class="battle-grid" role="grid" aria-label="Battlefield, 6 lanes and 9 columns" aria-describedby="grid-help"></div><div id="overlay" class="mission-overlay"><div class="overlay-card"><span class="overline">A TRANSMISSION FROM THE FRONTIER</span><div class="overlay-orbit">${helmet}</div><h2 id="overlay-title">Home is behind you.<br>Hold the line.</h2><p id="overlay-body">Defend the canyon through four incoming waves.<br>Deploy your crew. Keep the outpost standing.</p><div id="mode-choice" class="mode-choice"><span>Standalone · no saved stars.</span><button id="campaign-entry" class="nav-button" aria-haspopup="dialog" disabled>Explore Campaign ${actionArrow}</button></div><p id="result-distinction" hidden></p><p id="mission-rating" class="mission-rating" hidden></p><button id="start" class="primary-button" disabled><span>Preparing the mission…</span> ${actionArrow}</button><button id="plan" class="secondary-button" aria-haspopup="dialog" hidden>Inspect Field</button><div id="campaign-result-actions" class="campaign-result-actions" hidden><button id="campaign-next" class="secondary-button"><span id="campaign-next-label">Next Mission</span> ${actionArrow}</button><button id="operation-next" class="secondary-button" hidden></button><button id="campaign-return" class="secondary-button">Mission Control</button></div><p id="overlay-note" class="overlay-note">Pick a defender, then choose a tile. That's your first move.</p>${missionReceipt}${tacticalReportMarkup}</div></div></div></div>
        <div class="tactical-rail">
        <div id="lane-alerts" role="status" aria-atomic="true"></div>
        <div id="boss-track" hidden></div>
        <div id="objective-track" hidden></div>
        <div id="op-forecast" hidden></div>
        <div class="wave-control"><div class="wave-copy"><p id="wave-forecast" class="wave-forecast" aria-label="Wave briefing"><span id="wave-title"></span><span id="wave-composition"></span><span id="wave-tactic"></span></p><p id="wave-timing" class="wave-timing"></p><p id="wave-risk" class="wave-risk"></p></div><button id="call-wave" class="call-wave" disabled aria-describedby="wave-timing wave-risk" aria-keyshortcuts="N">Call Next Wave <span>+0</span></button><button aria-describedby="field-preview" id="terrain-action" class="call-wave" hidden disabled aria-keyshortcuts="G">Field Tool</button><span id="field-preview" hidden></span></div><div class="threat-strip"><p id="incoming-summary" aria-label="Incoming threats">Watching the approaches · next 5 seconds</p><div class="field-actions"><button id="salvage" class="salvage-button" aria-pressed="false" aria-label="Salvage a defender, recover 40% of its cost">⌁ Salvage <kbd>X</kbd></button><button id="field-zoom" aria-pressed="false" aria-label="Enlarge battlefield">⊕ Enlarge Field</button></div></div><aside id="passed-threat" hidden aria-label="Passed firing coverage"><p id="passed-summary" role="status"></p><details id="direction-help"><summary>Why can’t they fire?</summary><p>Fresh shots travel right. The marked hostile has passed the guns’ direct firing lines. If an empty forward firing tile remains, place a gun there and check armor. Salvage can open an occupied tile, but cannot restore a firing line after the hostile passes every legal muzzle. Removing its blocker lets it advance and may cost a shield. Splash and shots already in flight may still help. Farther-right placements can defend future arrivals.</p></details></aside><div class="field-status"><span id="status"><span class="signal-dot"></span> Awaiting your command</span><span id="coverage-status" class="coverage-status"></span><span id="defense-alert" class="defense-alert"></span><span id="countdown">4 WAVES · 3 SHIELDS · ONE OUTPOST</span></div>
        <div id="lesson" hidden><span></span><button id="counter" hidden>Choose Augie</button><button id="dismiss-lesson" aria-label="Dismiss tip">×</button></div>
        <p id="grid-help" class="grid-help"><span>On the field: <kbd>1</kbd>–<kbd>9</kbd> select crew</span><span><kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd> move · <kbd>Enter</kbd> deploy</span><span><kbd>P</kbd> pause · <kbd>X</kbd> salvage</span><span class="touch-help">Tap crew, then a tile. Enlarge for bigger targets.</span></p></div>
        <button id="crew-jump" class="secondary-button" aria-controls="commands" aria-expanded="false">Crew ›</button>
      </section>
      <aside class="crew-panel" id="commands" aria-labelledby="crew-title">
        <div id="command-bar"><button id="close-commands">‹ Field</button><button id="quick-salvage" aria-pressed="false">Salvage</button><button id="quick-field" hidden>Tool</button></div><div id="command-intel" aria-hidden="true"></div><div class="crew-heading"><h2 id="crew-title">Deploy Your Crew</h2><span id="supply-status">Supply +30 / 5s</span></div><div id="crew-pager" hidden>
        <button id="crew-prev" aria-label="Previous defenders" aria-controls="crew-list">←</button>
        <span id="crew-range" aria-live="polite" aria-atomic="true"></span>
        <button id="crew-next" aria-label="Next defenders" aria-controls="crew-list">→</button>
      </div>
      <div class="crew-list" id="crew-list" role="group" aria-label="Defender roster">${towerKinds
        .map((kind, i) => {
          const tower = TOWERS[kind];
          return `<button class="crew-card ${kind === "astro" ? "selected" : ""}" data-tower="${kind}" aria-pressed="${kind === "astro"}" aria-label="${tower.name}, ${tower.cost} credits. ${tower.description}"><span class="portrait" data-art-tower="${kind}" style="background-image:url('${base}art/${EXPEDITION_TOWERS[kind].file}')"></span><span class="crew-info"><span class="crew-role">${tower.role}</span><strong>${tower.name}</strong><span class="crew-description">${tower.description}</span></span><span class="crew-price"><span class="crew-cost">◈ ${tower.cost}</span><kbd>${i + 1}</kbd></span></button>`;
        })
        .join(
          "",
        )}</div><div class="crew-details"><div id="selected-detail"><strong>Astro Joe</strong><span>Steady fire. Your first line of defense.</span></div><div id="upgrade-options" class="upgrade-options" role="group" aria-label="In-mission defender specializations" hidden></div><div class="crew-detail-actions"><button id="back-deploy" class="secondary-button" hidden>Back to Crew</button><button id="crew-stats-toggle" class="secondary-button" aria-expanded="false" aria-controls="crew-stats">Unit Stats</button></div><section id="crew-stats" popover="auto" aria-labelledby="crew-stats-title"><button class="dialog-close" aria-label="Close Unit Stats">×</button><span class="eyebrow">CREW READOUT</span><h3 id="crew-stats-title">Astro Joe</h3><dl></dl></section></div></aside>
    </div>
    <div class="dispatch" id="announcement" role="status" aria-live="polite" aria-atomic="true">Select a crew member to get started.</div>
    <footer><span><span class="footer-dot"></span> MADE FOR THE JOY OF BUILDING.</span><span>A school project, reimagined. <button id="credits-open">Meet the Original Team ${actionArrow}</button></span></footer>
  </main>
  <dialog id="intel-dialog" aria-labelledby="intel-title"><button class="dialog-close" data-close aria-label="Close inspection">×</button><span class="eyebrow">TACTICAL PAUSE</span><h2 id="intel-title">Field Intel</h2><div id="intel-content"></div><div class="dialog-actions"><button class="primary-button" data-close>Back to Pause</button></div></dialog>
  <dialog id="guide-dialog" aria-labelledby="guide-title"><button class="dialog-close" data-close aria-label="Close Field Guide">×</button><span class="eyebrow">FIELD GUIDE / 001</span><h2 id="guide-title">Every outpost starts<br>with a good plan.</h2><ol><li><strong>Deploy.</strong> Choose one of nine crew cards, then click or tap an empty tile. Tanks absorb 80% of ordinary fire: ${TOWERS.tars.name} ignores plating; plasma and explosives partially pierce it. Astro Joe X and Moon Zeus hit clusters; the Frontier Flagship fires three rounds into one lane.</li><li><strong>Fund the Mission.</strong> Money Bushes produce 25 credits every 6 seconds; Money Trees produce 60 every 8. The outpost provides 30 every 5 seconds while supply is online.</li><li><strong>Buy Time.</strong> Asteroids block enemies. Place attackers behind them. Acid pools on Sky Bridge and The Nest prevent deployment, but aliens can cross them. Salvage returns 40% of a defender's cost.</li><li><strong>Hold the Line.</strong> Clear four waves. An alien reaching the left edge costs one shield. Lose all three and the outpost falls.</li></ol><p>Tab to the field to use shortcuts. Choose crew with 1–9, move with the arrow keys and deploy with Enter or Space. P pauses, X selects salvage, and Escape cancels selection. Moving to another tab pauses the mission. N calls an eligible wave early. G activates the available field tool.</p><p><strong>Bridge Escorts.</strong> In Bridge Under Siege and Crossfire a ManHunter shields other alien types within 0.9 tiles in its lane, reducing damage by 25%. Use splash to hit the escort and its group together.</p><p><strong>Plan a Defense.</strong> Pause and choose Inspect Field for lane health, enemy effects and upgrades. Hover or focus an empty tile to preview firing direction, splash at the nearest target, a barrier or income. Focus or hover a specialization for its estimated targets. A double ring marks a possible Heavy Rail follow-up. Blue arcs show escort protection. × marks a passed target at the muzzle. × followed by a number counts nearby hostiles, + followed by a number counts arrivals. Formation rows are groups, not lane numbers. Times run from wave start. In phone landscape, Crew opens beside the field.</p><p><strong>Special Operations.</strong> Win each sector’s second mission to unlock a separate operation in Campaign. Crossfire tests tight and spread formations. Blackout cuts supply for 25 seconds at a time. Containment sends twin bosses. Wins earn cosmetic commendations. Hold all three shields and meet the operation objective to earn mastery. Calling the final wave early moves the Blackout deadline too.</p><p><strong>Choose Your Pace.</strong> After a wave finishes entering, Call Next Wave brings the next arrival to three game seconds from now. Gain two credits per whole second saved, up to 40 per wave. Later waves move earlier by the same amount; surviving aliens stay on the field. Each wave can pay once. Lane warnings show actual arrivals in the next five game seconds: an arrow for ordinary enemies, a diamond for plated Tanks, and !! for Gargantua.</p><p><strong>Mastery.</strong> Each Normal campaign mission has an optional medal. Spending includes deployments, upgrades and field tools. Salvage restores credits without undoing spending. Randomized formations are practice. Reuse a lane seed with the same mission and difficulty to retry without changing your records.</p><p><strong>Read the Field.</strong> At the left edge, ! means exposed, ◇ means a Tank needs a counter, ○ marks a sheltered alien, + marks critical health, ≡ marks concentrated pressure and × warns of a slam. The lane report explains each warning. On a Tank, a blue bar marks escort shelter or plating that stops at least half the damage. A split mark means less resistance, including partial penetration. An orange outline marks a defender taking damage; a triangle and critical label mark health below 30%. On phones, Enlarge Field gives a closer view you can pan; Overview restores the whole field.</p><p><strong>Specialize and Adapt.</strong> Select a deployed Astro Joe, Augie, Moon Zeus or Asteroid to inspect two paid upgrade paths; choose one per defender for this mission. Salvage returns 40% of the base price. Upgrade costs are nonrefundable. Bridge Under Siege and Heart of the Swarm offer paid field tools with G and a visible cooldown button. Review Combat Analysis after a mission for damage, spending and income by defender type.</p><h3 class="guide-subtitle">Know the Invaders</h3><div class="alien-guide">${Object.entries(
    ENEMIES,
  )
    .map(
      ([kind, enemy]) =>
        `<article><span class="alien-portrait" data-art-enemy="${kind}" style="background-image:url('${base}art/${EXPEDITION_ENEMIES[kind as EnemyKind].file}')" aria-hidden="true"></span><div><h4>${enemy.name}</h4><p>${enemy.description}</p><small>${enemy.health} health · ${enemy.reward} credit bounty</small></div></article>`,
    )
    .join(
      "",
    )}</div><div class="dialog-actions"><button class="primary-button" data-close>Back to the Frontier ${actionArrow}</button></div></dialog>
  <dialog id="credits-dialog" aria-labelledby="credits-title"><button class="dialog-close" data-close aria-label="Close credits">×</button><span class="eyebrow">THE ORIGINAL CREW / 2019</span><h2 id="credits-title">Built together.<br>Explored further.</h2><p>The Original Astronauts vs Aliens was created for CSC 335 by <strong>Adrian Bao, Mauricio Herrera, Trey Bryant, and Tim Lukau.</strong></p><p>This browser edition is Trey's independent continuation, exploring animation, interaction, and game systems. ${ORIGINAL_COMPARISON ? "Original art is retained from the school project; its external provenance is still being documented." : "This Expedition-only prototype excludes historical school artwork. Public distribution still requires ownership and identity review."} Expedition artwork illustrates all three environments, nine defenders, and six alien types, with simulation-driven articulated motion. Frontier Flagship is an original interpretation of the school unit named Millennium Falcon; the original name and artwork remain in the school history. ${ORIGINAL_COMPARISON ? "Use the art switch to compare the illustrations with the retained school assets." : "The complete original project and contributor history remain preserved in the linked repository."}</p><div class="dialog-actions"><a class="primary-button" href="https://github.com/tr3ylbry/astronauts-vs-aliens/tree/school-project-2019" target="_blank" rel="noopener noreferrer">Explore the original project ${actionArrow}</a></div></dialog>
  <dialog id="map-dialog" aria-labelledby="map-title"><button class="dialog-close" data-close aria-label="Close destinations">×</button><span class="eyebrow">THREE ORIGINAL FRONTIERS</span><h2 id="map-title">Choose your destination.</h2><p id="map-warning">Each destination has four waves and the full original roster.</p><div class="destination-list">${(
    Object.keys(MAPS) as MapKind[]
  )
    .map((kind) => {
      const map = MAPS[kind];
      return `<button class="destination-card" data-map="${kind}" aria-label="Choose ${map.name}"><img loading="lazy" decoding="async" src="${base}art/${EXPEDITION_ENVIRONMENTS[kind].file}" alt="" width="144" height="81"><span><span class="micro-label">${map.number} / ${map.tag}</span><strong>${map.name}</strong><span>${map.description}</span></span>${actionArrow}</button>`;
    })
    .join(
      "",
    )}</div><div class="dialog-actions"><button id="campaign-switch" class="primary-button">Campaign Mission Control ${actionArrow}</button><button class="secondary-button" data-close>Keep Current Destination</button></div></dialog>
  <dialog id="asset-dialog" aria-labelledby="asset-title"><span class="eyebrow">MISSION RESOURCES</span><h2 id="asset-title">Preparing artwork…</h2><p id="asset-message" role="status">Your mission is paused while artwork loads.</p><progress id="asset-progress" aria-label="Loading artwork"></progress><div class="dialog-actions"><button id="asset-retry" class="primary-button" hidden>Retry Artwork</button><button id="asset-cancel" class="secondary-button" hidden>Keep Current Mission</button></div></dialog>
  ${campaignMarkup}
  <dialog id="audio-settings" aria-labelledby="audio-settings-title"><button class="dialog-close" data-close aria-label="Close Audio Volume controls">×</button><span class="eyebrow">AUDIO / MIX</span><h3 id="audio-settings-title">Set Your Balance</h3><p>Adjust music and FX volumes here.</p><label for="fx-volume">FX Volume <output id="fx-volume-value" aria-hidden="true">65%</output></label><input id="fx-volume" type="range" min="0" max="100" value="65" aria-valuetext="65%"><label for="music-volume">Music Volume <output id="music-volume-value" aria-hidden="true">65%</output></label><input id="music-volume" type="range" min="0" max="100" value="65" aria-valuetext="65%"></dialog>
  <dialog id="restart-dialog" aria-labelledby="restart-title"><span class="eyebrow">MISSION CONTROL</span><h2 id="restart-title">Start a fresh mission?</h2><p>Your current deployment and progress will be reset.</p><div class="dialog-actions"><button id="restart-cancel" class="secondary-button">Keep Playing</button><button id="restart-confirm" class="primary-button">Restart Mission ${actionArrow}</button></div></dialog>
`;

const get = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
// WebKit does not consistently pan a focused overflow region with arrow keys.
// Handle only unmodified keys on the region itself, preserving AT shortcuts.
const tacticalScroller = document.querySelector<HTMLElement>(".tactical-scroller")!;
tacticalScroller.addEventListener("keydown", (event) => {
  if (event.target !== tacticalScroller || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
      !["ArrowLeft", "ArrowRight"].includes(event.key) ||
      tacticalScroller.scrollWidth <= tacticalScroller.clientWidth) return;
  event.preventDefault();
  tacticalScroller.scrollLeft += event.key === "ArrowRight" ? 80 : -80;
});
const wavePanel = document.querySelector<HTMLElement>(".wave-control")!;
const waveTiming = get("wave-timing");
window.addEventListener("resize", () => {
  wavePanel.style.minHeight = "";
});
const directionSummary = document.querySelector<HTMLElement>("#direction-help summary")!;
directionSummary.addEventListener("pointerdown", (event) => {
  // Live wave/coverage readouts can move this disclosure during a gesture.
  // Preserve its native click target without freezing gameplay or page updates.
  if (event.isPrimary && event.button === 0) directionSummary.setPointerCapture(event.pointerId);
});
// Preserve the hit-tested text node during a held pointer gesture in WebKit.
function setControlLabel(element: HTMLElement, text: string): void {
  const node = element.firstChild;
  if (node instanceof Text && element.childNodes.length === 1) {
    if (node.data !== text) node.data = text;
  } else if (element.textContent !== text) element.textContent = text;
}
const start = get<HTMLButtonElement>("start");
const pause = get<HTMLButtonElement>("pause");
const overlay = get("overlay");
const grid = get("battle-grid");
const roster = get("crew-list");
const pager = get("crew-pager");
const cards = Array.from(roster.querySelectorAll<HTMLButtonElement>("[data-tower]"));

function showCrewRange() {
  const width = roster.clientWidth;
  pager.hidden = !width || roster.scrollWidth <= width + 1;
  if (pager.hidden) return;
  const left = roster.scrollLeft;
  const right = left + width;
  const visible = cards.filter(card =>
    card.offsetLeft + card.offsetWidth / 2 >= left &&
    card.offsetLeft + card.offsetWidth / 2 <= right
  );
  if (!visible.length) return;
  const first = cards.indexOf(visible[0]) + 1;
  const last = first + visible.length - 1;
  const range = `Crew ${first}–${last} of ${cards.length}`;
  if (get("crew-range").textContent !== range) get("crew-range").textContent = range;
  get("crew-prev").setAttribute("aria-disabled", String(left <= 1));
  get("crew-next").setAttribute("aria-disabled", String(right >= roster.scrollWidth - 1));
}
for (const [id, direction] of [["crew-prev", -1], ["crew-next", 1]] as const) {
  get(id).addEventListener("click", () => {
    if (get(id).getAttribute("aria-disabled") === "true") return;
    const step = cards[1].offsetLeft - cards[0].offsetLeft;
    const count = Math.max(1, Math.round(roster.clientWidth / step));
    roster.scrollBy({ left: direction * count * step });
  });
}
roster.addEventListener("scroll", showCrewRange, { passive: true });
let lastWidth = 0;
function resizeRoster() {
  if (roster.clientWidth !== lastWidth) {
    lastWidth = roster.clientWidth;
    const card = cards.find(item => item.getAttribute("aria-pressed") === "true");
    if (card) revealCrewCard(card);
  }
  showCrewRange();
}
new ResizeObserver(() => requestAnimationFrame(resizeRoster)).observe(roster);

function revealCrewCard(card: HTMLButtonElement) {
  if (card.offsetLeft < roster.scrollLeft)
    roster.scrollLeft = card.offsetLeft;
  else if (card.offsetLeft + card.offsetWidth > roster.scrollLeft + roster.clientWidth)
    roster.scrollLeft = card.offsetLeft + card.offsetWidth - roster.clientWidth;
}
const announcement = get("announcement");
const cells: HTMLButtonElement[] = [];
const inspector = new CrewInspector(
  get<HTMLButtonElement>("crew-stats-toggle"),
  get("crew-stats"),
);
const music = new AmbientMusic(`${base}audio/orbital-drift.wav?v=128`, (state) => {
  const button = get("music-toggle");
  button.dataset.state = state;
  button.setAttribute(
    "aria-pressed",
    String(state === "playing" || state === "starting"),
  );
  const labels = {
    off: "Play ambient music", starting: "Stop ambient music",
    playing: "Stop ambient music", paused: "Resume ambient music",
    error: "Retry ambient music",
  };
  const text = {
    off: "Music Off", starting: "Loading Music…", playing: "Music On",
    paused: "Resume Music", error: "Retry Music",
  };
  button.setAttribute("aria-label", labels[state]);
  button.setAttribute("aria-busy", String(state === "starting"));
  button.querySelector("span")!.textContent = text[state];
  if (state === "error")
    announce("Music could not start. Tap Retry Music to try again.");
});
get("music-toggle").addEventListener("click", () => music.toggle());
for (const channel of ["fx", "music"] as const) {
  const input = get<HTMLInputElement>(`${channel}-volume`);
  input.value = String(DEFAULT_AUDIO_VOLUME * 100);
  input.addEventListener("input", () => {
    const value = input.valueAsNumber / 100;
    const percent = `${Math.round(value * 100)}%`;
    get(`${channel}-volume-value`).textContent = percent;
    input.setAttribute("aria-valuetext", percent);
    if (channel === "music") music.setVolume(value);
    else { audio.setVolume(value); audio.play("income"); }
  });
}

let focusIndex = 0;
let upgradeTarget: { row: number; col: number } | null = null;

let quotedAt: number | undefined;
function announce(message: string): void {
  quotedAt = message.startsWith("Need ") ? simulation.snapshot().credits : undefined;
  announcement.textContent = message;
}
function select(kind: TowerKind | "salvage" | null, revealCard = false): void {
  if (simulation.difficulty === "no-growth" && (kind === "bush" || kind === "tree")) {
    announce("No-Growers Challenge: income plants cannot be deployed. Choose an armed defender.");
    return;
  }
  upgradeTarget = null;
  selected = kind;
  cards.forEach((card) => {
    const active = card.dataset.tower === kind;
    card.classList.toggle("selected", active);
    card.setAttribute("aria-pressed", String(active));
  });
  renderSelection(simulation.snapshot());
  const card = cards.find((item) => item.dataset.tower === kind);
  if (card) {
    // Measure after the new details have reflowed. Leave vertical room for
    // wave text to wrap at high zoom without moving focus off the grid.
    const bounds = card.getBoundingClientRect();
    if (revealCard && (bounds.top < 0 || bounds.bottom > innerHeight))
      card.scrollIntoView({ block: "center", inline: "nearest" });
    revealCrewCard(card);
  }
  get("quick-salvage").setAttribute("aria-pressed", String(kind === "salvage"));
  get("salvage").setAttribute("aria-pressed", String(kind === "salvage"));
  announce(
    kind === "salvage"
      ? "Salvage selected. Choose a defender to recover 40% of its cost."
      : kind
        ? `${TOWERS[kind].name} selected. Choose an empty tile.`
        : "Selection cleared.",
  );
}

const learned = new Set<string>();
function updateLesson(state: Snapshot) {
  const lesson = get("lesson");
  const armor = state.nextWave?.enemies.includes("tank") && !learned.has("armor") &&
    !state.towers.some(t => TOWERS[t.kind].armorPierce > 0);
  const upgrade = !learned.has("upgrade") && state.towers.find(t => !t.upgrade && upgradesFor(t.kind).length);
  const terrain = !learned.has(state.mission) &&
    (state.mission === "bridge-under-siege" || state.mission === "heart-of-the-swarm");
  lesson.hidden = state.phase !== "playing" || !!get("lane-alerts").textContent || (!armor && !upgrade && !terrain);
  if (lesson.hidden) return;
  const key = armor ? "armor" : terrain ? state.mission : "upgrade";
  if (lesson.dataset.tip === key) return;
  lesson.dataset.tip = key;
  lesson.querySelector("span")!.textContent = armor
    ? "Tanks inbound. Augie ignores plating."
    : terrain ? state.mission === "heart-of-the-swarm"
      ? "Pulse when enemies cross acid. Check the damage preview before spending."
      : "Use the field as a group enters. It slows movement for six seconds."
    : "Select a deployed Joe, Augie, Moon Zeus or Asteroid to upgrade.";
  get("counter").hidden = !armor;
}
get("dismiss-lesson").addEventListener("click", () => {
  learned.add(get("lesson").dataset.tip!);
  updateLesson(simulation.snapshot());
  cells[focusIndex].focus({ preventScroll: true });
});
get("counter").addEventListener("click", () => {
  learned.add("armor");
  select("tars", true);
  updateLesson(simulation.snapshot());
  cells[focusIndex].focus({ preventScroll: true });
});

function renderSelection(state: Snapshot): void {
  const detail = get("selected-detail");
  const showBudget = campaignMode && !simulation.operation && simulation.difficulty === "normal" &&
    simulation.formationSeed === undefined;
  if (state.phase === "ready") upgradeTarget = null;
  const installed = upgradeTarget
    ? state.towers.find((tower) =>
        tower.row === upgradeTarget!.row && tower.col === upgradeTarget!.col)
    : undefined;
  if (upgradeTarget && !installed) upgradeTarget = null;
  const readout = crewDetails(
    selected === "salvage" ? selected : installed?.kind ?? selected,
    state,
    selected === "salvage" ? cursor : upgradeTarget ?? cursor,
  );
  inspector.update(readout);
  const upgradeBox = get<HTMLElement>("upgrade-options");
  const choices = installed ? upgradesFor(installed.kind) : [];
  const upgradeSignature = installed && choices.length
    ? `${installed.id}/${installed.upgrade ?? "base"}/${showBudget ? state.economy.spent : ""}`
    : "";
  if (upgradeBox.dataset.target !== upgradeSignature) {
    upgradeBox.dataset.target = upgradeSignature;
    upgradeBox.replaceChildren();
    if (installed && choices.length) {
      const heading = document.createElement("p");
      heading.tabIndex = -1;
      heading.textContent = installed.upgrade
        ? `Specialized: ${upgradeFor(installed.kind, installed.upgrade)?.name ?? installed.upgrade}`
        : `Upgrade ${TOWERS[installed.kind].name} · Choose one path`;
      upgradeBox.append(heading);
      if (!installed.upgrade)
        for (const choice of choices) {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "secondary-button";
          button.dataset.upgrade = choice.id;
          const stats = document.createElement("small");
          stats.textContent = choice.damage ? `${choice.damage} damage every ${choice.cooldown}s` : "Passive defense";
          button.append(`${choice.name} · ${choice.cost} credits`, stats);
          const effect = document.createElement("span");
          effect.textContent = choice.description;
          button.append(effect);
          if (showBudget) {
            const preview = purchaseImpact(state, choice.cost);
            if (preview) {
              const impact = document.createElement("small");
              impact.textContent = preview.slice(3);
              button.append(impact);
              button.setAttribute("aria-description", impact.textContent);
            }
          }
          button.title = choice.description;
          button.setAttribute("aria-label", `${choice.name}, ${choice.cost} credits. ${stats.textContent}. ${choice.description}`);
          upgradeBox.append(button);
        }
    }
  }
  upgradeBox.hidden = !installed || choices.length === 0;
  get("back-deploy").hidden = upgradeBox.hidden;
  if (installed && choices.length && !installed.upgrade) updateUpgradePreviews(upgradeBox, state, installed);
  upgradeBox.querySelectorAll<HTMLButtonElement>("button[data-upgrade]").forEach((button) => {
    const choice = choices.find((item) => item.id === button.dataset.upgrade);
    button.disabled = state.phase !== "playing" || !choice || state.credits < choice.cost;
  });
  const status = installed
    ? `Lane ${installed.row + 1}, tile ${installed.col + 1} · ${Math.ceil(installed.health)} health remaining`
    : readout.status;
  const preview = showBudget && selected && selected !== "salvage" && !installed
    ? purchaseImpact(state, TOWERS[selected].cost) : "";
  const caution = simulation.operation === "blackout" && state.wave === 4 && !simulation.latePurchases
    ? "Buying or upgrading now forfeits Night Watch."
    : simulation.operation === "crossfire" && state.economy.purchases === 12 && !installed
    ? "Another deployment forfeits Elite Twelve." : "";
  const lines = [readout.title, readout.description, status + preview];
  if (caution && selected && selected !== "salvage" && state.integrity === 3) lines.push(caution);
  const detailSignature = lines.join("|");
  if (detail.dataset.signature === detailSignature) return;
  detail.dataset.signature = detailSignature;
  detail.replaceChildren(
    ...lines.map((line, index) => {
      const element = document.createElement(
        index === 0 ? "strong" : index === 1 ? "span" : "small",
      );
      element.textContent = line;
      return element;
    }),
  );
}
get("back-deploy").addEventListener("click", () => {
  upgradeTarget = null;
  renderSelection(simulation.snapshot());
  const card = cards.find(item => item.dataset.tower === selected) ?? cards[0];
  revealCrewCard(card);
  card.focus();
});
get("upgrade-options").addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>("button[data-upgrade]");
  const target = upgradeTarget;
  if (!button || !target) return;
  const result = simulation.upgrade(target.row, target.col, button.dataset.upgrade as UpgradeId);
  announce(result.message);
  render(simulation.snapshot());
  // Purchasing removes both branch buttons. Keep keyboard focus on the result
  // instead of dropping it on the document body while combat continues.
  if (result.ok) get("upgrade-options").querySelector<HTMLElement>("p")?.focus();
});
for (let row = 0; row < ROWS; row++) {
  const gridRow = document.createElement("div");
  gridRow.setAttribute("role", "row");
  for (let col = 0; col < COLS; col++) {
    const button = document.createElement("button");
    button.className = "field-cell";
    button.type = "button";
    button.setAttribute("role", "gridcell");
    button.setAttribute(
      "aria-label",
      `Lane ${row + 1}, tile ${col + 1}, empty`,
    );
    button.tabIndex = row === 0 && col === 0 ? 0 : -1;
    const index = row * COLS + col;
    button.addEventListener("focus", () => {
      cells[focusIndex].tabIndex = -1;
      focusIndex = index;
      button.tabIndex = 0;
      cursor = { row, col };
      renderSelection(simulation.snapshot());
    });
    button.addEventListener("pointerenter", () => {
      cursor = { row, col };
      renderSelection(simulation.snapshot());
    });
    button.addEventListener("pointerleave", () => {
      if (document.activeElement !== button) cursor = null;
      renderSelection(simulation.snapshot());
    });
    button.addEventListener("blur", () => {
      cursor = null;
      renderSelection(simulation.snapshot());
    });
    button.addEventListener("click", (event) => {
      // WebKit does not always focus buttons on pointer activation.
      if (event.detail > 0) button.focus({ preventScroll: true });
      const installed = simulation.snapshot().towers.find((tower) => tower.row === row && tower.col === col);
      if (selected !== "salvage" && installed && upgradesFor(installed.kind).length) {
        learned.add("upgrade");
        updateLesson(simulation.snapshot());
        if (compactField.matches && focused && !zoomed) setCommands(true);
        upgradeTarget = { row, col };
        renderSelection(simulation.snapshot());
        const options = get("upgrade-options");
        options.scrollIntoView({ block: "nearest", inline: "nearest" });
        // Keyboard activation should land at the choices, even if neither is affordable.
        if (event.detail === 0) options.querySelector("p")?.focus({ preventScroll: true });
        announce(installed.upgrade
          ? `${TOWERS[installed.kind].name}: ${upgradeFor(installed.kind, installed.upgrade)?.name}. Specialization already purchased.`
          : `${TOWERS[installed.kind].name} selected for specialization. Choose one upgrade path.`);
        return;
      }
      if (!selected) {
        announce("Choose a defender from your crew first.");
        return;
      }
      const caution =
        selected === "salvage"
          ? null
          : placementWarning(selected, simulation.snapshot(), row, col);
      const result =
        selected === "salvage"
          ? simulation.remove(row, col)
          : simulation.place(selected, row, col);
      const limit = result.ok && selected !== "salvage" && simulation.operation === "crossfire"
        && simulation.snapshot().economy.purchases === 12;
      announce([result.message, result.ok && caution, limit && "Twelve deployed. Another purchase misses Elite Twelve. Upgrades are safe."].filter(Boolean).join(" "));
      if (result.ok) upgradeTarget = null;
      button.classList.toggle("invalid-cell", !result.ok);
      setTimeout(() => button.classList.remove("invalid-cell"), 400);
      render(simulation.snapshot());
    });
    button.addEventListener("keydown", (event) => {
      if (event.defaultPrevented || event.isComposing || event.shiftKey ||
          event.altKey || event.ctrlKey || event.metaKey) return;
      let next = index;
      if (event.key === "ArrowRight")
        next = row * COLS + Math.min(COLS - 1, col + 1);
      else if (event.key === "ArrowLeft")
        next = row * COLS + Math.max(0, col - 1);
      else if (event.key === "ArrowDown")
        next = Math.min(ROWS - 1, row + 1) * COLS + col;
      else if (event.key === "ArrowUp")
        next = Math.max(0, row - 1) * COLS + col;
      else return;
      event.preventDefault();
      cells[next].focus();
    });
    gridRow.append(button);
    cells.push(button);
  }
  grid.append(gridRow);
}

function render(state: Snapshot): void {
  const hard = simulation.difficulty === "hard";
  const challenged = simulation.difficulty !== "normal";
  const difficultyName = DIFFICULTY_LABELS[simulation.difficulty];
  const seed = simulation.formationSeed;
  const practice = seed !== undefined;
  const operation = simulation.operation;
  const op = operation && OPERATIONS[operation];
  const ratedCampaign = campaignMode && !challenged && !practice && !op;
  if (campaignMode && operation && state.phase === "won" && completedAttempt !== simulation.attemptId) {
    completedAttempt = simulation.attemptId;
    if (campaignSave.progress.best[OPERATIONS[operation].host]) {
      commendations.award(operation);
      const earned = operationMastery(simulation, state)?.earned;
      firstMastery = !!earned && !honors.earned.has(operation);
      if (earned) honors.award(operation);
      audio.play("medal");
    }
  }
  const objective = mastery(state, simulation.supportReport().bridgePeak);
  if (
    ratedCampaign &&
    state.phase === "won" &&
    completedAttempt !== simulation.attemptId
  ) {
    completedAttempt = simulation.attemptId;
    completion = completionRecorder.observe(simulation, campaignSave.progress);
    if (completion) {
      campaignSave.save();
      previousBest = records.best(state.mission);
      records.record(state, simulation.supportReport().bridgePeak);
      if (objective.earned) audio.play("medal");
      if (MISSIONS[state.mission].order % 2 === 0) audio.play("sector");
    }
  }
  if (campaignMode && challenged && !practice && state.phase === "won" && completedAttempt !== simulation.attemptId) {
    completedAttempt = simulation.attemptId;
    badges.award(state.mission, simulation.difficulty);
  }
  showSaveWarning();
  const passed = laneThreats(state).filter((t) => t.passed);
  const fieldTool = simulation.environmentAction();
  const bosses = state.enemies.filter(enemy => enemy.kind === "gargantua").map(enemy => ({
    lane: enemy.row + 1, hp: Math.ceil(enemy.health), charging: simulation.bossCharging(enemy.id),
  }));
  const alerts = laneAlerts(state, fieldTool, id => simulation.bossCharging(id));
  const signature = JSON.stringify([
    alerts, state.pendingSpawns, objective.detail, bosses, fieldTool?.preview,
    fieldTool && Math.ceil(fieldTool.cooldown),
    ready,
    assetBusy,
    focused,
    zoomed,
    state.incoming.map((item) => [
      item.row,
      item.threat,
      item.count,
      Math.ceil(item.in),
    ]),
    state.nextWave?.canLaunch,
    state.nextWave?.reward,
    state.map,
    state.mission,
    simulation.attemptId,
    campaignMode,
    simulation.difficulty,
    state.phase,
    Math.floor(state.elapsed),
    state.credits,
    state.integrity,
    state.kills,
    state.wave,
    state.speed,
    state.enemies.length,
    passed.map((t) => [t.row, t.enemy.id, t.rescueCol]),
    state.towers.map(({ id, kind, row, col, health, upgrade }) => ({
      id,
      kind,
      row,
      col,
      health,
      upgrade,
    })),
  ]);
  if (signature === lastUiSignature) return;
  lastUiSignature = signature;
  if (quotedAt !== undefined && state.credits !== quotedAt) announce("");
  const alertBox = get("lane-alerts");
  const warning = alerts.slice(0, 2).map(a => (a.row < 0 ? "" : "L" + (a.row + 1) + " · ") + a.label).join(" / ");
  if (warning !== alertBox.textContent) alertBox.textContent = warning;
  for (let row = 0; row < ROWS; row++) {
    const cell = cells[row * COLS];
    const alert = alerts.find(a => a.row === row);
    if (alert?.code !== cell.dataset.alert || (alert && alert.label !== cell.title)) {
      if (alert) {
        cell.dataset.alert = alert.code;
        cell.title = alert.label;
      } else {
        delete cell.dataset.alert;
        cell.removeAttribute("title");
      }
      const lane = cell.parentElement!;
      if (alert) lane.setAttribute("aria-description", alert.label);
      else lane.removeAttribute("aria-description");
    }
  }
  const objectiveTrack = get("objective-track");
  updateObjective(objectiveTrack, simulation, state, ratedCampaign, objective);
  updateLesson(state);
  const track = get("boss-track");
  track.hidden = !bosses.length || state.phase === "lost";
  const bossKey = JSON.stringify(bosses);
  if (bossKey !== track.dataset.bosses) {
    if (bosses.length && !track.childElementCount && state.phase === "playing")
      announce("Gargantua arrived in lane " + bosses[0].lane + ".");
    track.dataset.bosses = bossKey;
    track.replaceChildren(...bosses.map(({lane, hp, charging}) => {
      const line = document.createElement("div");
      line.textContent = `L${lane} · Gargantua ${hp} ${charging ? "· SLAM!" : ""}`;
      line.classList.toggle("charging", charging);
      const bar = document.createElement("meter");
      bar.max = ENEMIES.gargantua.health;
      bar.value = hp;
      bar.setAttribute("aria-label", "Gargantua health, lane " + lane);
      line.append(bar);
      return line;
    }));
  }
  get<HTMLButtonElement>("map-open").disabled =
    (!ready && !loadError) || assetBusy;
  const artToggle = document.querySelector<HTMLButtonElement>("#art-toggle");
  if (artToggle) artToggle.disabled = !ready || assetBusy;
  get<HTMLButtonElement>("campaign-nav").disabled = !ready || assetBusy;
  get<HTMLButtonElement>("campaign-entry").disabled = !ready || assetBusy;
  get("mode-label").textContent = op ? "Special Operation" : practice ? "Practice" : challenged
    ? difficultyName
    : campaignMode
      ? "Campaign"
      : "Standalone";
  get("current-difficulty").hidden = !challenged;
  get("current-difficulty").textContent = hard ? "HARD" : challenged ? difficultyName.toUpperCase() : "";
  get("mode-choice").hidden = campaignMode || state.phase !== "ready";
  get("launch").hidden = focused || get("mode-choice").hidden;
  if (!get("launch").hidden) {
    const progress = campaignSummary(campaignSave.progress);
    get("launch-campaign").textContent = progress.completed ? "Continue Campaign" : "Start Campaign";
    get("launch-progress").textContent = progress.completed
      ? `${progress.completed}/6 missions · ${progress.stars}/18 stars` : "Campaign saves stars · Quick Play starts a standalone mission";
    for (const id of ["launch-campaign", "quick-play"]) get<HTMLButtonElement>(id).disabled = !ready || assetBusy;
  }
  renderSelection(state);
  const threatBox = get("passed-threat");
  const help = get<HTMLDetailsElement>("direction-help");
  if (state.phase === "ready") {
    directionExplained = false;
    help.open = false;
  }
  threatBox.hidden = passed.length === 0;
  const advice = passed.map(threatAdvice).join(" ");
  if (get("passed-summary").textContent !== advice)
    get("passed-summary").textContent = advice;
  if (passed.length && !directionExplained) {
    help.open = true;
    directionExplained = true;
  }
  const growers = state.towers.filter((x) => TOWERS[x.kind].income > 0).length;
  get("supply-status").textContent =
    operation === "blackout" ? supplyStatus(state.elapsed) : `Supply +30 in ${state.economy.supplyIn}s · ${growers} income ${growers === 1 ? "unit" : "units"}`;
  const map = MAPS[state.map];
  const mission = op ? { ...MISSIONS[state.mission], ...op } : MISSIONS[state.mission];
  document.body.classList.toggle("focused-play", focused);
  document.body.classList.toggle("zoomed-field", zoomed);
  get("focus-toggle").setAttribute("aria-pressed", String(focused));
  get("focus-toggle").setAttribute(
    "aria-label",
    focused ? "Leave focused view" : "Enter focused view",
  );
  const upcoming = state.nextWave;
  const diagram = get("op-forecast");
  const expected = upcoming ? simulation.operationLanes(upcoming.number) : [];
  const diagramKey = upcoming && expected.length ? operation + "/" + upcoming.number : "";
  if (diagram.dataset.wave !== diagramKey) {
    diagram.dataset.wave = diagramKey;
    diagram.hidden = !diagramKey;
    diagram.replaceChildren();
    if (upcoming && expected.length) {
      const preview = formation(simulation.waves[upcoming.number - 1], true);
      preview.querySelector("small")!.prepend("Next · L" + expected.join(" + L") + " · ");
      diagram.append(preview);
    }
  }
  const counts = new Map<string, number>();
  for (const kind of upcoming?.enemies ?? [])
    counts.set(ENEMIES[kind].name, (counts.get(ENEMIES[kind].name) ?? 0) + 1);
  get("wave-title").textContent = upcoming
    ? `UP NEXT · ${waveTitle(upcoming.title)} · ${upcoming.enemies.length} hostiles${upcoming.enemies.includes("tank") ? ` · ${upcoming.enemies.filter((kind) => kind === "tank").length} plated` : ""}`
    : state.phase === "won"
      ? "OUTPOST SECURED · All waves cleared."
      : state.phase === "lost"
        ? "MISSION ENDED · Try a new formation."
        : "FINAL WAVE · Clear every remaining hostile.";
  get("wave-composition").textContent = upcoming
    ? [...counts].map(([name, count]) => `${count} ${name}`).join(" / ")
    : "";
  get("wave-tactic").textContent =
    upcoming?.briefing ??
    (state.pendingSpawns > 0
      ? (
          simulation.waves[state.wave - 1] as
            import("./game/content").Wave | undefined
        )?.briefing
      : "") ??
    "";
  if (state.mission === "heart-of-the-swarm" && upcoming?.number === 4)
    get("wave-tactic").textContent = "Alert · Lanes " + simulation.columnLanes().join(" and ") + " · " + upcoming.briefing;
  const call = get<HTMLButtonElement>("call-wave");
  call.classList.toggle("available", !!upcoming?.canLaunch);
  call.disabled = assetBusy || !upcoming?.canLaunch;
  setControlLabel(call.querySelector("span")!, upcoming?.canLaunch
    ? `+${upcoming.reward} credits · ${Math.round(upcoming.secondsSaved)}s sooner`
    : "N");
  call.setAttribute(
    "aria-label",
    upcoming?.canLaunch
      ? `Call wave ${upcoming.number} early for ${upcoming.reward} credits`
      : "Call next wave early",
  );
  const fieldButton = get<HTMLButtonElement>("terrain-action");
  get("field-preview").hidden = !fieldTool;
  get("field-preview").textContent = fieldTool
    ? fieldTool.preview + (ratedCampaign ? purchaseImpact(state, fieldTool.cost) : "") : "";
  const quick = get<HTMLButtonElement>("quick-field");
  quick.hidden = !fieldTool;
  quick.disabled = assetBusy || !fieldTool?.available;
  if (fieldTool) {
    setControlLabel(quick, (state.map === "bridge" ? "Slow " : "Acid ") +
      (fieldTool.cooldown ? Math.ceil(fieldTool.cooldown) + "s" : fieldTool.cost));
    quick.setAttribute("aria-label", fieldTool.label + ". " + fieldTool.preview + ". " + fieldTool.reason);
  }
  fieldButton.hidden = !fieldTool;
  fieldButton.disabled = assetBusy || !fieldTool?.available;
  if (fieldTool) {
    setControlLabel(fieldButton, `${fieldTool.label} · ${fieldTool.cooldown ? `${Math.ceil(fieldTool.cooldown)}s` : `${fieldTool.cost} credits`}`);
    fieldButton.setAttribute("aria-label", `${fieldTool.label}. ${fieldTool.description} ${fieldTool.reason}`);
    fieldButton.title = fieldTool.description;
  }
  const [timing, risk] = waveCallDetails(state);
  // The compact offer can expire between aiming and pressing, before pointer
  // capture starts. Keep its measured space while firing help is in use.
  if (threatBox.hidden || timing) {
    wavePanel.style.minHeight = "";
  } else if (!waveTiming.hidden) {
    wavePanel.style.minHeight = `${wavePanel.offsetHeight}px`;
  }
  waveTiming.textContent = timing;
  waveTiming.hidden = !timing;
  get("wave-risk").textContent = operation === "blackout" && upcoming?.number === 4 && upcoming.canLaunch
    ? "Calling now moves the Night Watch cutoff to 3s. " + risk : risk;
  get("incoming-summary").textContent = state.incoming.length
    ? state.incoming
        .map(
          (item) =>
            `L${item.row + 1} ${item.threat === "heavy" ? "!!" : item.threat === "armored" ? "◇" : "›"} ${[...item.kinds].sort((a, b) => Number(b === "gargantua") - Number(a === "gargantua")).map((kind) => (kind === "scout" ? "Scout" : ENEMIES[kind].name)).join(" + ")} ${item.count > 1 ? "· first " : ""}in ${Math.ceil(item.in)}s`,
        )
        .join(" · ")
    : "Watching the approaches · next 5 seconds";
  const critical = state.towers.filter(
    (tower) => tower.health / TOWERS[tower.kind].health < 0.3,
  );
  get("defense-alert").textContent = critical.length
    ? `⚠ ${critical.length} critical · ${critical
        .slice(0, 2)
        .map((tower) => `L${tower.row + 1} ${TOWERS[tower.kind].name}`)
        .join(", ")}`
    : "";
  document.title = `Astronauts vs Aliens — ${campaignMode ? mission.title : map.name}${challenged ? ` · ${difficultyName}` : ""}`;
  grid.inert = assetBusy || state.phase !== "playing";
  get("location-name").textContent = campaignMode ? mission.title : map.name;
  setControlLabel(get("map-open-label"), campaignMode
    ? "Mission Control"
    : "Change Destination");
  get("location-number").textContent = campaignMode
    ? String(mission.order).padStart(2, "0")
    : map.number;
  get("location-tag").textContent = op ? "SPECIAL OPERATION / " + map.name : challenged
    ? (hard ? "HARD PROTOTYPE" : difficultyName.toUpperCase())
    : campaignMode
      ? `CAMPAIGN / ${map.name}`
      : map.tag;
  get("terrain-note").textContent = op ? op.tactics : hard
    ? "First Contact · Hard: compact relays, more Sprinters and Tanks. Results do not save stars."
    : challenged ? DIFFICULTY_DETAILS[simulation.difficulty] : map.description;
  document.querySelectorAll<HTMLElement>("[data-map]").forEach((card) => {
    card.setAttribute("aria-pressed", String(card.dataset.map === state.map));
  });
  get("credits").textContent = String(state.credits);
  get("credit-balance").setAttribute(
    "aria-label",
    `${state.credits} credits available`,
  );
  get("integrity").textContent = Array.from({ length: 3 }, (_, i) =>
    i < state.integrity ? "◆" : "◇",
  ).join(" ");
  get("integrity").setAttribute(
    "aria-label",
    `${state.integrity} shields remaining`,
  );
  get("wave-number").textContent = String(state.wave);
  setControlLabel(get("speed"), `${state.speed}×`);
  get("speed").setAttribute(
    "aria-label",
    `Switch to ${state.speed === 1 ? "double" : "normal"} speed`,
  );
  document
    .querySelectorAll<HTMLElement>("[data-wave]")
    .forEach((item) =>
      item.classList.toggle("filled", Number(item.dataset.wave) <= state.wave),
    );
  pause.disabled =
    assetBusy || (state.phase !== "playing" && state.phase !== "paused");
  const pauseLabel =
    state.phase === "paused" ? "Resume Mission" : "Pause Mission";
  // Keep the pointer target stable across live telemetry updates.
  if (pause.getAttribute("aria-label") !== pauseLabel) {
    pause.innerHTML =
      state.phase === "paused"
        ? "▷ <span>Resume</span>"
        : "Ⅱ <span>Pause</span>";
    pause.setAttribute("aria-label", pauseLabel);
  }
  document
    .querySelectorAll<HTMLButtonElement>("[data-tower]")
    .forEach((card) => {
      const kind = card.dataset.tower as TowerKind;
      const restricted = simulation.difficulty === "no-growth" &&
        (kind === "bush" || kind === "tree");
      card.classList.toggle("unaffordable", state.credits < TOWERS[kind].cost);
      card.classList.toggle("challenge-disabled", restricted);
      card.disabled = restricted;
      card.title = restricted ? "No-Growers Challenge: income units are unavailable." : "";
    });
  cells.forEach((cell, i) => {
    const tower = state.towers.find(
      (tower) => tower.row === Math.floor(i / COLS) && tower.col === i % COLS,
    );
    const blocked = isBlocked(state.map, Math.floor(i / COLS), i % COLS);
    cell.classList.toggle("blocked-cell", blocked);
    const critical = Boolean(
      tower && tower.health / TOWERS[tower.kind].health < 0.3,
    );
    cell.classList.toggle("critical-cell", critical);
    const label = `Lane ${Math.floor(i / COLS) + 1}, tile ${(i % COLS) + 1}, ${blocked ? "acid pool, deployment blocked" : tower ? `${TOWERS[tower.kind].name}${tower.upgrade ? ` (${upgradeFor(tower.kind, tower.upgrade)?.name ?? tower.upgrade})` : ""}, ${Math.ceil(tower.health)} health${critical ? ", critical" : ""}` : "empty"}`;
    if (cell.getAttribute("aria-label") !== label)
      cell.setAttribute("aria-label", label);
  });
  const phaseLabels = {
    ready: "Awaiting your command",
    playing: "Mission in progress",
    paused: "Mission paused",
    won: "Outpost secured",
    lost: "Signal lost",
  };
  const summary = [
    fieldTool && ratedCampaign ? purchaseImpact(state, fieldTool.cost, "Field").slice(3) : "",
    bosses.map(b => "L" + b.lane + " · " + (b.charging ? "SLAM" : "Boss " + b.hp)).join(" / "),
    warning, objectiveTrack.hidden ? "" : objectiveTrack.textContent,
  ].filter(Boolean).join(" · ");
  if (get("command-intel").textContent !== summary) get("command-intel").textContent = summary;
  get("status").textContent = phaseLabels[state.phase];
  get("coverage-status").textContent =
    state.phase === "playing" ? coverage(state) : "";
  get("countdown").textContent =
    state.phase === "playing"
      ? state.nextWaveIn !== null
        ? `NEXT WAVE IN ${state.nextWaveIn}s`
        : `${state.enemies.length} ACTIVE · ${state.pendingSpawns} INBOUND`
      : `${state.kills} HOSTILES CLEARED`;
  if (state.wave !== lastWave) {
    if (state.wave > 0)
      announce(
        `Wave ${state.wave}: ${waveTitle(simulation.waves[state.wave - 1].title)}.` +
        (operation === "blackout" && state.wave === 4 ? " Night Watch cutoff. Further purchases or upgrades miss mastery." : ""),
      );
    lastWave = state.wave;
  }
  if (
    !loadError &&
    (state.phase !== lastPhase ||
      `${state.mission}/${campaignMode}/${simulation.difficulty}` !== lastMap)
  ) {
    lastPhase = state.phase;
    lastMap = `${state.mission}/${campaignMode}/${simulation.difficulty}`;
    overlay.hidden = state.phase === "playing";
    get("plan").hidden = state.phase !== "paused";
    if (state.phase !== "playing" && state.phase !== "paused") setCommands(false);
    overlay.classList.toggle("compact-overlay", state.phase === "paused");
    const title = get("overlay-title");
    const body = get("overlay-body");
    const note = get("overlay-note");
    const receipt = get<HTMLDetailsElement>("mission-receipt");
    receipt.hidden = state.phase !== "won" && state.phase !== "lost";
    receipt.open = false;
    overlay.classList.toggle("results", !receipt.hidden);
    document.body.classList.toggle("mission-ended", !receipt.hidden);
    const distinction = get("result-distinction");
    distinction.hidden = true;
    distinction.classList.remove("sector-win", "chapter-win", "insignia");
    get("operation-next").hidden = true;
    if (!receipt.hidden) {
      inspector.close();
      upgradeTarget = null;
      window.scrollTo({ top: 0 });
    }
    start.classList.add("primary-button");
    start.classList.remove("secondary-button");
    const tactics = get<HTMLDetailsElement>("tactical-report");
    tactics.hidden = receipt.hidden;
    tactics.open = false;
    get("mission-rating").hidden =
      !ratedCampaign || (state.phase !== "won" && state.phase !== "lost");
    get("campaign-result-actions").hidden =
      !campaignMode || (state.phase !== "won" && state.phase !== "lost");
    if (state.phase === "won" || state.phase === "lost")
      start.setAttribute(
        "aria-describedby",
        `overlay-title overlay-body${ratedCampaign ? " result-distinction mission-rating" : practice || op ? " result-distinction" : ""}`,
      );
    else start.removeAttribute("aria-describedby");
    if (state.phase === "ready") {
      title.innerHTML = "Home is behind you.<br>Hold the line.";
      if (campaignMode)
        title.textContent = challenged ? `${mission.title} · ${difficultyName}` : mission.title;
      body.textContent =
        "Choose a crew card, then an empty tile. Guns fire right: place them to the left of approaching aliens. Cover all six lanes and protect three shields.";
      if (campaignMode)
        body.textContent = challenged
          ? DIFFICULTY_DETAILS[simulation.difficulty]
          : `${mission.briefing} ${mission.tactics}`;
      if (practice) body.textContent = "Practice · Seed " + seed + " · Progress off. " + mission.briefing;
      start.innerHTML = `<span>Begin Mission</span>${actionArrow}`;
      note.textContent =
        "Pick a defender, then choose a tile. That's your first move.";
    } else if (state.phase === "paused") {
      title.textContent = "Take a breath, trooper.";
      body.textContent =
        "The whole battlefield is on hold. Your crew will be right here.";
      start.innerHTML = `<span>Resume Mission</span>${actionArrow}`;
      note.textContent = "Press P or Enter on Resume Mission to continue.";
      if (!document.querySelector("dialog[open]")) start.focus();
    } else if (state.phase === "won" || state.phase === "lost") {
      title.innerHTML =
        state.phase === "won"
          ? `${map.name} secured.<br>Nice work, commander.`
          : "The signal went quiet.<br>Try a new formation.";
      body.textContent = `${state.kills} hostiles cleared · ${Math.floor(state.elapsed / 60)}m ${Math.floor(state.elapsed % 60)}s elapsed · ${state.integrity} shields remaining`;
      get("campaign-next").hidden = !ratedCampaign;
      if (ratedCampaign) {
        const sector = state.phase === "won" && mission.order % 2 === 0
          ? (mission.order === CAMPAIGN_ORDER.length ? "Chapter one complete" : map.name + " secured") + " · " : "";
        distinction.hidden = false;
        if (sector) distinction.classList.add(mission.order === CAMPAIGN_ORDER.length ? "chapter-win" : "sector-win");
        distinction.textContent = sector + (objective.earned ? "★ Mastered · " + objective.name
          : objective.name + " · " + objective.detail);
        if (state.phase === "won")
          title.textContent = `${mission.title} complete.`;
        const earned = rating(state);
        const best = campaignSave.progress.best[state.mission]?.stars ?? 0;
        get("mission-rating").textContent =
          `${"★".repeat(earned)}${"☆".repeat(3 - earned)} · ${earned}/3 stars · Best: ${best}/3${completion?.mission === state.mission && earned ? ` · Previous best: ${completion.previous}/3` : ""}. Victory earns one star per remaining shield.`;
        const next = CAMPAIGN_ORDER[mission.order];
        get("campaign-next-label").textContent = next
          ? `Next: ${MISSIONS[next].title}`
          : "Next Mission";
        get("campaign-next").hidden =
          state.phase !== "won" ||
          !next ||
          !isUnlocked(campaignSave.progress, next);
      }
      if (challenged && !practice)
        title.textContent = hard
          ? (state.phase === "won" ? "First Contact · Hard secured." : "Hard challenge lost. Try a new formation.")
          : (state.phase === "won" ? `${difficultyName} secured.` : `${difficultyName} lost. Try a new formation.`);
      const economy = state.economy;
      get("receipt-deployed").textContent = String(economy.purchases);
      get("receipt-lost").textContent = String(economy.losses);
      get("receipt-spent").textContent = String(economy.spent);
      for (const source of [
        "supply",
        "growth",
        "bounties",
        "calls",
        "salvage",
      ] as const)
        get(`receipt-${source}`).textContent = `+${economy[source]}`;
      const specialSpending = simulation.extraSpending();
      get("receipt-purchases").textContent =
        `−${economy.spent - specialSpending.upgrades - specialSpending.terrain}`;
      get("receipt-upgrade-row").hidden = specialSpending.upgrades === 0;
      get("receipt-terrain-row").hidden = specialSpending.terrain === 0;
      get("receipt-upgrades").textContent = `−${specialSpending.upgrades}`;
      get("receipt-terrain").textContent = `−${specialSpending.terrain}`;
      get("receipt-sources").querySelector("caption")!.textContent =
        `Started with ${simulation.startingCredits}.`;
      get("receipt-balance").textContent = String(state.credits);
      const rows = get<HTMLTableSectionElement>("tactical-rows");
      rows.replaceChildren();
      for (const entry of simulation.tacticalReport().filter((item) => item.deployed)) {
        const tr = document.createElement("tr");
        const title = document.createElement("th");
        title.scope = "row";
        title.textContent = TOWERS[entry.kind].name;
        tr.append(title);
        for (const value of [
          entry.deployed, entry.spent, entry.lost, entry.salvaged,
          entry.effectiveDamage.toFixed(1), entry.armoredDamage.toFixed(1),
          entry.finishingBlows, entry.income,
        ]) {
          const cell = document.createElement("td");
          cell.textContent = String(value);
          tr.append(cell);
        }
        rows.append(tr);
      }
      if (!rows.childElementCount) {
        const tr = document.createElement("tr");
        const td = document.createElement("td");
        td.colSpan = 9;
        td.textContent = "No defenders deployed.";
        tr.append(td);
        rows.append(tr);
      }
      const advice = debrief(simulation, get("debrief"));
      start.innerHTML = `<span>Play Again</span>${actionArrow}`;
      note.textContent = ratedCampaign && state.phase === "won" && state.integrity === 3 && !objective.earned
        ? "For mastery, " + objectives[state.mission].goal.toLowerCase() : advice;
      if (
        ratedCampaign &&
        mission.order === CAMPAIGN_ORDER.length &&
        state.phase === "won"
      )
        note.textContent = "All six frontiers secured. " + campaignSummary(campaignSave.progress).stars +
          "/18 stars · " + CAMPAIGN_ORDER.filter(id => records.best(id)?.medal).length + "/6 mastery medals · " +
          commendations.earned.size + "/3 commendations · " + honors.earned.size + "/3 operations mastered. Visit Special Operations in Mission Control.";
      if (ratedCampaign && state.phase === "won" && campaignSave.progress.best[state.mission]) {
        const unlocked = operationIds.find(id => OPERATIONS[id].host === state.mission);
        if (unlocked) {
          if (mission.order < CAMPAIGN_ORDER.length)
            note.textContent += " " + OPERATIONS[unlocked].title + " available in Special Operations.";
          const button = get("operation-next");
          button.hidden = false;
          button.textContent = "Review " + OPERATIONS[unlocked].title;
        }
      }
      if (challenged && !practice)
        note.textContent = `${difficultyName} · ${state.phase === "won" ? "Badge earned. " : ""}Results do not save stars or unlock missions. ${state.phase === "lost" ? advice : ""} ${badges.warning}`;
      if (ratedCampaign) {
        const report = document.createElement("p");
        report.textContent = changeReport(state, previousBest, objective);
        get("debrief").prepend(report);
      }
      if (op && operation) {
        title.textContent = op.title + (state.phase === "won" ? " secured." : " lost.");
        distinction.hidden = false;
        distinction.textContent = state.phase === "won" && commendations.earned.has(operation)
          ? "★ " + op.commendation + " · Commendation earned" : "Special Operation · Stars unchanged";
        const honor = operationMastery(simulation, state);
        if (honor && state.phase === "won" && commendations.earned.has(operation)) {
          distinction.classList.toggle("insignia", honor.earned);
          const saved = honors.earned.has(operation);
          distinction.textContent += " · " + honor.name + (honor.earned
            ? firstMastery ? " · New Mastery" : " · Mastered Again"
            : " · Mastery missed" + (saved ? " (previously earned)" : ""));
        }
        note.textContent = [state.phase === "lost" ? advice : honor && !honor.earned
          ? "For " + honor.name + ", keep all shields. " + honor.goal : advice,
          commendations.warning, honors.warning].filter(Boolean).join(" ");
      }
      if (practice) {
        title.textContent = mission.title + (state.phase === "won" ? " complete." : " lost.");
        distinction.hidden = false;
        distinction.textContent = "Practice · Seed " + seed + " · Progress off";
        note.textContent = advice + " Play again to retry this formation.";
      }
      announce(
        state.phase === "won"
          ? "Mission complete. The outpost is safe."
          : "Mission lost. All outpost shields are gone.",
      );
      const next = get("campaign-next");
      const advance = ratedCampaign && !next.hidden;
      if (advance) {
        next.setAttribute("aria-describedby", "overlay-title overlay-body result-distinction mission-rating");
        next.className = "primary-button";
        start.className = "secondary-button";
      }
      if (!document.querySelector("dialog[open]")) {
        const primary = advance ? next : start;
        primary.focus({ preventScroll: true });
        overlay.scrollTop = 0;
        if (primary.getBoundingClientRect().bottom > overlay.getBoundingClientRect().bottom)
          primary.scrollIntoView({ block: "nearest" });
      }
    }
  }
}

start.addEventListener("click", () => {
  if (!ready || assetBusy) return;
  const { phase } = simulation.snapshot();
  if (phase === "paused") simulation.resume();
  else {
    if (phase === "won" || phase === "lost") {
      simulation.restart();
      select("astro");
      directionExplained = false;
    }
    simulation.start();
  }
  focused = true;
  window.scrollTo({ top: 0 });
  render(simulation.snapshot());
  cells[focusIndex].focus();
  announce("Mission started. Deploy your crew and protect all six lanes.");
});
document
  .querySelectorAll<HTMLButtonElement>("[data-tower]")
  .forEach((card) =>
    card.addEventListener("click", () =>
      select(card.dataset.tower as TowerKind),
    ),
  );
get("salvage").addEventListener("click", () =>
  select(selected === "salvage" ? null : "salvage"),
);
function togglePause(): void {
  simulation.togglePause();
  const state = simulation.snapshot();
  render(state);
  if (state.phase === "playing") cells[focusIndex].focus();
}
pause.addEventListener("click", togglePause);
get("speed").addEventListener("click", () => {
  simulation.setSpeed(simulation.snapshot().speed === 1 ? 2 : 1);
  render(simulation.snapshot());
});
get("focus-toggle").addEventListener("click", () => {
  focused = !focused;
  render(simulation.snapshot());
  if (focused && !overlay.hidden && simulation.snapshot().phase === "ready")
    start.scrollIntoView({ block: "nearest" });
  window.scrollTo({ top: 0 });
});
document.querySelector("#art-toggle")?.addEventListener("click", () => {
  const nextStyle: ArtStyle =
    artStyle === "expedition" ? "original" : "expedition";
  requestArtwork(
    simulation.snapshot().map,
    nextStyle,
    () => {
      artStyle = nextStyle;
      document.documentElement.classList.toggle(
        "original-art",
        artStyle === "original",
      );
      applyArtwork();
      get("art-toggle").setAttribute(
        "aria-pressed",
        String(artStyle === "original"),
      );
      get("art-toggle").setAttribute(
        "aria-label",
        artStyle === "original" ? "Show expedition art" : "Show original art",
      );
      get("art-toggle").querySelector("span")!.textContent =
        artStyle === "original" ? "Original Art" : "Expedition Art";
      announce(
        artStyle === "original"
          ? "Original school project art selected. Combat rules are unchanged."
          : "Expedition art selected: three illustrated environments, all nine defenders, and all six alien types.",
      );
    },
    simulation.snapshot().phase === "playing",
  );
});
get("field-zoom").addEventListener("click", () => {
  zoomed = !zoomed;
  get("field-zoom").setAttribute("aria-pressed", String(zoomed));
  get("field-zoom").setAttribute(
    "aria-label",
    zoomed ? "Show battlefield overview" : "Enlarge battlefield",
  );
  get("field-zoom").textContent = zoomed ? "⊖ Overview" : "⊕ Enlarge Field";
  render(simulation.snapshot());
});
function callNextWave(): void {
  const upcoming = simulation.snapshot().nextWave;
  const result = simulation.launchNextWave();
  render(simulation.snapshot());
  announce(
    result.ok && upcoming
      ? `${result.message} Remaining waves moved about ${Math.round(upcoming.secondsSaved)}s earlier.`
      : result.message,
  );
  if (result.ok) cells[focusIndex].focus();
}
get("call-wave").addEventListener("click", callNextWave);
function useFieldTool(): void {
  const result = simulation.activateEnvironment();
  if (result.ok) learned.add(simulation.snapshot().mission);
  render(simulation.snapshot());
  announce(result.message);
  if (result.ok) cells[focusIndex].focus();
}
get("terrain-action").addEventListener("click", useFieldTool);
function requestArtwork(
  map: MapKind,
  style: ArtStyle,
  apply: () => void,
  resume: boolean,
): void {
  if (assetBusy || !battlefield || !ready) return;
  activeDialog = null;
  resumeAfterDialog = false;
  assetRequest = { map, style, apply, resume, interrupted: document.hidden };
  simulation.pause();
  get<HTMLDialogElement>("asset-dialog").showModal();
  void loadArtwork();
}
async function loadArtwork(): Promise<void> {
  const request = assetRequest;
  if (!request || !battlefield) return;
  assetBusy = true;
  get("asset-title").textContent =
    request.map !== simulation.snapshot().map
      ? `Preparing ${MAPS[request.map].name}…`
      : `Preparing ${request.style === "original" ? "original" : "Expedition"} artwork…`;
  get("asset-message").textContent =
    "Your mission is paused. Only missing artwork will download.";
  get("asset-progress").hidden = false;
  get("asset-retry").hidden = true;
  get("asset-cancel").hidden = true;
  render(simulation.snapshot());
  try {
    await battlefield.prepare(request.map, request.style);
    request.apply();
    finishArtwork();
  } catch {
    // Successfully loaded textures remain cached; retry only fetches missing files.
    get("asset-title").textContent = "Artwork did not arrive.";
    get("asset-message").textContent =
      "Your current mission is safe and paused. Retry, or keep its current artwork and destination.";
    get("asset-progress").hidden = true;
    get("asset-retry").hidden = false;
    get("asset-cancel").hidden = false;
    get("asset-retry").focus();
  }
}
function finishArtwork(): void {
  const request = assetRequest;
  assetRequest = null;
  assetBusy = false;
  const dialog = get<HTMLDialogElement>("asset-dialog");
  dialog.close();
  if (request?.resume && !request.interrupted && !document.hidden) simulation.resume();
  render(simulation.snapshot());
  const target = simulation.snapshot().phase === "playing" ? cells[focusIndex] : start;
  target.focus();
  // WebKit can retain focus on the closing dialog until the results layout
  // disappears. Retry once after layout, without stealing a player's new focus.
  if (document.activeElement !== target) {
    requestAnimationFrame(() => {
      if (document.hidden || document.querySelector("dialog[open]")) return;
      if (document.activeElement === dialog || document.activeElement === document.body)
        target.focus();
    });
  }
}
get("asset-retry").addEventListener("click", () => void loadArtwork());
get("asset-cancel").addEventListener("click", () => {
  finishArtwork();
  announce("Kept the current mission and artwork.");
});
get("asset-dialog").addEventListener("cancel", (event) => {
  event.preventDefault();
  if (!get("asset-cancel").hidden) finishArtwork();
});
function applyArtwork(): void {
  document
    .querySelectorAll<HTMLElement>("[data-art-tower]")
    .forEach((portrait) => {
      const kind = portrait.dataset.artTower as TowerKind;
      const registration = ORIGINAL_PORTRAITS[kind];
      portrait.style.setProperty("--original-size", registration.size);
      portrait.style.setProperty("--original-position", registration.position);
      const artwork =
        artStyle === "expedition" ? EXPEDITION_TOWERS[kind] : undefined;
      portrait.style.backgroundImage = `url("${base}art/${artwork?.file ?? `${TOWERS[kind].sprite}-idle.png`}")`;
      portrait.classList.toggle("expedition-portrait", Boolean(artwork));
    });
  document
    .querySelectorAll<HTMLElement>("[data-art-enemy]")
    .forEach((portrait) => {
      const kind = portrait.dataset.artEnemy as EnemyKind;
      const artwork =
        artStyle === "expedition" ? EXPEDITION_ENEMIES[kind] : undefined;
      portrait.style.backgroundImage = `url("${base}art/${artwork?.file ?? `${ENEMIES[kind].sprite}-walk.png`}")`;
      portrait.classList.toggle("expedition-portrait", Boolean(artwork));
    });
  for (const map of Object.keys(MAPS) as MapKind[])
    document.querySelector<HTMLImageElement>(`[data-map="${map}"] img`)!.src =
      `${base}art/${artStyle === "expedition" ? EXPEDITION_ENVIRONMENTS[map].file : `${MAPS[map].background}.webp`}`;
}
applyArtwork();
let soundRequest = 0;
get("sound-toggle").addEventListener("click", async () => {
  const request = ++soundRequest;
  const requested = audio.state !== "on" && audio.state !== "starting";
  const enabled = await audio.setEnabled(requested);
  if (request !== soundRequest) return;
  if (enabled) audio.play("income");
  else if (requested) announce("Sound effects could not start. Tap Effects to try again.");
});
get("motion-toggle").addEventListener("click", () => {
  reducedMotion = !reducedMotion;
  storedMotion = reducedMotion;
  applyMotion();
  try {
    localStorage.setItem("ava-reduced-motion", String(reducedMotion));
  } catch {
    /* Optional preferences. */
  }
});
function applyMotion(): void {
  document.documentElement.classList.toggle("reduced-motion", reducedMotion);
  get("motion-toggle").setAttribute("aria-pressed", String(reducedMotion));
}
const motionQuery = matchMedia("(prefers-reduced-motion: reduce)");
motionQuery.addEventListener("change", (event) => {
  if (storedMotion === null) {
    reducedMotion = event.matches;
    applyMotion();
  }
});
applyMotion();

let resumeAfterDialog = false;
let activeDialog: HTMLDialogElement | null = null;
function openDialog(id: string): void {
  // Settle a native close before a rapid reopen can overwrite its pause ownership.
  if (activeDialog && !activeDialog.open) finishDialog(activeDialog);
  activeDialog = get<HTMLDialogElement>(id);
  resumeAfterDialog = simulation.snapshot().phase === "playing";
  simulation.pause();
  render(simulation.snapshot());
  activeDialog.showModal();
}
function closeDialog(dialog: HTMLDialogElement): void {
  if (document.hidden) resumeAfterDialog = false;
  dialog.close();
  finishDialog(dialog);
}
function finishDialog(dialog: HTMLDialogElement): void {
  if (activeDialog !== dialog || document.querySelector("dialog[open]")) return;
  activeDialog = null;
  const resume = resumeAfterDialog;
  resumeAfterDialog = false;
  if (resume && !document.hidden) simulation.resume();
  render(simulation.snapshot());
  if (dialog.id === "intel-dialog") start.focus();
  if (dialog.id === "audio-settings") get("audio-mix").focus();
  realignField();
}
for (const id of [
  "audio-settings",
  "intel-dialog",
  "guide-dialog",
  "credits-dialog",
  "restart-dialog",
  "map-dialog",
  "campaign-dialog",
]) {
  const dialog = get<HTMLDialogElement>(id);
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeDialog(dialog);
  });
  // Ignore delayed close events belonging to a departed dialog.
  dialog.addEventListener("close", () => finishDialog(dialog));
  dialog
    .querySelectorAll<HTMLElement>("[data-close]")
    .forEach((button) =>
      button.addEventListener("click", () => closeDialog(dialog)),
    );
}
function showSaveWarning(): void {
  const notice = get("save-warning");
  const warning = [campaignSave.warning, records.warning].filter(Boolean).join(" ");
  if (notice.textContent !== warning) notice.textContent = warning;
  notice.hidden = !warning;
}
const campaignBoard = new CampaignBoard((id) => {
  if (isUnlocked(campaignSave.progress, id)) campaignBoard.review(id);
});
function updateCampaign(): void {
  const state = simulation.snapshot();
  for (const id of CAMPAIGN_ORDER) {
    const labels = badges.labels(id);
    get("badges-" + id).textContent = labels.length ? "Badges · " + labels.join(" · ") : "";
  }
  campaignBoard.update(
    records, campaignSave.progress,
    [campaignSave.warning, badges.warning, records.warning, commendations.warning, honors.warning].filter(Boolean).join(" "),
    state.phase === "playing" || state.phase === "paused",
    simulation.operation ? OPERATIONS[simulation.operation].title : MISSIONS[state.mission].title,
    commendations.earned, honors.earned,
  );
}
function openCampaign(): void {
  updateCampaign();
  campaignBoard.overview();
  openDialog("campaign-dialog");
  get("campaign-title").focus();
}
function swapDialog(from: string, to: string): void {
  const resume = resumeAfterDialog;
  activeDialog = null;
  resumeAfterDialog = false;
  get<HTMLDialogElement>(from).close();
  activeDialog = get<HTMLDialogElement>(to);
  activeDialog.showModal();
  resumeAfterDialog = resume;
}
function prepareCampaign(id: MissionId): void {
  if (!isUnlocked(campaignSave.progress, id) || !ready || assetBusy) return;
  const operation = campaignBoard.operation;
  if (operation && (OPERATIONS[operation].host !== id || !campaignSave.progress.best[id])) return;
  const difficulty = campaignBoard.difficulty;
  const seed = campaignBoard.seed;
  if (seed === null) return;
  const resume = resumeAfterDialog;
  resumeAfterDialog = false;
  get<HTMLDialogElement>("campaign-dialog").close();
  requestArtwork(
    MISSIONS[id].environment,
    artStyle,
    () => {
      simulation.restart();
      if (operation) simulation.chooseOperation(operation);
      else simulation.chooseMission(id, seed);
      if (difficulty !== "normal") simulation.chooseDifficulty(difficulty);
      campaignMode = true;
      completion = null;
      lastWave = 0;
      lastPhase = "";
      directionExplained = false;
      focused = true;
      cells[focusIndex].tabIndex = -1;
      focusIndex = 0;
      cells[0].tabIndex = 0;
      select("astro");
      simulation.start();
      if (document.hidden || assetRequest?.interrupted) {
        simulation.pause();
        announce("Mission paused while you were away.");
      } else {
        announce((operation ? OPERATIONS[operation].title : MISSIONS[id].title) + " started. Deploy your crew and protect all six lanes.");
      }
      window.scrollTo({ top: 0 });
    },
    resume,
  );
}
get("plan").addEventListener("click", () => {
  if (simulation.snapshot().phase !== "paused") return;
  const panel = get("objective-track");
  fieldIntel(simulation, get("intel-content"), panel.hidden ? "" : panel.textContent ?? "");
  openDialog("intel-dialog");
  get("intel-dialog").scrollTop = 0;
});
get("audio-mix").addEventListener("click", () => openDialog("audio-settings"));
get("campaign-nav").addEventListener("click", openCampaign);
get("quick-play").addEventListener("click", () => start.click());
get("launch-campaign").addEventListener("click", () => {
  openCampaign();
  const next = campaignSummary(campaignSave.progress).next;
  if (next) campaignBoard.review(next);
});
const compactField = matchMedia("(min-width: 650px) and (max-height: 480px) and (orientation: landscape)");
function setCommands(open: boolean) {
  document.body.classList.toggle("command-open", open);
  get("crew-jump").setAttribute("aria-expanded", String(open));
}
const realignField = watchOrientation(compactField, () => setCommands(false));
get("close-commands").addEventListener("click", () => {
  upgradeTarget = null;
  renderSelection(simulation.snapshot());
  setCommands(false);
  cells[focusIndex].focus();
});
get("quick-salvage").addEventListener("click", () => {
  get("salvage").click();
  cells[focusIndex].focus();
});
get("quick-field").addEventListener("click", useFieldTool);
get("crew-jump").addEventListener("click", () => {
  setCommands(true);
  const card = cards.find(item => item.getAttribute("aria-pressed") === "true") ?? cards[0];
  card.focus({ preventScroll: true });
  card.scrollIntoView({ block: "nearest", inline: "nearest" });
  window.scrollTo({ top: 0 });
});
get("campaign-entry").addEventListener("click", openCampaign);
get("campaign-return").addEventListener("click", openCampaign);
get("operation-next").addEventListener("click", () => {
  const mission = simulation.snapshot().mission;
  const id = operationIds.find(key => OPERATIONS[key].host === mission);
  if (!id || !campaignSave.progress.best[mission]) return;
  openCampaign();
  campaignBoard.review(mission, id);
});
get("campaign-next").addEventListener("click", () => {
  const next = CAMPAIGN_ORDER[MISSIONS[simulation.snapshot().mission].order];
  if (!next) return;
  openCampaign();
  campaignBoard.review(next);
});
get("campaign-switch").addEventListener("click", () => {
  updateCampaign();
  campaignBoard.overview();
  swapDialog("map-dialog", "campaign-dialog");
  get("campaign-title").focus();
});
get("campaign-standalone").addEventListener("click", () => {
  get("map-warning").textContent =
    "Standalone play does not award campaign stars. Choosing a destination resets the current deployment; closing keeps it.";
  swapDialog("campaign-dialog", "map-dialog");
});
get("campaign-back").addEventListener("click", () => campaignBoard.overview());
get("campaign-launch").addEventListener("click", () => {
  if (campaignBoard.selected) prepareCampaign(campaignBoard.selected);
});
get("campaign-reset").addEventListener("click", () =>
  get<HTMLDialogElement>("campaign-reset-dialog").showModal(),
);
get("campaign-reset-cancel").addEventListener("click", () =>
  get<HTMLDialogElement>("campaign-reset-dialog").close(),
);
get("campaign-reset-confirm").addEventListener("click", () => {
  previousBest = undefined;
  campaignSave.reset();
  badges.reset();
  commendations.reset();
  honors.reset();
  records.reset();
  // Refresh an existing outcome without allowing its already-observed win to save again.
  completion = null;
  lastPhase = "";
  lastUiSignature = "";
  campaignBoard.overview();
  updateCampaign();
  showSaveWarning();
  get<HTMLDialogElement>("campaign-reset-dialog").close();
  get("campaign-reset").focus();
});
get("map-open").addEventListener("click", () => {
  if (campaignMode) {
    openCampaign();
    return;
  }
  get("map-warning").textContent =
    simulation.snapshot().phase === "ready"
      ? "Each destination has four waves and the full original roster."
      : "Choosing a destination resets your current deployment and progress. Closing this window keeps your mission.";
  openDialog("map-dialog");
});
document.querySelectorAll<HTMLButtonElement>("[data-map]").forEach((card) => {
  card.addEventListener("click", () => {
    const map = card.dataset.map as MapKind;
    const resume = resumeAfterDialog;
    resumeAfterDialog = false;
    closeDialog(get("map-dialog"));
    requestArtwork(
      map,
      artStyle,
      () => {
        if (simulation.snapshot().phase !== "ready") simulation.restart();
        const result = simulation.chooseMap(map);
        campaignMode = false;
        completion = null;
        lastWave = 0;
        lastPhase = "";
        select("astro");
        announce(result.message);
      },
      resume,
    );
  });
});
get("guide-open").addEventListener("click", () => openDialog("guide-dialog"));
get("play-guide").addEventListener("click", () => openDialog("guide-dialog"));
get("credits-open").addEventListener("click", () =>
  openDialog("credits-dialog"),
);
get("restart").addEventListener("click", () => {
  if (simulation.snapshot().phase === "ready") return;
  openDialog("restart-dialog");
});
get("restart-cancel").addEventListener("click", () =>
  closeDialog(get("restart-dialog")),
);
get("restart-confirm").addEventListener("click", () => {
  resumeAfterDialog = false;
  simulation.restart();
  directionExplained = false;
  lastWave = 0;
  select("astro");
  closeDialog(get("restart-dialog"));
  render(simulation.snapshot());
  start.focus();
});

document.addEventListener("keydown", (event) => {
  if (
    event.defaultPrevented || event.isComposing || event.shiftKey ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    assetBusy ||
    document.querySelector("dialog[open]")
  )
    return;
  const key = event.key.toLowerCase();
  if (key === "escape" && inspector.isOpen) {
    event.preventDefault();
    inspector.close(true);
    return;
  }
  if (key === "escape" && upgradeTarget && !grid.inert) {
    event.preventDefault();
    const { row, col } = upgradeTarget;
    upgradeTarget = null;
    renderSelection(simulation.snapshot());
    cells[row * COLS + col].focus();
    return;
  }
  // Escape also dismisses the inspector and upgrade choices outside the grid.
  if (event.target === start && key === "p" && simulation.snapshot().phase === "paused") {
    event.preventDefault();
    if (!event.repeat) togglePause();
    return;
  }
  if (!(event.target instanceof HTMLButtonElement) ||
      !event.target.matches("#battle-grid [role=gridcell]") || inspector.isOpen) return;
  if (event.repeat && ["n", "p", "x", "g"].includes(key)) return;
  if (/^[1-9]$/.test(key)) {
    event.preventDefault();
    select(towerKinds[Number(key) - 1], true);
  } else if (key === "p") {
    event.preventDefault();
    togglePause();
  } else if (key === "n") {
    event.preventDefault();
    callNextWave();
  } else if (key === "g") {
    if (simulation.environmentAction()) {
      event.preventDefault();
      useFieldTool();
    }
  } else if (key === "x") {
    event.preventDefault();
    select(selected === "salvage" ? null : "salvage");
  } else if (key === "escape") select(null);
});
document.addEventListener("visibilitychange", () => {
  // Any dialog/transition backgrounded during a pause requires explicit resume.
  if (document.hidden) {
    music.pauseForBackground();
    inspector.close();
    resumeAfterDialog = false;
    if (assetRequest) assetRequest.interrupted = true;
  }
  if (document.hidden && simulation.snapshot().phase === "playing") {
    simulation.pause();
    render(simulation.snapshot());
    announce("Mission paused while you were away.");
  }
});

async function initialize(): Promise<void> {
  try {
    // Independent downloads overlap; artwork still waits for validated metadata.
    const [art, { mountBattlefield }] = await Promise.all([
      fetch(`${base}art/manifest.json`).then((response) => {
        if (!response.ok) throw new Error("Asset manifest unavailable");
        return response.json() as Promise<ArtManifest>;
      }),
      import("./battlefield"),
    ]);
    if (
      !Array.isArray(art.sprites) ||
      !Array.isArray(art.backgrounds) ||
      !Array.isArray(art.images)
    )
      throw new Error("Invalid asset manifest");
    battlefield = mountBattlefield({
      parent: get("phaser"),
      simulation,
      art,
      selection: () => selected,
      reducedMotion: () => reducedMotion,
      artStyle: () => artStyle,
      cursor: () => cursor,
      inspect: () => upgradeTarget,
      previewUpgrade: installUpgradePreview(get("upgrade-options")),
      onState: render,
      onEvent: (event) => {
        if (event.type === "upgraded") audio.play("upgrade");
        else if (event.type === "shot") audio.play("shot", event.kind === "zeus");
        else if (event.type === "wave-called") audio.play("call");
        else if (event.type === "income")
          audio.play("income");
        else if (event.type === "defender-lost" && event.kind)
          announce(`${TOWERS[event.kind].name} lost in lane ${event.row + 1}.`);
        else if (event.type === "kill" && event.enemyKind === "gargantua") {
          audio.play("boss");
          announce(`Gargantua defeated in lane ${event.row + 1}.`);
        }
        else if (event.type === "boss-warning")
          announce(`Gargantua charging a cross-lane slam in lane ${event.row + 1}. Protect adjacent lanes.`);
        else if (event.type === "boss-slam")
          announce(`Gargantua slammed defenders near lane ${event.row + 1}.`);
        else if (event.type === "breach") {
          const state = simulation.snapshot();
          audio.play(state.phase === "lost" ? "outpost" : "breach");
          // One event-driven notice per breach; outcomes have their own announcement.
          if (state.phase === "playing")
            announce(
              `Breach in lane ${event.row + 1}. ${state.integrity} ${state.integrity === 1 ? "shield remains" : "shields remain"}. Check that lane's firing coverage.`,
            );
        }
      },
      onReady: () => {
        ready = true;
        start.disabled = false;
        start.innerHTML = `<span>Begin Mission</span>${actionArrow}`;
        render(simulation.snapshot());
      },
      onProgress: (fraction) => {
        if (!loadError && !ready)
          start.querySelector("span")!.textContent =
            `Loading artwork · ${Math.round(fraction * 100)}%`;
      },
      onError: loadFailed,
    });
  } catch (error) {
    console.error("Mission initialization failed", error);
    loadFailed();
  }
}
function loadFailed(): void {
  loadError = true;
  ready = false;
  render(simulation.snapshot());
  overlay.hidden = false;
  grid.inert = true;
  start.disabled = false;
  start.innerHTML =
    '<span>Retry Loading</span><span aria-hidden="true">↻</span>';
  get("overlay-title").textContent = "We lost the transmission.";
  get("overlay-body").textContent =
    "Some mission resources could not load. Check your connection and try again.";
  start.addEventListener("click", () => location.reload(), { once: true });
}
grid.inert = true;
void initialize();
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    battlefield?.destroy();
    audio.destroy();
    music.destroy();
    inspector.destroy();
  });
