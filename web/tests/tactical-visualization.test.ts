import { describe, expect, it } from "vitest";
import { formationPlan } from "../src/formation";
import { makeMissionSpawns } from "../src/game/content";
import { MISSIONS } from "../src/game/missions";
import { OPERATIONS } from "../src/game/operations";
import { Simulation, type Enemy } from "../src/game/simulation";
import { assessLanes, laneAlerts } from "../src/lane-alerts";
import { estimateText, targetPreview } from "../src/target-preview";

function enemy(id: number, x: number, row = 0, kind: Enemy["kind"] = "tank"): Enemy {
  return { id, x, row, kind, previousX: x, health: 100, cooldown: 0, attacking: false };
}

describe("formation timeline", () => {
  it("reproduces relative spawn times without disclosing shuffled lane numbers", () => {
    const mission = "first-contact";
    const wave = MISSIONS[mission].waves[0];
    const { arrivals } = formationPlan(wave);
    const spawns = (seed: number) => makeMissionSpawns(seed, mission).filter(s => s.wave === 1);
    expect(spawns(1).map(s => s.row)).not.toEqual(spawns(132).map(s => s.row));
    for (const seed of [1, 132]) {
      expect(arrivals.map(a => a.offset)).toEqual(spawns(seed).map(s => Number((s.at - wave.start).toFixed(2))));
      for (const arrival of arrivals)
        expect(Object.keys(arrival).sort()).toEqual(["group", "kind", "offset"]);
    }
  });
  it("distinguishes the compact and spread columns, including quarter-second offsets", () => {
    const waves = OPERATIONS.crossfire.waves;
    const compact = formationPlan(waves[2]);
    const wide = formationPlan(waves[3]);
    expect(compact.label).toContain("Compact");
    expect(wide.label).toContain("Spread");
    expect(compact.arrivals.slice(0,4).map(a => [a.group, a.offset])).toEqual([
      ["A", 0], ["B", 0.25], ["A", 0.9], ["B", 1.15],
    ]);
    expect(wide.end).toBe(16.2);
  });
});

describe("specialization estimates", () => {
  it("finds the first reachable target and the next living rail target in spawn order", () => {
    const first = enemy(1, 1.5);
    const second = enemy(2, 2);
    const enemies = [enemy(3, 5), enemy(4, 1.49), enemy(5, 1.7, 2), first, second, enemy(6, 2),
      { ...enemy(7, 1.6), health: 0 }];
    const preview = targetPreview(enemies, 0, 1, "tars", "rail");
    expect(preview.primary).toBe(first);
    expect(preview.secondary).toBe(second);
    expect(preview.passed).toBe(1);
    expect(estimateText(preview)).toContain("1 behind");
    expect(targetPreview(enemies, 0, 1, "tars", "suppressor").secondary).toBeUndefined();
    expect(targetPreview([first, { ...second, x: first.x }], 0, 1, "tars", "rail").secondary?.id).toBe(2);
  });
  it("includes nearby passed targets in splash only and treats zero-radius Lance correctly", () => {
    const enemies = [enemy(1, 3), enemy(2, 2.4), enemy(3, 4.25), enemy(4, 3, 1)];
    expect(targetPreview(enemies, 0, 2, "zeus").splash).toEqual([enemies[1]]);
    expect(targetPreview(enemies, 0, 2, "zeus", "nova").splash).toEqual(enemies.slice(1, 3));
    expect(targetPreview(enemies, 0, 2, "zeus", "lance")).toMatchObject({ radius: 0, splash: [], pierce: 1 });
  });
  it("does not invent reachable enemies or future hits", () => {
    const enemies = [enemy(1, 2)];
    expect(estimateText(targetPreview(enemies, 0, 2, "astro"))).toContain("Past");
    expect(targetPreview(enemies, 0, 0, "wall").primary).toBeUndefined();
    expect(targetPreview(enemies, 0, 0, "tree").primary).toBeUndefined();
  });
});

describe("lane priorities", () => {
  it("protects urgent alerts from a later or earlier cluster, even in another lane", () => {
    const game = new Simulation();
    game.start();
    game.place("astro", 0, 1);
    const s = game.snapshot();
    s.enemies = [enemy(1, 4), enemy(2, 1), enemy(3, 3), enemy(4, 2, 5, "gargantua")];
    s.incoming = [];
    const warnings = () => laneAlerts(s, null, () => true).map(a => [a.code, a.row, a.label]);
    expect(warnings()).toEqual([["slam", 5, "Slam · adjacent lanes"], ["open", 0, "Past the firing line"]]);
    const before = warnings();
    s.enemies.reverse();
    expect(warnings()).toEqual(before);
  });
  it("separates inbound clusters from current pressure, keeps Intel read-only and alerts silent on pause", () => {
    const game = new Simulation();
    game.start();
    game.place("tars", 0, 0);
    const s = game.snapshot();
    s.incoming = [{ row: 0, in: 2, count: 3, threat: "armored", kinds: ["tank"] }];
    expect(laneAlerts(s, null, () => false)[0].label).toBe("3 incoming");
    s.enemies = [enemy(1, 2), enemy(2, 3), enemy(3, 4)];
    s.phase = "paused";
    const before = structuredClone(s);
    expect(assessLanes(s, null, () => false)[0].label).toBe("3 hostiles");
    expect(laneAlerts(s, null, () => false)).toEqual([]);
    expect(s).toEqual(before);
  });
});
