// Play each operation through the same command surface as the UI. Run from web/.
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { execFileSync } = require("node:child_process");
const assert = require("node:assert/strict");
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "ava15-operations-"));
try {
  fs.cpSync("src/game", path.join(temp, "src/game"), { recursive: true });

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
    "--rootDir", path.join(temp, "src"),
    path.join(temp, "src/game/simulation.ts"),
  ]);
  const { Simulation } = require(temp + "/out/game/simulation.js");
  const { DEFAULT_SEED } = require(temp + "/out/game/missions.js");
  const { isBlocked } = require(temp + "/out/game/content.js");
  const { operationIds } = require(temp + "/out/game/operations.js");
  const plans = {
    baseline: ["astro","tars","astro"],
    splash: ["astro","zeus"],
    reserve: ["astro","tars"],
    growers: ["astro","tars"],
    combined: ["astro","tars"],
    piercing: ["astro","tars"],
    barriers: ["astro","tars"],
  };
  const rows = [];
  for (const op of operationIds) for (const [plan, lineup] of Object.entries(plans)) {
    let wins = 0, intact = 0;
    for (let seed = DEFAULT_SEED; seed < DEFAULT_SEED + 30; seed++) {
      const game = new Simulation(seed);
      assert(game.chooseOperation(op).ok);
      game.start();
      const occupied = (s,r,c) => isBlocked(s.map,r,c) || s.towers.some(t => t.row === r && t.col === c);
      let n = 0;
      const queue = [];
      for (let second = 1; second <= 240; second++) {
        game.advance(1);
        game.drainEvents();
        const s = game.snapshot();
        if (s.phase !== "playing") break;
        const time = second - game.waves[3].start;
        if (plan === "growers" && second === 1) assert(game.place("bush", 0, 0).ok);
        if (time === 4 && !["baseline","splash"].includes(plan))
          queue.push(...game.operationLanes(4));
        if (time === 8 && plan === "combined") queue.push(...game.operationLanes(4));
        if (time >= 7 && time < 30 && (plan === "barriers" || plan === "combined") && (s.map === "bridge" || game.environmentAction()?.targetCount >= 3) && game.environmentAction()?.available)
          game.activateEnvironment();
        if (second % 2) continue;
        const row = queue.length ? queue[0] - 1 : n % 6;
        const kind = queue.length ? (plan === "piercing" ? "tars" : plan === "barriers" || (plan === "combined" && time >= 8) ? "wall" : "explosive") : lineup[Math.floor(n / 6)];
        if (!kind) continue;
        const col = Array.from({length: 9}, (_,i) => i).find(c => !occupied(s,row,c));
        if (col !== undefined && game.place(kind,row,col).ok) {
          if (queue.length) queue.shift();
          else n++;
        }
      }
      const s = game.snapshot();
      assert(["won","lost"].includes(s.phase));
      wins += Number(s.phase === "won");
      intact += Number(s.integrity === 3);
    }
    rows.push({op,plan,wins,intact});
  }
  console.table(rows);
  for (const op of operationIds) {
    const outcomes = rows.filter(r => r.op === op);
    assert(outcomes.some(r => r.intact === 30), op + " needs a reliable answer");
    assert(outcomes.find(r => r.plan === "baseline").intact < 30);
  }
} finally {
  fs.rmSync(temp, {recursive: true, force: true});
}
