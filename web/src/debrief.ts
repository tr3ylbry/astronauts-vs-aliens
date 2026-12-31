import "./debrief.css";
import type { FirstBreach } from "./game/combat-history";
import { TOWERS, ENEMIES } from "./game/content";
import type { Simulation } from "./game/simulation";
import { UPGRADE_DEFINITIONS } from "./game/upgrades";

type CombatReport = ReturnType<Simulation["combatReport"]>;

/** Recommend a next action using only facts recorded at the first shield loss. */
export function breachAdvice(first: FirstBreach) {
  const lane = "Lane " + (first.row + 1);
  const tank = first.threat === "tank";
  const defender = tank ? TOWERS.tars.name : TOWERS.astro.name;
  switch (first.defense) {
    case "never":
      return `${lane} was never armed before the breach. Try deploying ${defender} on the left before reinforcing other lanes.`;
    case "salvaged":
      return `${lane} lost its last gun to salvage. Try deploying ${defender} before removing your only gun.`;
    case "destroyed":
      return `${lane} lost its last gun to enemy attacks. Try protecting ${defender} with an Asteroid farther right.`;
    case "past":
      if (tank && !first.piercing)
        return `${lane} had no surviving plating counter when the Tank breached. Try ${defender} on the left for armor-piercing fire.`;
      return `${lane} had a target behind its firing line. Try covering the leftmost tiles earlier or adding a barrier to the right.`;
  }
}

function paragraph(text: string) {
  const p = document.createElement("p");
  p.textContent = text;
  return p;
}

function section(id: string, title: string) {
  const details = document.createElement("details");
  details.id = id;
  const summary = document.createElement("summary");
  summary.textContent = title;
  details.append(summary);
  return details;
}

function laneReview({ lanes }: CombatReport, breaches: ReturnType<Simulation["analysis"]>["breaches"]) {
  const details = section("lane-review", "Lane Review");
  const list = document.createElement("ol");
  const most = Math.max(...lanes.map(l => l.arrivals));
  const busiest = lanes.flatMap((lane, i) => lane.arrivals === most ? [i + 1] : []);
  if (most) details.append(paragraph("Most arrivals · L" + busiest.join(", L") + " (" + most + " per lane)"));
  lanes.forEach((lane, i) => {
    const item = document.createElement("li");
    const title = document.createElement("strong");
    title.textContent = `Lane ${i + 1} · ${lane.arrivals} arrived · ${lane.kills} eliminated`;
    item.append(title);
    const pressure = paragraph(`Peak of ${lane.peak} at once · ${lane.breaches} ${lane.breaches === 1 ? "breach" : "breaches"}`);
    if (lane.breaches) pressure.className = "lane-loss";
    const armed = lane.firstArmed === null ? "Never armed" : "First gun at " + Math.floor(lane.firstArmed) + "s";
    item.append(pressure, paragraph(`${armed} · ${lane.deployed} deployed · ${lane.lost} lost`));
    const damage = [Math.round(lane.damage) + " defender damage"];
    if (lane.plated) damage.push(Math.round(lane.plated) + " vs plating");
    if (lane.absorbed) damage.push(Math.round(lane.absorbed) + " absorbed");
    if (lane.acidDamage) damage.push(Math.round(lane.acidDamage) + " from acid");
    item.append(paragraph(damage.join(" · ")));
    for (const event of breaches.filter(b => b.row === i))
      item.append(paragraph(Math.floor(event.elapsed) + "s · " + ENEMIES[event.kind].name + " broke through · −1 shield"));
    list.append(item);
  });
  details.append(list);
  return details;
}

function specializationReview({ upgrades }: CombatReport) {
  const details = section("specialization-review", "Specialization Review");
  details.append(paragraph("Damage counts shots fired after specialization, including their base damage. Absorption counts health spent by upgraded barriers."));
  for (const row of upgrades) {
    const spec = UPGRADE_DEFINITIONS.find(s => s.id === row.id)!;
    const facts = [spec.name + " × " + row.purchased];
    if (spec.tower === "wall") facts.push(Math.round(row.absorbed) + " absorbed");
    else facts.push(Math.round(row.damage) + " damage", Math.round(row.plated) + " vs plating");
    if (row.id === "rail") facts.push(row.railHits + " secondary hits");
    if (row.id === "nova") facts.push(row.splashHits + " splash hits");
    details.append(paragraph(facts.join(" · ")));
  }
  return details;
}

