// Play each objective through the same command surface as the UI. Run from web/.
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { execFileSync } = require("node:child_process");
const assert = require("node:assert/strict");
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "ava14-mastery-"));
try {
  fs.cpSync("src/game", path.join(temp, "src/game"), { recursive: true });
  fs.copyFileSync("src/mastery.ts", path.join(temp, "src/mastery.ts"));
  execFileSync(process.execPath, [
    "node_modules/typescript/bin/tsc",
    "--ignoreConfig",
    "--module",
    "node16",
    "--target",
    "es2022",
    "--strict",
    "--skipLibCheck",
    "--outDir",
    path.join(temp, "out"),
    path.join(temp, "src/mastery.ts"),
  ]);
  const { Simulation } = require(temp + "/out/game/simulation.js");
  const { MISSIONS, DEFAULT_SEED } = require(temp + "/out/game/missions.js");
  const { isBlocked } = require(temp + "/out/game/content.js");
  const { mastery } = require(temp + "/out/mastery.js");

  function trial(mission, seed, plan) {
    const game = new Simulation(seed);
    assert(game.chooseMission(mission.id).ok);
    game.start();
    const cols = Array.from({ length: 6 }, (_, row) =>
      Array.from({ length: 9 }, (_, c) => c).filter((c) => !isBlocked(mission.environment, row, c)),
    );
    const limit = plan === "small" ? 11 : plan === "blanket" ? 18 : 12;
    let count = 0,
      responded = false,
      pulse = false;
    for (let second = 1; second <= 240; second++) {
      game.advance(1);
      game.drainEvents();
      const s = game.snapshot();
      if (s.phase !== "playing") {
        const result = mastery(s, game.supportReport().bridgePeak);
        return { win: s.phase === "won", medal: result.earned, spent: s.economy.spent };
      }
      if (second % 2 === 0 && count < limit) {
        const row = count % 6,
          rank = Math.floor(count / 6);
        const kind = rank === 1 ? (plan === "shells" ? "explosive" : "tars") : "astro";
        if (game.place(kind, row, cols[row][rank]).ok) count++;
      }
      if (plan === "calls" && s.wave >= 2 && s.nextWave?.canLaunch) assert(game.launchNextWave().ok);
      if (plan === "field" && !responded && game.environmentAction().targetCount >= 4)
        responded = game.activateEnvironment().ok;
      if (s.wave !== 4 || !["pair", "cadence", "barriers"].includes(plan)) continue;
      const bosses = s.enemies.filter((e) => e.kind === "gargantua");
      if (!responded && bosses.length === 2) {
        for (const { row } of bosses) {
          if (plan === "cadence") assert(game.upgrade(row, cols[row][0], "rapid").ok);
          else assert(game.place(plan === "pair" ? "astro" : "wall", row, cols[row][2]).ok);
        }
        responded = true;
      }
      if (
        plan === "barriers" &&
        !pulse &&
        bosses.some((e) => isBlocked("nest", e.row, Math.floor(e.x)))
      )
        pulse = game.activateEnvironment().ok;
    }
    throw new Error("No outcome");
  }
  const plans = {
    "first-contact": ["shells"],
    "canyon-escalation": ["calls"],
    "broken-ground": ["small"],
    "bridge-under-siege": ["field"],
    "into-the-nest": ["hold"],
    "heart-of-the-swarm": ["pair", "cadence", "barriers", "blanket"],
  };
  const rows = [];
  for (const [id, strategies] of Object.entries(plans)) {
    for (const plan of strategies) {
      const runs = Array.from({ length: 30 }, (_, i) => trial(MISSIONS[id], DEFAULT_SEED + i, plan));
      assert.equal(runs[0].medal, plan !== "blanket", id + " " + plan);
      rows.push({
        id,
        plan,
        defaultSpend: runs[0].spent,
        wins: runs.filter((r) => r.win).length,
        medals: runs.filter((r) => r.medal).length,
      });
    }
  }
  console.table(rows);
} finally {
  fs.rmSync(temp, { force: true, recursive: true });
}
