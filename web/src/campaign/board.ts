import { distinctions } from "../game/operation-mastery";
import { OPERATIONS, operationIds, type OperationId } from "../game/operations";
import { formation, waveTitle } from "../tactical";
import { objectives, parseSeed } from "../mastery";
import type { CampaignRecords } from "../mastery";
import { ENEMIES } from "../game/content";
import type { EnemyKind } from "../game/content";
import { HARD_FIRST_CONTACT } from "../game/challenges";
import { actionArrow } from "../icons";
import { ENVIRONMENTS } from "../game/environments";
import type { MapKind } from "../game/environments";
import { CAMPAIGN_ORDER, MISSIONS } from "../game/missions";
import type { MissionId } from "../game/missions";
import { EXPEDITION_ENVIRONMENTS } from "../game/art";
import { campaignSummary, isUnlocked } from "./progress";
import type { Progress } from "./progress";
import { DIFFICULTY_DETAILS } from "../game/challenges";
import type { Difficulty } from "../game/challenges";

// Trusted authored content only. Saved values are assigned through textContent below.
export const campaignMarkup = `
<dialog id="campaign-dialog" aria-labelledby="campaign-title">
  <button class="dialog-close" data-close aria-label="Close Mission Control">×</button>
  <p class="eyebrow">EXPEDITION / CHAPTER ONE</p>
  <h2 id="campaign-title" tabindex="-1">Chart a path.<br>Hold every frontier.</h2>
  <p id="campaign-progress" role="status"></p>
  <p class="campaign-rule">One shield, one star. Win with all three for three stars. Your best rating stays with you.</p>
  <p id="campaign-save-warning" class="save-warning" role="status" hidden></p>
  <p id="campaign-active-note"></p>
  <div id="campaign-sectors">
    <details id="operations"><summary>Special Operations <span id="commendation-count"></span></summary>
      <p>Secure both missions in a sector to unlock its operation. Win for a commendation. Hold all three shields and meet the extra objective for operation mastery. Campaign records stay separate.</p>
      ${operationIds.map(id => `<article><button class="secondary-button" data-operation="${id}" aria-describedby="op-${id}">${OPERATIONS[id].title}</button><span id="op-${id}"></span></article>`).join("")}
    </details>
    <details id="campaign-records"><summary>Campaign Statistics</summary><p id="record-summary"></p><ul id="record-list"></ul></details>
    <nav class="sector-route" aria-label="Jump to sector">${(Object.keys(ENVIRONMENTS) as MapKind[]).map(key =>
      `<button data-jump="${key}"><img data-sector-art="${key}" alt=""><span>${ENVIRONMENTS[key].name}</span><small id="route-${key}"></small></button>`
    ).join("")}</nav>${(Object.keys(ENVIRONMENTS) as MapKind[])
    .map(
      (environment) => `
    <section class="campaign-sector" aria-labelledby="sector-${environment}">
      <div class="sector-heading"><img data-sector-art="${environment}" alt="" width="144" height="81" decoding="async"><div><span class="micro-label">SECTOR ${ENVIRONMENTS[environment].number}</span><h3 tabindex="-1" id="sector-${environment}">${ENVIRONMENTS[environment].name}</h3></div></div>
      <div class="campaign-cards">${CAMPAIGN_ORDER.filter(
        (id) => MISSIONS[id].environment === environment,
      )
        .map((id) => {
          const mission = MISSIONS[id];
          return `<article class="campaign-card" data-mission-card="${id}"><div class="campaign-card-top"><span class="mission-index">${String(mission.order).padStart(2, "0")}</span><span id="rating-${id}" class="card-rating"></span></div><h4>${mission.title}</h4><p>${mission.description}</p><p class="medal" id="medal-${id}"></p><p class="badges" id="badges-${id}"></p><p id="state-${id}" class="card-state"></p><button data-review="${id}" class="secondary-button" aria-describedby="state-${id}"><span data-review-label>Review Mission ${String(mission.order).padStart(2, "0")}</span> ${actionArrow}</button></article>`;
        })
        .join("")}</div>
    </section>`,
    )
    .join("")}</div>
  <section id="campaign-briefing" class="campaign-briefing" aria-labelledby="briefing-title" hidden>
    <header class="mission-banner"><img id="briefing-art" alt=""><div><p id="briefing-number" class="eyebrow"></p><h3 id="briefing-title" tabindex="-1"></h3></div></header>
    <p id="briefing-copy"></p>
    <p id="briefing-objective"></p>
    <details id="briefing-intel"><summary>Wave Roster &amp; Tactics</summary><p id="briefing-tactics"></p><ol id="briefing-waves"></ol></details>
    <div id="difficulty-choice" class="difficulty-choice"><label for="difficulty">Difficulty</label><select id="difficulty" aria-describedby="difficulty-description"><option value="normal">Normal · saved progress</option><option value="hard">Hard Challenge · First Contact only</option><option value="no-growth">No-Growers · no income units</option><option value="lean-start">Lean Launch · 180 credits</option><option value="blitz">Blitz · tighter wave spacing</option></select><p id="difficulty-description"></p></div>
    <label class="practice"><input id="randomize" type="checkbox"> Randomized Formation · practice</label>
    <div id="practice-controls" hidden>
      <label for="formation-seed">Lane Seed</label><input id="formation-seed" type="text" inputmode="numeric" maxlength="10" aria-describedby="seed-help">
      <button id="roll-seed" type="button" class="secondary-button">Shuffle</button>
      <p id="seed-help">Enter 0–4294967295. Retry keeps this seed. Practice saves no progress.</p>
    </div>
    <p id="campaign-resources" class="campaign-rule">Four waves · 230 starting credits · 3 shields · all nine defenders.</p>
    <p id="briefing-warning"></p>
    <div class="dialog-actions"><button id="campaign-back" class="secondary-button">Back to Missions</button><button id="campaign-launch" class="primary-button"><span id="campaign-launch-label">Begin Mission</span> ${actionArrow}</button></div>
  </section>
  <div class="campaign-footer"><button id="campaign-standalone" class="secondary-button">Standalone Destinations ${actionArrow}</button><button id="campaign-reset" class="nav-button">Reset Campaign Progress</button></div>
  <p class="campaign-rule">Progress is saved only in this browser. In-progress missions are not saved.</p>
</dialog>
<dialog id="campaign-reset-dialog" aria-labelledby="campaign-reset-title"><h2 id="campaign-reset-title">Clear your expedition record?</h2><p>Delete campaign completions, mastery medals, personal bests, challenge badges, commendations, operation mastery, stars and saved best results in this browser. Sound and reduced-motion settings stay as they are. This cannot be undone.</p><div class="dialog-actions"><button id="campaign-reset-cancel" class="secondary-button" autofocus>Keep Progress</button><button id="campaign-reset-confirm" class="primary-button">Reset Campaign Progress</button></div></dialog>`;