export function debrief(game: Simulation, panel: HTMLElement) {
  const { ledger, breaches } = game.analysis();
  const report = game.combatReport();
  const ranking = game.tacticalReport().filter(r => r.effectiveDamage > 0)
    .sort((a, b) => b.effectiveDamage - a.effectiveDamage);
  const total = ranking.reduce((sum, row) => sum + row.effectiveDamage, 0);
  const lead = ranking[0];
  const best = lead ? "Top damage · " + TOWERS[lead.kind].name : "No defender damage";
  const support = game.supportReport();
  const { economy } = game.snapshot();
  const extra = game.extraSpending();
  const { first } = report;
  const advice = first ? breachAdvice(first) : best + " · All shields held.";
  panel.replaceChildren();
  if (first) {
    panel.append(paragraph(`First Breach · Lane ${first.row + 1} · ${Math.floor(first.elapsed)}s · ${ENEMIES[first.threat].name}`),
      paragraph(advice));
    if (first.simultaneous > 1) panel.append(paragraph(first.simultaneous + " aliens were in the lane at breach."));
    if (first.shelteredHit) panel.append(paragraph("ManHunter shielding reduced a hit on the breaching alien."));
  } else panel.append(paragraph("All shields held"));
  panel.append(laneReview(report, breaches));
  if (report.upgrades.length) panel.append(specializationReview(report));
  panel.append(paragraph("Spent · crew " + (economy.spent - extra.upgrades - extra.terrain) +
      " · upgrades " + extra.upgrades + " · field tools " + extra.terrain));
  if (support.absorbed) panel.append(paragraph("Asteroids absorbed " + Math.round(support.absorbed) + " damage."));
  if (support.slowed) panel.append(paragraph("Bridge field slowed " + support.slowed + " aliens · " + support.bridgePeak + " at once."));
  if (support.acidHits) panel.append(paragraph("Acid pulses · " + support.acidHits + " hits · " + Math.round(support.acidDamage) + " damage."));
  panel.append(paragraph(best));
  if (report.splashHits) panel.append(paragraph("Splash hits on secondary targets · " + report.splashHits));
  for (const row of ranking) {
    const bar = document.createElement("meter");
    bar.max = total;
    bar.value = row.effectiveDamage;
    bar.setAttribute("aria-label", TOWERS[row.kind].name + " share of defender damage");
    const line = paragraph(TOWERS[row.kind].name + " · " + Math.round(row.effectiveDamage / total * 100) +
      "% · " + (row.effectiveDamage / row.spent).toFixed(2) + " damage/credit");
    line.append(bar);
    panel.append(line);
    if (row.platedKills) panel.append(paragraph(TOWERS[row.kind].name + " eliminated " +
      row.platedKills + (row.platedKills === 1 ? " plated alien." : " plated aliens.")));
  }
  panel.append(paragraph("Cumulative credits · income incl. salvage / spending"));
  const chart = document.createElement("div");
  chart.className = "balance-chart";
  const peak = Math.max(1, ...ledger.flatMap(p => [p.income, p.spent]));
  for (const point of ledger) {
    const pair = document.createElement("div");
    const label = point.elapsed + "s · +" + point.income + " / −" + point.spent;
    pair.setAttribute("aria-label", label);
    pair.setAttribute("role", "img");
    pair.title = label;
    for (const value of [point.income, point.spent]) {
      const bar = document.createElement("i");
      bar.style.height = value / peak * 100 + "%";
      pair.append(bar);
    }
    chart.append(pair);
  }
  const last = ledger[ledger.length - 1];
  panel.append(chart, paragraph("0–" + last.elapsed + "s · +" + last.income + " earned / −" + last.spent + " spent"));
  return advice;
}
