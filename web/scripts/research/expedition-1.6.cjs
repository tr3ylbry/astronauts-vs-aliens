// From web/ run node scripts/research/expedition-1.6.cjs [--json] [--baseline].
// Use the public command surface. No direct state writes or production fixtures.
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "ava16-balance-"));
try {
  const historical = process.argv.includes("--baseline");
  const source = path.join(temp, "src/game");
  if (historical) {
    // Read the archived 1.5 rules without checking out another tree or touching local changes.
    const archive = execFileSync("git", ["archive", "c437948bb688a73ad7ec0620371d460e8113d4c8", "src/game"]);
    execFileSync("tar", ["-xf", "-", "-C", temp], { input: archive });
  } else fs.cpSync("src/game", source, { recursive: true });
  execFileSync(process.execPath, [
    "node_modules/typescript/bin/tsc", "--ignoreConfig", "--module", "node16",
    "--target", "es2022", "--strict", "--skipLibCheck",
    "--outDir", path.join(temp, "out"), path.join(source, "simulation.ts"),
    ...(historical ? [] : [path.join(source, "operation-mastery.ts")]),
  ], { stdio: ["ignore", "inherit", "inherit"] });
  const { Simulation } = require(temp + "/out/simulation.js");
  const { DEFAULT_SEED, CAMPAIGN_ORDER } = require(temp + "/out/missions.js");
  const { TOWERS, isBlocked, ROWS, COLS } = require(temp + "/out/content.js");
  const { UPGRADE_DEFINITIONS } = require(temp + "/out/upgrades.js");
  const { operationIds } = require(temp + "/out/operations.js");
  const operationMastery = historical ? null : require(temp + "/out/operation-mastery.js").operationMastery;

  // Every action after the opening competes for a single decision slot.
  function trial(id, plan, seed) {
    const { interval = 2, line = ["astro", "tars"], support = [], opening } = plan;
    const game = new Simulation(seed);
    if (operationIds.includes(id)) assert(game.chooseOperation(id).ok);
    else {
      assert(game.chooseMission(id).ok);
      assert(game.chooseDifficulty(plan.mode).ok);
    }
    game.start();
    let deployed = 0, responded = 0, lastBuy = 0, fieldTime = 0, finalStart = 0;
    let payback = 0, salvages = 0, replacement, late = 0, clearOpening = 0;
    const shots = {};
    let forecast;
    for (let t = 1; t <= 300; t++) {
      game.advance(1);
      for (const e of game.drainEvents()) {
        if (e.type === "wave" && e.amount === 4) finalStart = t;
        if (e.type === "shot") shots[e.kind] = (shots[e.kind] ?? 0) + 1;
      }
      const s = game.snapshot();
      // Time of the sixth kill, rounded up. Compare the opening on Canyon Escalation.
      if (!clearOpening && s.kills >= 6) clearOpening = t;
      if (opening && !payback && s.economy.growth >= TOWERS[opening].cost) payback = t - 1;
      if (s.phase !== "playing") {
        const { spent, growth, supply, bounties, calls, salvage, purchases, losses } = s.economy;
        assert.equal(s.credits, game.startingCredits + growth + supply + bounties + calls + salvage - spent);
        const win = s.phase === "won", intact = win && s.integrity === 3;
        const units = game.tacticalReport().filter(u => u.deployed);
        const armedLost = units.filter(u => TOWERS[u.kind].damage).reduce((n, u) => n + u.lost, 0);
        const eligible = { blackout: !late, crossfire: purchases <= 12, containment: !armedLost };
        // 1.5 had no awards. Score those runs from observations alone.
        const observed = intact && !!eligible[id];
        const earned = historical ? observed : operationMastery(game, s)?.earned ?? false;
        const combat = historical ? {} : game.combatReport();
        if (!historical) {
          assert.equal(earned, observed, id + " objective");
          assert.equal(combat.armedLosses, armedLost);
          if (id === "blackout") assert.equal(game.latePurchases, late);
        }
        return {
          seed: seed ?? DEFAULT_SEED, win, intact, earned, purchases, losses, armedLost, spent,
          lastBuy, finalStart, late, growth, payback, calls, salvages, salvage, fieldTime,
          seconds: s.elapsed, clearOpening, ...game.supportReport(), overkill: combat.overkill,
          railHits: combat.railHits, splashHits: combat.splashHits, upgrades: combat.upgrades,
          units: units.map(u => ({ ...u, volleys: shots[u.kind] ?? 0, damagePerCredit: u.effectiveDamage / u.spent })),
        };
      }
      if (support.length && s.wave === 3 && !forecast) forecast = game.operationLanes(4);
      if (t === 1 && opening) assert(game.place(opening, 0, 0).ok);
      if (t % interval) continue;
      if (plan.call && s.nextWave?.canLaunch && (plan.call === "all" || s.wave === 3)) {
        assert(game.launchNextWave().ok);
        continue;
      }
      if (finalStart && id === "blackout" && !plan.continueShopping) continue;
      if (plan.field && !fieldTime && finalStart && t >= finalStart + plan.field) {
        const tool = game.environmentAction();
        if (tool.available && tool.targetCount >= (id === "crossfire" ? 4 : 3)) {
          assert(game.activateEnvironment().ok);
          fieldTime = t;
          continue;
        }
      }

      // Rescue attempts remove an endangered gunner, leaving its tile exposed
      // until the next decision if replacements are enabled.
      if (plan.rescue && !replacement) {
        const unit = s.towers.find(u => TOWERS[u.kind].damage && u.health < 0.35 * TOWERS[u.kind].health);
        if (unit) {
          assert(game.remove(unit.row, unit.col).ok);
          salvages++;
          if (plan.rescue === "replace") replacement = unit;
          continue;
        }
      }
      if (replacement) {
        if (game.place(replacement.kind, replacement.row, replacement.col).ok) {
          replacement = undefined;
          lastBuy = t;
        }
        continue;
      }

      const filling = deployed < line.length * ROWS;
      // The fourth-wave reinforcement lanes are visible only from wave three.
      if (!filling && (s.wave < 3 || responded >= 2 * support.length)) continue;
      const row = filling ? deployed % ROWS : forecast[responded % 2] - 1;
      const choice = filling ? line[Math.floor(deployed / ROWS)] : support[Math.floor(responded / 2)];
      const upgrade = UPGRADE_DEFINITIONS.find(u => u.id === choice);
      const occupied = s.towers.filter(u => u.row === row);
      let ok = false;
      if (upgrade) {
        const tower = occupied.find(u => u.kind === upgrade.tower && !u.upgrade);
        if (tower) ok = game.upgrade(row, tower.col, choice).ok;
      } else {
        for (let col = plan.forward ?? 0; col < COLS; col++) {
          if (isBlocked(s.map, row, col) || occupied.some(u => u.col === col)) continue;
          ok = game.place(choice, row, col).ok;
          break;
        }
      }
      if (ok) {
        if (filling) deployed++;
        else responded++;
        if (finalStart) late++;
        lastBuy = t;
      }
    }
    throw new Error("No outcome for " + id);
  }

  const results = [];
  function sample(id, plan) {
    // Intentionally omit the seed once, exercising the shipping default.
    const authored = trial(id, plan);
    const alternate = Array.from({ length: 29 }, (_, i) => trial(id, plan, DEFAULT_SEED + i + 1));
    results.push({ id, plan, authored, alternate });
  }
  const baseline = ["astro", "tars", "astro"];
  for (const id of CAMPAIGN_ORDER) {
    const modes = ["normal", "no-growth", "lean-start", "blitz"];
    if (id === "first-contact") modes.push("hard");
    for (const mode of modes) for (const interval of [2, 3, 4, 6])
      sample(id, { mode, line: baseline, interval });
  }
  const campaignCount = results.length;
  for (const id of operationIds) sample(id, { line: baseline, continueShopping: true });

  // Test each plausible shortcut across operations and with a slower controller.
  const pair = ["explosive", "tars"];
  for (const interval of [2, 4, 6]) {
    for (const id of operationIds) sample(id, { line: pair, interval });
    for (const opening of ["bush", "tree"]) sample("blackout", { opening, support: ["explosive"], interval });
    sample("crossfire", { support: ["rail", "precision"], interval });
    sample("crossfire", { line: ["astro", "zeus"], support: ["nova"], interval });
    sample("containment", { support: ["zeus", "wall"], interval });
    sample("containment", { support: ["explosive", "wall", "fortify"], interval });
  }
  for (const opening of [undefined, "bush", "tree"]) {
    for (const call of ["all", "final"]) sample("blackout", { opening, call, support: ["explosive"] });
  }
  sample("blackout", { support: ["explosive"] });
  sample("blackout", { support: ["explosive"], continueShopping: true });
  sample("blackout", { opening: "bush", support: ["wall", "fortify"], continueShopping: true });
  for (const call of ["all", "final"]) sample("crossfire", { line: pair, call });
  for (const forward of [1, 2]) sample("crossfire", { line: pair, forward });
  for (const line of [["astro", "falcon"], ["startrell", "tars"], ["astro", "zeus"], ["tars", "tars"]])
    sample("crossfire", { line });
  for (const support of [[], ["rapid"], ["rail"], ["rail", "rapid"], ["suppressor", "precision"], ["explosive"]])
    sample("crossfire", { support });
  sample("crossfire", { line: ["astro", "zeus"], support: ["lance"] });
  for (const field of [4, 14, 24]) {
    sample("crossfire", { support: ["rail", "rapid"], field });
    sample("containment", { support: ["explosive"], field });
  }
  for (const unit of ["explosive", "zeus", "startrell", "falcon", "tars"]) sample("containment", { support: [unit] });
  for (const support of [["explosive", "wall"], ["explosive", "wall", "reactive"], ["zeus", "zeus"]])
    sample("containment", { support });
  for (const rescue of ["withdraw", "replace"]) for (const unit of ["explosive", "zeus"])
    sample("containment", { support: [unit], rescue });

  for (const opening of ["astro", "startrell", "explosive", "tars"])
    sample("canyon-escalation", { mode: "normal", line: [opening, "tars"] });
  // Compare specializations in the heavy lanes. Stress the cutoff with a late upgrade.
  for (const support of [["suppressor"], ["rail"], ["precision"], ["rapid"], ["zeus", "lance"], ["zeus", "nova"]])
    sample("containment", { support });
  sample("blackout", { opening: "bush", support: ["wall", "fortify"], call: "all", continueShopping: true });
  const summary = results.map(({ id, plan, authored, alternate }) => {
    const runs = [authored, ...alternate];
    return {
      id, plan: JSON.stringify(plan), standardWin: authored.win, standardMastery: authored.earned,
      wins: runs.filter(r => r.win).length, held: runs.filter(r => r.intact).length,
      mastery: runs.filter(r => r.earned).length,
    };
  });
  const campaign = summary.slice(0, campaignCount);
  const control = summary.slice(campaignCount).filter(r => !operationIds.includes(r.id));
  if (process.argv.includes("--json")) console.log(JSON.stringify(results));
  else {
    if (historical) console.log("1.5 control · mastery columns show hypothetical eligibility only");
    console.log("Campaign and challenges · all shields held",
      campaign.reduce((n, r) => n + r.held, 0), "/", campaign.length * 30);
    console.table(control);
    console.table(summary.filter(r => operationIds.includes(r.id)));
  }
  for (const op of operationIds) {
    const victories = results.filter(r => r.id === op && r.authored.earned);
    const routes = victories.map(({ plan }) => JSON.stringify([plan.line, plan.opening, plan.support]));
    assert(new Set(routes).size >= 2, op + " needs multiple mastery routes");
  }
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