export class CampaignBoard {
  operation?: OperationId;
  private honors: ReadonlySet<OperationId> = new Set();
  selected: MissionId | null = null;
  private get = <T extends HTMLElement = HTMLElement>(id: string) =>
    document.getElementById(id) as T;
  constructor(onReview: (id: MissionId) => void) {
    document.querySelectorAll<HTMLElement>("[data-jump]").forEach(button =>
      button.addEventListener("click", () => {
        const heading = this.get("sector-" + button.dataset.jump);
        heading.focus({ preventScroll: true });
        heading.scrollIntoView({ block: "start" });
      }));
    this.get("difficulty").addEventListener("change", () =>
      this.describeDifficulty(),
    );
    this.get("randomize").addEventListener("change", () => {
      if (this.randomized) this.shuffle();
      this.describeDifficulty();
    });
    this.get("roll-seed").addEventListener("click", () => this.shuffle());
    this.get("formation-seed").addEventListener("input", () => this.validateSeed());
    for (const id of operationIds) {
      const button = this.get("operations").querySelector<HTMLButtonElement>(`[data-operation="${id}"]`)!;
      button.addEventListener("click", () => this.review(OPERATIONS[id].host, id));
    }
    for (const id of CAMPAIGN_ORDER)
      this.get<HTMLButtonElement>(`state-${id}`)
        .closest("article")!
        .querySelector("button")!
        .addEventListener("click", () => onReview(id));
  }
  private get randomized() { return this.get<HTMLInputElement>("randomize").checked; }
  get seed() {
    return this.randomized ? parseSeed(this.get<HTMLInputElement>("formation-seed").value) : undefined;
  }
  private shuffle() {
    this.get<HTMLInputElement>("formation-seed").value = String(crypto.getRandomValues(new Uint32Array(1))[0]);
    this.validateSeed();
  }
  private validateSeed() {
    const invalid = this.seed === null;
    this.get("formation-seed").setAttribute("aria-invalid", String(invalid));
    this.get<HTMLButtonElement>("campaign-launch").disabled = invalid;
  }
  update(
    records: CampaignRecords,
    progress: Progress,
    warning: string,
    active: boolean,
    currentTitle: string,
    awards: ReadonlySet<OperationId>,
    honors: ReadonlySet<OperationId>,
  ): void {
    const summary = campaignSummary(progress);
    this.honors = honors;
    this.get("commendation-count").textContent = awards.size + "/" + operationIds.length + " commendations · " + honors.size + "/" + operationIds.length + " mastered";
    for (const id of operationIds) {
      const op = OPERATIONS[id];
      const locked = !progress.best[op.host];
      this.get("operations").querySelector<HTMLButtonElement>(`[data-operation="${id}"]`)!.disabled = locked;
      this.get("op-" + id).textContent = locked ? "Complete " + MISSIONS[op.host].title
        : (awards.has(id) ? "★ " + op.commendation + " · Replay" : op.briefing) +
          (honors.has(id) ? " · Mastered · " : " · Aim for ") + distinctions[id].name;
      this.get("op-" + id).classList.toggle("insignia", !locked && honors.has(id));
    }
    const list = this.get("record-list");
    list.replaceChildren();
    let medals = 0;
    for (const id of CAMPAIGN_ORDER) {
      const best = records.best(id);
      if (best?.medal) medals++;
      this.get("medal-" + id).textContent = best?.medal ? "★ Mastered · " + objectives[id].name : "";
      if (!best) continue;
      const item = document.createElement("li");
      item.textContent = MISSIONS[id].title + " · " + best.spent + " credits · " +
        best.losses + " lost · " + best.seconds.toFixed(1) + "s";
      list.append(item);
    }
    this.get("record-summary").textContent = medals + "/6 mastery medals · " +
      (list.childElementCount ? "Lowest spending, fewest losses and fastest game time across Normal wins since 1.4."
        : "Win on Normal to record bests for spending, losses and time.");
    for (const key of Object.keys(ENVIRONMENTS)) {
      const ids = CAMPAIGN_ORDER.filter(id => MISSIONS[id].environment === key);
      const stars = ids.reduce((n, id) => n + (progress.best[id]?.stars ?? 0), 0);
      const label = this.get("route-" + key);
      label.textContent = ids.some(id => isUnlocked(progress, id)) ? stars + " / 6 ★" : "Locked";
      label.parentElement!.classList.toggle("route-next", !!summary.next && ids.includes(summary.next));
    }
    this.get("campaign-progress").textContent =
      `${summary.completed} / 6 missions complete · ${summary.stars} / 18 stars${summary.next ? ` · Next: ${MISSIONS[summary.next].title}` : " · Chapter one complete. Every frontier secured."}`;
    const notice = this.get("campaign-save-warning");
    notice.hidden = !warning;
    notice.textContent = warning;
    this.get("campaign-active-note").textContent = active
      ? `${currentTitle} is paused. Closing Mission Control keeps your deployment. Beginning another mission abandons it after confirmation.`
      : "Choose an available mission to review its briefing. Original destinations are always available in standalone play.";
    for (const id of CAMPAIGN_ORDER) {
      const result = progress.best[id];
      const unlocked = isUnlocked(progress, id);
      this.get(`rating-${id}`).textContent = result
        ? `${"★".repeat(result.stars)}${"☆".repeat(3 - result.stars)} · Best ${result.stars}/3`
        : "☆☆☆ · Unrated";
      this.get(`state-${id}`).textContent = result
        ? result.stars < 3
          ? "Complete · Replay to protect more shields"
          : "Complete · All three stars. Try a different formation"
        : unlocked
          ? "Available · Ready to explore"
          : `Locked · Complete ${MISSIONS[MISSIONS[id].prerequisite!].title} to unlock`;
      const card = document.querySelector<HTMLElement>(
        `[data-mission-card="${id}"]`,
      )!;
      card.classList.toggle("locked-mission", !unlocked);
      card.querySelector<HTMLButtonElement>("button")!.disabled = !unlocked;
      card.querySelector<HTMLElement>("[data-review-label]")!.textContent =
        `${result ? "Replay" : "Review"} Mission ${String(MISSIONS[id].order).padStart(2, "0")}`;
    }
    this.get("briefing-warning").textContent = active
      ? "This starts a fresh deployment. Your current mission will be abandoned. Saved stars are kept."
      : "";
    this.get("campaign-launch-label").textContent = active
      ? "Abandon Current Mission & Begin"
      : "Begin Mission";
    const base = import.meta.env.BASE_URL;
    document
      .querySelectorAll<HTMLImageElement>("[data-sector-art]")
      .forEach((image) => {
        const file =
          EXPEDITION_ENVIRONMENTS[image.dataset.sectorArt as MapKind].file;
        if (!image.getAttribute("src")) image.src = `${base}art/${file}`;
      });
  }
  review(id: MissionId, special?: OperationId): void {
    this.operation = special;
    const op = special && OPERATIONS[special];
    this.selected = id;
    this.get("campaign-dialog").setAttribute("aria-labelledby", "briefing-title");
    this.get<HTMLInputElement>("randomize").checked = false;
    this.get<HTMLDetailsElement>("briefing-intel").open = false;
    const mission = MISSIONS[id];
    this.get("campaign-sectors").hidden = true;
    this.get("campaign-briefing").hidden = false;
    this.get<HTMLImageElement>("briefing-art").src = import.meta.env.BASE_URL + "art/" + EXPEDITION_ENVIRONMENTS[mission.environment].file;
    this.get("briefing-number").textContent =
      op ? "SPECIAL OPERATION / " + ENVIRONMENTS[mission.environment].name : `MISSION ${String(mission.order).padStart(2, "0")} / ${ENVIRONMENTS[mission.environment].name}`;
    this.get("briefing-title").textContent = op?.title ?? mission.title;
    this.get("briefing-copy").textContent = op?.briefing ?? mission.briefing;
    this.get("briefing-tactics").textContent = op?.tactics ?? mission.tactics +
      " Mastery counts all purchases, upgrades and field tools. Salvage returns credits without reducing total spending.";
    this.get("difficulty-choice").hidden = !!op;
    this.get("randomize").closest("label")!.hidden = !!op;
    const hardOption = this.get<HTMLSelectElement>("difficulty").querySelector<HTMLOptionElement>('option[value="hard"]')!;
    hardOption.hidden = id !== "first-contact";
    hardOption.disabled = id !== "first-contact";
    this.get<HTMLSelectElement>("difficulty").value = "normal";
    this.describeDifficulty();
    this.get("briefing-title").focus({preventScroll: true});
    this.get("campaign-dialog").scrollTop = 0;
  }
  get difficulty(): Difficulty {
    const selected = this.get<HTMLSelectElement>("difficulty").value as Difficulty;
    if (selected === "hard" && this.selected !== "first-contact") return "normal";
    return Object.hasOwn(DIFFICULTY_DETAILS, selected) ? selected : "normal";
  }
  private describeDifficulty(): void {
    if (!this.selected) return;
    this.get("practice-controls").hidden = !this.randomized;
    this.validateSeed();
    const objective = objectives[this.selected];
    this.get("briefing-objective").hidden = this.difficulty !== "normal" || this.randomized;
    this.get("briefing-objective").textContent = "Optional Mastery · " + objective.name + " — " + objective.goal;
    this.get<HTMLSelectElement>("difficulty").options[0].textContent =
      this.randomized ? "Normal · practice" : "Normal · saved progress";
    this.get("briefing-objective").classList.toggle("insignia", !!this.operation);
    if (this.operation) {
      const honor = distinctions[this.operation];
      this.get("briefing-objective").textContent = "Win to earn " + OPERATIONS[this.operation].commendation +
        (this.honors.has(this.operation) ? ". Already mastered · " : ". Optional Mastery · ") +
        honor.name + " — Win with all three shields. " + honor.goal;
    }
    const waves = this.operation ? OPERATIONS[this.operation].waves : this.difficulty === "hard" ? HARD_FIRST_CONTACT : MISSIONS[this.selected].waves;
    this.get("briefing-waves").replaceChildren(...waves.map(wave => {
      const counts = new Map<EnemyKind, number>();
      for (const kind of wave.enemies) counts.set(kind, (counts.get(kind) ?? 0) + 1);
      const item = document.createElement("li");
      item.textContent = waveTitle(wave.title) + " · " + Array.from(counts, ([kind,n]) => n + " " + ENEMIES[kind].name).join(", ");
      item.append(formation(wave));
      return item;
    }));
    this.get("difficulty-description").textContent = this.randomized && this.difficulty === "normal"
      ? "Normal rules with shuffled lanes." : DIFFICULTY_DETAILS[this.difficulty];
    const credits = this.difficulty === "lean-start" ? 180 : 230;
    this.get("campaign-resources").textContent =
      `Four waves · ${credits} starting credits · 3 shields · ${this.difficulty === "no-growth" ? "seven deployable defenders (no income plants)" : "all nine defenders"}. No permanent upgrades.`;
  }
  overview(): void {
    this.get("campaign-dialog").setAttribute("aria-labelledby", "campaign-title");
    this.get("campaign-sectors").hidden = false;
    this.get("campaign-briefing").hidden = true;
    const id = this.selected;
    const special = this.operation;
    this.operation = undefined;
    this.selected = null;
    if (special) {
      this.get<HTMLDetailsElement>("operations").open = true;
      this.get("operations").querySelector<HTMLButtonElement>(`[data-operation="${special}"]`)!.focus();
      return;
    }
    if (id)
      document
        .querySelector<HTMLButtonElement>(`[data-review="${id}"]`)!
        .focus();
  }
}
