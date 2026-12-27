import { ENEMIES, TOWERS, isBlocked, ROWS, COLS, type Wave } from "./game/content";
import type { Simulation, Snapshot, Enemy, EnvironmentAction } from "./game/simulation";
import { upgradeFor, upgradesFor } from "./game/upgrades";
import { blackoutSupply } from "./game/operations";
import { medalLimit, type CampaignRecords } from "./mastery";

/** Keep the original wave names intact in historical simulation snapshots. */
export function waveTitle(title: string) {
  return title.replace(/\b[a-z]+\b/g, word =>
    (word === "of" || word === "the") ? word : word[0].toUpperCase() + word.slice(1));
}

export function supplyStatus(elapsed: number) {
  const supply = blackoutSupply(elapsed);
  return supply.offline ? `Supply off · next +30 in ${supply.nextDelivery}s` : `Supply on · outage in ${supply.untilOutage}s`;
}

export function purchaseImpact(s: Snapshot, cost: number, label = "After purchase") {
  const cap = medalLimit(s.mission);
  if (!cap) return "";
  const spent = s.economy.spent + cost;
  const balance = cost ? "" : " · " + s.credits + " available";
  return balance + " · " + (cost ? label + " " : "") + spent + "/" + cap + " spent for medal" +
    (spent > cap ? " · " + (spent - cap) + " over" : spent === cap ? " · exactly on budget" : "");
}

export function changeReport(s: Snapshot, best: ReturnType<CampaignRecords["best"]>, goal: {earned: boolean; detail: string}) {
  const status = (goal.earned ? "Mastered" : "Mastery missed") + " · " + goal.detail + purchaseImpact(s, 0);
  if (s.phase !== "won") return status;
  if (!best) return status + " · First recorded win";
  const delta = (n: number) => (n > 0 ? "+" : "") + n;
  return status + " · Against previous bests " + delta(s.economy.spent - best.spent) + " spent, " +
    delta(s.economy.losses - best.losses) + " lost, " + delta(Number((s.elapsed - best.seconds).toFixed(1))) + "s";
}

function element(tag: string, text: string) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

/** Lane slots reveal grouping, never the Normal campaign's hidden shuffle. */
export function formation(wave: Wave) {
  const strip = element("span", "");
  strip.className = "formation";
  const entries = wave.enemies.map((kind, i) => ({
    kind, offset: wave.entries?.[i].offset ?? i * 1.8, slot: wave.entries?.[i].laneSlot ?? i % ROWS,
  }));
  const end = entries[entries.length - 1].offset;
  const grouped = entries.filter(a => a.slot === entries[0].slot);
  const interval = grouped[1]?.offset;
  const label = interval && interval < 3 ? (interval <= 1 ? "Compact" : "Spread") + " · " + interval + "s apart"
    : "Arrivals across " + end.toFixed(1) + "s";
  strip.append(element("small", label + " · schematic"));
  const plot = element("span", "");
  plot.setAttribute("aria-hidden", "true");
  for (const entry of entries) {
    const dot = element("i", "");
    dot.className = entry.kind;
    dot.style.left = 2 + 96 * entry.offset / Math.max(16, end) + "%";
    dot.style.top = (entry.slot + 0.5) / ROWS * 100 + "%";
    dot.style.animationDelay = entry.offset * 0.06 + "s";
    dot.title = ENEMIES[entry.kind].name + " +" + entry.offset.toFixed(1) + "s";
    plot.append(dot);
  }
  strip.append(plot);
  return strip;
}

/** The Nest pulse shares the visual timer but only the bridge slows movement. */
export function fieldStatus(map: Snapshot["map"], field: EnvironmentAction | null, enemy: Enemy) {
  if (map === "bridge" && field?.activeFor && !enemy.attacking) return "Field slow";
  if (map === "nest" && isBlocked(map, enemy.row, Math.floor(enemy.x))) return "On acid";
  return "";
}

export function fieldIntel(game: Simulation, panel: HTMLElement) {
  const s = game.snapshot();
  const field = game.environmentAction();
  panel.replaceChildren(element("p", `Paused at ${Math.floor(s.elapsed)}s · ${s.credits} credits · No purchases while planning.`));
  if (field) {
    const status = field.cooldown > 0 ? "Recharging · " + Math.ceil(field.cooldown) + "s" : field.preview;
    panel.append(element("p", field.label + " · " + status + " · " + field.cost + " credits"));
  }
  if (s.nextWave) {
    const lanes = game.operationLanes(s.nextWave.number);
    const counts = new Map<string, number>();
    for (const kind of s.nextWave.enemies) {
      const name = ENEMIES[kind].name;
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    panel.append(element("h3", "Next · " + waveTitle(s.nextWave.title) + " in " + s.nextWaveIn + "s"),
      element("p", (lanes.length ? "Heavy lanes " + lanes.join(" & ") + ". " : "") +
        [...counts].map(([name, count]) => count + " " + name).join(", ") + ". " + (s.nextWave.briefing ?? "")),
      formation(game.waves[s.nextWave.number - 1]));
  } else panel.append(element("h3", "Final Wave"));
  panel.append(element("h3", "Lane Inspection"));
  for (let row = 0; row < ROWS; row++) {
    const towers = s.towers.filter(t => t.row === row).sort((a,b) => a.col - b.col);
    const enemies = s.enemies.filter(e => e.row === row).sort((a,b) => a.x - b.x);
    const lane = document.createElement("details");
    lane.append(element("summary", `Lane ${row + 1} · ${towers.length} crew · ${enemies.length} hostile${enemies.length === 1 ? "" : "s"}`));
    for (const e of enemies) {
      const unit = ENEMIES[e.kind];
      const effects = [
        game.isShielded(e) && "Sheltered −25%",
        game.bossCharging(e.id) && "Slam charging", e.attacking && "Attacking",
        (e.chilledUntil ?? 0) > s.elapsed && "Chilled",
        fieldStatus(s.map, field, e),
      ].filter(Boolean);
      if (e.kind === "manhunter" && s.mission === "bridge-under-siege") effects.push("Shields nearby allies");
      const position = e.x >= COLS ? "Approaching" : "Tile " + (Math.floor(e.x) + 1);
      lane.append(element("strong", `${position} · ${unit.name} · ${Math.ceil(e.health)}/${unit.health} HP`),
        element("p", [...effects, unit.description].join(" · ")));
    }
    for (const t of towers) {
      const unit = TOWERS[t.kind];
      const upgrade = t.upgrade && upgradeFor(t.kind, t.upgrade);
      lane.append(element("strong", `Tile ${t.col + 1} · ${unit.name} · ${Math.ceil(t.health)}/${unit.health} HP`),
        element("p", upgrade ? upgrade.name + " · " + upgrade.description : unit.description));
      if (!upgrade) for (const choice of upgradesFor(t.kind))
        lane.append(element("p", `${choice.name} · ${choice.cost} credits · ${choice.description}`));
    }
    if (!towers.length && !enemies.length) lane.append(element("p", "Lane clear. No defenses in place."));
    panel.append(lane);
  }
}
