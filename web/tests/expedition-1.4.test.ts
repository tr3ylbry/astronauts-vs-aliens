import { afterEach, describe, expect, it, vi } from "vitest";
import { CampaignRecords, mastery, parseSeed } from "../src/mastery";
import { Simulation } from "../src/game/simulation";
import type { Enemy, Snapshot } from "../src/game/simulation";
import { CAMPAIGN_ORDER } from "../src/game/missions";
import { CompletionRecorder, emptyProgress } from "../src/campaign/progress";
import { laneAlerts } from "../src/lane-alerts";

const opening = new Simulation().snapshot();
const win: Snapshot = { ...opening, elapsed: 90, phase: "won", pendingSpawns: 0 };
afterEach(() => vi.unstubAllGlobals());

describe("optional mastery", () => {
  it.each(CAMPAIGN_ORDER)("requires victory on %s and checks the exact boundary", (mission) => {
    const state = {
      ...win,
      mission,
      earlyLaunches: 2,
      economy: {
        ...win.economy,
        spent: mission === "first-contact" ? 850 : 1030,
        purchases: 11,
        salvage: 100,
      },
    };
    expect(mastery(state, 4).earned).toBe(true);
    expect(mastery({ ...state, phase: "lost" }, 4).earned).toBe(false);
    state.economy.spent++;
    state.economy.losses++;
    state.economy.purchases++;
    state.earlyLaunches--;
    expect(mastery(state, 3).earned).toBe(false);
  });

  it.each(["first-contact", "bridge-under-siege", "heart-of-the-swarm"] as const)(
    "%s cannot earn mastery on a two-shield victory",
    (mission) => {
      expect(mastery({ ...win, mission, integrity: 2 }, 4).earned).toBe(false);
    },
  );

  it("keeps medal and independent personal bests through reload and resets only its own key", () => {
    const values = new Map([["other", "keep"]]);
    vi.stubGlobal("localStorage", {
      setItem: (k: string, v: string) => values.set(k, v),
      getItem: (k: string) => values.get(k) ?? null,
      removeItem: (k: string) => values.delete(k),
    });
    const book = new CampaignRecords();
    book.record({ ...win, economy: { ...win.economy, spent: 840, losses: 1 } }, 0);
    book.record({ ...win, elapsed: 78, economy: { ...win.economy, spent: 910 } }, 0);
    const next = new CampaignRecords();
    expect(next.best(win.mission)).toEqual({ medal: true, seconds: 78, spent: 840, losses: 0 });
    next.reset();
    expect([...values]).toEqual([["other", "keep"]]);
  });

  it("preserves an unreadable store and still records in memory", () => {
    const setItem = vi.fn();
    vi.stubGlobal("localStorage", { getItem: () => "{", setItem });
    const book = new CampaignRecords();
    book.record(win, 0);
    expect(book.best(win.mission)?.medal).toBe(true);
    expect(book.warning).toMatch(/tab/);
    expect(setItem).not.toHaveBeenCalled();
  });

  it("keeps random seeds bounded and reproducible without awarding Normal progress", () => {
    for (const bad of ["", "1e3", "123.0", "-1", "4294967296", "abc"])
      expect(parseSeed(bad)).toBeNull();
    expect(parseSeed("4294967295")).toBe(4294967295);
    const game = new Simulation();
    expect(game.chooseMission("first-contact", -1).ok).toBe(false);
    expect(game.chooseMission("first-contact", 0).ok).toBe(true);
    const play = () => {
      game.start();
      game.advance(12);
      return game.snapshot().enemies.map((e) => e.row);
    };
    const lanes = play();
    game.restart();
    expect(play()).toEqual(lanes);
    game.restart();
    game.chooseMission("first-contact", 999);
    expect(play()).not.toEqual(lanes);
    const recorder = new CompletionRecorder(),
      progress = emptyProgress();
    vi.spyOn(game, "snapshot").mockReturnValue(win);
    expect(recorder.observe(game, progress)).toBeNull();
    expect(progress).toEqual(emptyProgress());
    game.restart();
    game.chooseMap("bridge");
    expect(game.formationSeed).toBeUndefined();
  });
});

describe("lane intelligence", () => {
  const tank: Enemy = {
    id: 1,
    kind: "tank",
    row: 0,
    x: 4,
    previousX: 4,
    health: 650,
    cooldown: 0,
    attacking: false,
  };
  const alerts = (s: Snapshot) => laneAlerts(s, null, () => false);
  it("distinguishes a usable armor counter from one behind the target", () => {
    const game = new Simulation();
    game.start();
    game.place("astro", 0, 0);
    game.place("tars", 0, 6);
    const s = game.snapshot();
    s.enemies.push(tank);
    expect(alerts(s)[0].code).toBe("armor");
    s.enemies = [{ ...tank, x: 8 }];
    expect(alerts(s)).toEqual([]);
    s.enemies = [{ ...tank, x: 0.1 }];
    expect(alerts(s)[0].code).toBe("open");
    expect(alerts({ ...s, phase: "paused" })).toEqual([]);
  });
  it("prioritizes a slam and identifies a sheltered, covered lane", () => {
    const game = new Simulation();
    game.chooseMission("bridge-under-siege");
    game.start();
    game.place("tars", 0, 0);
    const s = game.snapshot();
    s.enemies = [tank, { ...tank, kind: "manhunter", id: 2 }];
    expect(alerts(s)[0].code).toBe("escort");
    s.enemies.push({ ...tank, kind: "gargantua", id: 3 });
    expect(laneAlerts(s, null, () => true)[0].code).toBe("slam");
  });
  it("signals a pulse opportunity only when it can hit multiple aliens", () => {
    const game = new Simulation();
    game.chooseMission("heart-of-the-swarm");
    game.start();
    const state = game.snapshot();
    const field = game.environmentAction()!;
    const pulse = (available: boolean, targetCount: number) =>
      laneAlerts(state, { ...field, available, targetCount }, () => false);
    expect(pulse(true, 2)[0]).toMatchObject({ code: "acid", label: "Pulse ready · 2 targets" });
    expect(pulse(false, 2)).toEqual([]);
    expect(pulse(true, 1)).toEqual([]);
  });

  it("counts only actual movement in a bridge field and resets on retry", () => {
    const game = new Simulation();
    game.chooseMission("bridge-under-siege");
    game.start();
    game.advance(16);
    expect(game.activateEnvironment().ok).toBe(true);
    expect(game.supportReport().bridgePeak).toBe(0);
    game.advance(0.1);
    expect(game.supportReport().bridgePeak).toBe(4);
    game.advance(1);
    expect(game.supportReport().slowed).toBe(4);
    game.restart();
    expect(game.supportReport().bridgePeak).toBe(0);
  });
});
