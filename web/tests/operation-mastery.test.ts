import { it, expect, afterEach, vi } from "vitest";
import { Commendations } from "../src/commendations";
import { isBlocked, STEP, type TowerKind } from "../src/game/content";
import { operationMastery } from "../src/game/operation-mastery";
import { operationIds, type OperationId } from "../src/game/operations";
import { Simulation } from "../src/game/simulation";

function start(id: OperationId) {
  const game = new Simulation();
  game.chooseOperation(id);
  game.start();
  return game;
}

// Real command surface, deterministic inputs. No test-only clock or resources.
function prepare(id: OperationId) {
  const game = start(id);
  if (id === "blackout") expect(game.place("bush", 0, 0).ok).toBe(true);
  let n = 0;
  while (game.snapshot().elapsed < 160) {
    const s = game.snapshot();
    if (s.phase !== "playing") break;
    if (n === 12 && id === "crossfire") break;
    if (n >= 12 && s.wave < 3) { game.advance(1); continue; }
    const row = n < 12 ? n % 6 : game.operationLanes(4)[n % 2] - 1;
    const kind: TowerKind = n < 6 ? (id === "crossfire" ? "explosive" : "astro")
      : n < 12 ? "tars" : id === "blackout" ? "explosive" : n < 14 ? "zeus" : "wall";
    const col = Array.from({ length:9 }, (_, c) => c)
      .find(c => !isBlocked(s.map,row,c) && !s.towers.some(t => t.row === row && t.col === c));
    if (col !== undefined && game.place(kind,row,col).ok) n++;
    if (n === (id === "containment" ? 16 : 14)) break;
    game.advance(2);
  }
  expect(n).toBe(id === "containment" ? 16 : id === "crossfire" ? 12 : 14);
  return game;
}

it.each(operationIds)("%s requires the win and intact shields, then resets on replay", id => {
  const game = prepare(id);
  expect(operationMastery(game)?.earned).toBe(false);
  game.advance(250);
  const won = game.snapshot();
  expect(won.phase).toBe("won");
  expect(operationMastery(game)?.earned).toBe(true);
  expect(operationMastery(game,{ ...won, integrity:2 })?.earned).toBe(false);
  expect(game.place("astro",0,8).ok).toBe(false);
  expect(operationMastery(game)?.earned).toBe(true);
  game.restart();
  expect(operationMastery(game)).toMatchObject({eligible:true, earned:false});
  game.start();
  game.advance(250);
  expect(game.snapshot().phase).toBe("lost");
  expect(operationMastery(game)).toMatchObject({eligible:false, earned:false});
});

it.each([false,true])("Night Watch closes on first final spawn, early call %s", early => {
  const game = prepare("blackout");
  if (early) {
    while (game.snapshot().wave < 4 && game.snapshot().phase === "playing" && !game.snapshot().nextWave?.canLaunch)
      game.advance(1);
    game.advance(5);
    expect(game.launchNextWave().ok).toBe(true);
    expect(game.snapshot().nextWaveIn).toBe(3);
  }
  const deadline = game.snapshot().nextWave!.startAt;
  expect(early ? deadline < 94 : deadline === 94).toBe(true);
  game.advance(deadline - game.snapshot().elapsed - STEP);
  expect(game.snapshot().wave).toBe(3);
  expect(game.place("wall",0,7).ok).toBe(true);
  expect(game.latePurchases).toBe(0);
  game.advance(STEP);
  expect(game.snapshot().wave).toBe(4);
  expect(game.place("wall",0,7).ok).toBe(false);
  expect(game.remove(0,7).ok).toBe(true);
  expect(game.upgrade(0,7,"fortify").ok).toBe(false);
  expect(operationMastery(game)?.eligible).toBe(true);
  const upgrade = game.upgrade(0,1,"rapid");
  expect(upgrade.ok, upgrade.message).toBe(true);
  expect(operationMastery(game)?.failed).toBe(true);
  expect(game.place("wall",0,7).ok).toBe(true);
  expect(game.latePurchases).toBe(2);
  game.advance(200);
  expect(game.snapshot().phase).toBe("won");
  expect(operationMastery(game)?.earned).toBe(false);
  game.restart();
  expect(game.latePurchases).toBe(0);
});

it("Elite Twelve counts paid replacements but not upgrades, failures or the slow field", () => {
  const game = prepare("crossfire");
  game.advance(25);
  expect(game.place("astro",0,0).ok).toBe(false);
  expect(game.upgrade(0,1,"rail").ok).toBe(true);
  expect(game.activateEnvironment().ok).toBe(true);
  expect(game.remove(0,0).ok).toBe(true);
  expect(operationMastery(game)).toMatchObject({eligible:true,progress:"12/12 deployed"});
  expect(game.place("astro",0,0).ok).toBe(true);
  expect(operationMastery(game)).toMatchObject({eligible:false,progress:"13/12 deployed"});
});

it("Guard Detail allows tactical salvage but records killed gunners", () => {
  const game = start("containment");
  expect(game.place("astro",0,0).ok).toBe(true);
  expect(game.remove(0,0).ok).toBe(true);
  expect(operationMastery(game)?.eligible).toBe(true);
  expect(game.armedLosses).toBe(0);
  for (let r = 0; r < 6; r++) {
    game.place("astro", r, 0);
    game.advance(5);
  }
  game.advance(230);
  expect(game.armedLosses).toBeGreaterThan(0);
  expect(operationMastery(game)?.failed).toBe(true);
});

it("campaign, practice, challenges and standalone cannot earn distinctions", () => {
  const g = new Simulation();
  expect(operationMastery(g)).toBeNull();
  g.chooseMission("canyon-escalation", 42);
  expect(operationMastery(g)).toBeNull();
  g.chooseMission("first-contact");
  g.chooseDifficulty("hard");
  expect(operationMastery(g)).toBeNull();
});

afterEach(() => vi.unstubAllGlobals());
const key = "ava-operation-mastery-v1";
it("isolates operation mastery, merges awards, rejects unknown IDs and resets only its own save", () => {
  const store = new Map([[key, '["fake","crossfire"]'], ["ava-operations-v1",'["blackout"]']]);
  vi.stubGlobal("localStorage", {
    getItem: (k:string) => store.get(k), setItem: (k:string,v:string) => store.set(k,v), removeItem: (k:string) => store.delete(k),
  });
  const a = new Commendations("Operation mastery"), b = new Commendations("Operation mastery");
  a.award("containment");
  b.award("blackout");
  b.award("blackout");
  expect(JSON.parse(store.get(key)!)).toHaveLength(3);
  expect(new Commendations("Operation mastery").earned).toEqual(new Set(operationIds));
  b.reset();
  expect([...store.keys()]).toEqual(["ava-operations-v1"]);
});

it.each(["blocked","bad-json","{}"])("preserves in-tab mastery when storage is %s", raw => {
  const write = vi.fn();
  vi.stubGlobal("localStorage", {
    getItem: () => { if (raw === "blocked") throw Error(); return raw; }, setItem:write,
  });
  const record = new Commendations("Operation mastery");
  record.award("containment");
  expect(record.earned.has("containment")).toBe(true);
  expect(record.warning).toContain("this tab");
  expect(write).not.toHaveBeenCalled();
});
