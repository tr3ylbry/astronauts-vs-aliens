import { describe, expect, it } from "vitest";
import { breachAdvice } from "../src/debrief";
import { ENEMIES, STEP, TOWERS, type EnemyKind, type Spawn } from "../src/game/content";
import type { MissionId } from "../src/game/missions";
import { Simulation, type Enemy, type Projectile, type Tower } from "../src/game/simulation";

// Isolate individual contacts. All commands, collisions, progression and reports
// still use the simulation, including its actual final-wave clock.
function arena(game: Simulation) {
  return game as unknown as {
    enemies: Enemy[];
    towers: Tower[];
    projectiles: Projectile[];
    spawns: Spawn[];
    bossStrikes: Map<number, number>;
  };
}

function contact(mission: MissionId = "first-contact") {
  const game = new Simulation();
  game.chooseMission(mission);
  game.start();
  const state = arena(game);
  function alien(kind: EnemyKind, x: number, row = 0, health: number = ENEMIES[kind].health) {
    const enemy: Enemy = {
      kind, row, x, health, previousX: x, cooldown: 0, attacking: false, id: 100 + state.enemies.length,
    };
    state.enemies.push(enemy);
    return enemy;
  }
  return { game, state, alien };
}

describe("attempt-local awards and departures", () => {
  it.each([true, false])("counts only successful orders at and after Blackout wave 4 (early call %s)", early => {
    const game = new Simulation();
    game.chooseOperation("blackout");
    // Leave enough quiet time to isolate the cutoff without losing shields.
    const state = arena(game);
    state.spawns = [{ wave: 3, at: 1, row: 5, kind: "grunt" }, ...state.spawns.filter(s => s.wave === 4)];
    game.start();
    game.advance(1);
    if (early) expect(game.launchNextWave().ok).toBe(true);
    const cutoff = game.snapshot().nextWave!.startAt;
    expect(early ? cutoff < 94 : cutoff === 94).toBe(true);
    game.advance(cutoff - 1 - STEP);
    expect(game.place("astro", 0, 0).ok).toBe(true);
    expect(game.upgrade(0, 0, "rapid").ok).toBe(true);
    expect(game.place("astro", 1, 0).ok).toBe(true);
    expect(game.latePurchases).toBe(0);
    game.advance(STEP);
    expect(game.snapshot().wave).toBe(4);
    expect(game.place("astro", 1, 0).ok).toBe(false);
    expect(game.upgrade(0, 0, "precision").ok).toBe(false);
    expect(game.remove(0, 0).ok).toBe(true);
    expect(game.latePurchases).toBe(0);
    expect(game.upgrade(1, 0, "rapid").ok).toBe(true);
    expect(game.latePurchases).toBe(1);
    expect(game.place("wall", 0, 0).ok).toBe(true);
    expect(game.latePurchases).toBe(2);
    game.restart();
    expect(game.latePurchases).toBe(0);
  });

  it("counts firing defenders lost to slams, excluding the barrier and growers", () => {
    const { game, state, alien } = contact("heart-of-the-swarm");
    expect(game.place("wall", 1, 0).ok).toBe(true);
    expect(game.place("astro", 0, 0).ok).toBe(true);
    expect(game.place("bush", 2, 0).ok).toBe(true);
    expect(game.upgrade(1, 0, "fortify").ok).toBe(true);
    for (const tower of state.towers) tower.health = 7;
    const boss = alien("gargantua", 0.5, 1);
    state.bossStrikes.set(boss.id, 2);
    game.advance(0.9);
    expect(game.drainEvents().filter(e => e.type === "boss-slam")).toHaveLength(1);
    expect(game.armedLosses).toBe(1);
    expect(game.snapshot().economy.losses).toBe(3);
    expect(game.combatReport().lanes.map(lane => lane.lost)).toEqual([1, 1, 1, 0, 0, 0]);
    expect(game.combatReport().upgrades[0]).toMatchObject({ absorbed: 7, id: "fortify" });
    expect(game.supportReport().absorbed).toBe(7);
    game.restart();
    expect(game.armedLosses).toBe(0);
    expect(game.combatReport()).toEqual(new Simulation().combatReport());
  });
});

