import { afterEach, expect, it, vi } from "vitest";
import { CompletionRecorder, emptyProgress } from "../src/campaign/progress";
import { Simulation } from "../src/game/simulation";
import { operationIds, OPERATIONS } from "../src/game/operations";
import { MISSIONS } from "../src/game/missions";
import { isBlocked } from "../src/game/content";
import { validateContent } from "../src/game/validate-content";
import { Commendations } from "../src/commendations";
import { fieldStatus, purchaseImpact, changeReport, supplyStatus } from "../src/tactical";

afterEach(() => vi.unstubAllGlobals());

it.each(operationIds)("%s uses its own valid schedule and survives replay only", id => {
  const game = new Simulation();
  const op = OPERATIONS[id];
  validateContent({ ...MISSIONS, [op.host]: { ...MISSIONS[op.host], waves: op.waves } });
  expect(game.chooseMission("first-contact", 13).ok).toBe(true);
  expect(game.chooseOperation(id).ok).toBe(true);
  expect(game.formationSeed).toBeUndefined();
  expect(game.chooseDifficulty("blitz").ok).toBe(false);
  expect(game.waves).toBe(op.waves);
  const lanes = game.operationLanes(4);
  expect(new Set(lanes).size).toBe(2);
  game.start();
  expect(game.chooseOperation("crossfire").ok).toBe(false);
  game.advance(5);
  game.pause();
  const paused = game.snapshot();
  game.advance(60);
  expect(game.snapshot()).toEqual(paused);
  game.restart();
  expect(game.operationLanes(4)).toEqual(lanes);
  expect(game.operation).toBe(id);
  game.chooseMap("bridge");
  expect(game.operation).toBeUndefined();
  expect(game.waves).toBe(MISSIONS["broken-ground"].waves);
});

it("Blackout suppresses supply only, including the boundary at 40 seconds", () => {
  const game = new Simulation();
  game.chooseOperation("blackout");
  game.start();
  game.place("bush", 0, 0);
  game.advance(15);
  expect(game.snapshot().economy.supply).toBe(90);
  expect(game.snapshot().economy.supplyIn).toBe(30);
  expect(supplyStatus(15)).toContain("off");
  game.advance(25);
  expect(game.snapshot().economy.supply).toBe(90);
  expect(game.snapshot().economy.growth).toBeGreaterThan(0);
  expect(supplyStatus(40)).toContain("on");
  game.advance(5);
  expect(game.snapshot().economy.supply).toBe(120);
});

it("a completed Crossfire run awards no campaign result even when the mission is unlocked", () => {
  const game = new Simulation();
  game.chooseOperation("crossfire");
  game.start();
  const progress = emptyProgress();
  progress.best["bridge-under-siege"] = { stars: 1, shields: 1, duration: null, kills: null };
  let count = 0;
  for (let t = 1; t < 240; t++) {
    game.advance(1);
    const s = game.snapshot();
    if (s.phase !== "playing") break;
    if (t % 2) continue;
    const r = count % 6;
    const col = Array.from({ length: 9 }, (_, i) => i)
      .find(c => !isBlocked(s.map, r, c) && !s.towers.some(a => a.row === r && a.col === c));
    if (count < 12 && col !== undefined && game.place(count < 6 ? "astro" : "tars", r, col).ok) count++;
    if (t === 130 || t === 132)
      expect(game.place("explosive", game.operationLanes(4)[t === 130 ? 0 : 1] - 1, 2).ok).toBe(true);
  }
  expect(game.snapshot().phase).toBe("won");
  expect(new CompletionRecorder().observe(game, progress)).toBeNull();
  expect(progress.best["bridge-under-siege"].stars).toBe(1);
});

it("filters commendations, combines tabs, and resets just the operation key", () => {
  const store = new Map([["ava-operations-v1", '["blackout","unknown"]']]);
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k), setItem: (k: string,v: string) => store.set(k,v), removeItem: (k: string) => store.delete(k) });
  const a = new Commendations(), b = new Commendations();
  a.award("crossfire");
  b.award("containment");
  expect(new Commendations().earned).toEqual(new Set(operationIds));
  b.reset();
  expect(new Commendations().earned.size).toBe(0);
});

it("compares gross spend with medal cap and previous best independently of wallet", () => {
  const s = new Simulation().snapshot();
  s.economy.spent = 800;
  s.credits = 900;
  expect(purchaseImpact(s, 0)).toContain("900 available");
  expect(purchaseImpact(s, 50)).toContain("exactly on budget");
  expect(purchaseImpact(s, 65)).toContain("15 over");
  s.phase = "won";
  const best = {spent: 850, losses: 2, seconds: 105, medal: true};
  expect(changeReport(s, best, {earned: true, detail: ""})).toContain("-50 spent, -2 lost");
});

it("inspection distinguishes the Nest pulse flash from the bridge slow", () => {
  for (const operation of ["crossfire", "containment"] as const) {
    const game = new Simulation();
    game.chooseOperation(operation);
    game.start();
    game.advance(13);
    expect(game.activateEnvironment().ok).toBe(true);
    game.pause();
    const s = game.snapshot();
    const field = game.environmentAction();
    expect(field?.activeFor).toBeGreaterThan(0);
    const enemy = { ...s.enemies[0], row: 0, x: 1.5 };
    expect(fieldStatus(s.map, field, enemy)).toBe(operation === "crossfire" ? "Field slow" : "On acid");
    expect(fieldStatus(s.map, field, { ...enemy, attacking: true, x: 0.5 })).toBe("");
  }
});