describe("first breach facts and recommendations", () => {
  it("keeps the first breach independent of later deployments, losses and report mutations", () => {
    const { game, alien } = contact("canyon-escalation");
    expect(game.place("wall", 2, 1).ok).toBe(true);
    alien("scout", 0.001, 2);
    alien("sprinter", 2, 2);
    game.advance(STEP);
    const first = game.combatReport().first!;
    expect(first).toMatchObject({ row: 2, elapsed: STEP, defense: "never", simultaneous: 2, threat: "scout" });
    expect(breachAdvice(first)).toContain("Lane 3 was never armed");
    expect(breachAdvice(first)).toContain("Astro Joe");
    expect(breachAdvice(first)).not.toMatch(/barrier/i);
    first.row = 5;
    expect(game.place("astro", 2, 0).ok).toBe(true);
    alien("tank", 0.001, 3);
    game.advance(STEP);
    expect(game.combatReport().first).toMatchObject({ row: 2, defense: "never" });
    expect(game.combatReport().lanes[2].firstArmed).toBe(STEP);
  });

  it.each(["destroyed", "salvaged"] as const)("records whether the last gun was %s", cause => {
    const { game, state, alien } = contact();
    game.place("astro", 0, 1);
    if (cause === "salvaged") game.remove(0, 1);
    else {
      state.towers[0].health = 1;
      alien("grunt", 1.5);
    }
    alien("grunt", 0.001);
    game.advance(STEP);
    const first = game.combatReport().first!;
    expect(first.defense).toBe(cause);
    expect(game.armedLosses).toBe(cause === "destroyed" ? 1 : 0);
    expect(breachAdvice(first)).toContain(cause === "destroyed" ? "enemy attacks" : "salvage");
  });

  it.each(["astro", "tars"] as const)("distinguishes missed plating coverage from a passed %s", kind => {
    const { game, alien } = contact();
    game.place(kind, 0, 3);
    alien("tank", 0.001);
    game.advance(STEP);
    const first = game.combatReport().first!;
    expect(first.defense).toBe("past");
    expect(breachAdvice(first)).toContain(kind === "astro" ? "Augie" : "firing line");
  });

  it("attributes shelter only to a hit on the actual breaching target", () => {
    const { game, state, alien } = contact("bridge-under-siege");
    alien("grunt", 0.001);
    alien("manhunter", 0.5);
    state.projectiles = [{ id: 1010, kind: "astro", ammo: "astro", row: 0, x: 0,
      previousX: 0, offset: 0, damage: 40 }];
    game.advance(STEP);
    const { lanes, first } = game.combatReport();
    expect(lanes[0].damage).toBe(30);
    expect(first).toMatchObject({ shelteredHit: true, simultaneous: 2 });
  });
});

describe("event-driven lane and specialization totals", () => {
  it.each([
    ["tars", "rail", 35, 1, 0],
    ["zeus", "nova", 65, 0, 1],
  ] as const)("counts %s secondary targets and caps overkill after salvage", (kind, id, secondary, railHits, splashHits) => {
    const { game, state, alien } = contact();
    alien("tank", 5, 0, 5);
    alien("grunt", 6);
    alien("grunt", 5, 1);
    game.place(kind, 0, 0);
    expect(game.upgrade(0, 0, id).ok).toBe(true);
    for (let tick = 0; tick < 20 && !state.projectiles.length; tick++) game.advance(STEP);
    expect(state.projectiles[0].upgrade).toBe(id);
    expect(game.remove(0, 0).ok).toBe(true);
    game.advance(1);
    const report = game.combatReport();
    expect(report.lanes[0]).toMatchObject({ damage: 5 + secondary, plated: 5, kills: 1, lost: 0 });
    expect(report.lanes[1].damage).toBe(0);
    expect(report.overkill).toBeGreaterThan(0);
    expect(report).toMatchObject({ railHits, splashHits });
    expect(report.upgrades).toMatchObject([{ id, purchased: 1, damage: 5 + secondary, plated: 5, railHits, splashHits }]);
    expect(game.armedLosses).toBe(0);
  });

  it("does not credit a specialization purchased while a base shot is in flight", () => {
    const { game, state, alien } = contact();
    alien("grunt", 5);
    game.place("astro", 0, 0);
    for (let tick = 0; tick < 20 && !state.projectiles.length; tick++) game.advance(STEP);
    expect(state.projectiles).toHaveLength(1);
    expect(game.upgrade(0, 0, "rapid").ok).toBe(true);
    game.advance(0.7);
    const report = game.combatReport();
    expect(report.lanes[0].damage).toBe(TOWERS.astro.damage);
    expect(report.upgrades[0]).toMatchObject({ purchased: 1, damage: 0 });
  });

  it("reconciles lane counts and credit spending through mission end, then freezes", () => {
    const { game, state } = contact();
    state.spawns = Array.from({ length: 4 }, (_, i) => ({
      kind: "sprinter", wave: 1, at: STEP, row: i === 3 ? 1 : 0,
    }));
    game.place("astro", 1, 0);
    game.upgrade(1, 0, "rapid");
    game.advance(90);
    const { credits, economy, phase, kills } = game.snapshot();
    const report = game.combatReport();
    expect(phase).toBe("lost");
    expect(kills).toBe(1);
    expect(report.lanes[0]).toMatchObject({ arrivals: 3, peak: 3, breaches: 3, deployed: 0 });
    expect(report.lanes[1]).toMatchObject({ arrivals: 1, peak: 1, kills: 1, deployed: 1 });
    expect(report.lanes[1].damage).toBe(ENEMIES.sprinter.health);
    expect(credits).toBe(230 + economy.bounties + economy.supply - economy.spent);
    expect(game.place("astro", 0, 0).ok).toBe(false);
    expect(game.upgrade(1, 0, "rapid").ok).toBe(false);
    game.advance(90);
    expect(game.combatReport()).toEqual(report);
  });
});
