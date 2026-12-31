import { ROWS, TOWERS } from "./game/content";
import { canReachForward } from "./game/combat";
import { shelteredByManhunter } from "./game/alien-abilities";
import type { Snapshot, EnvironmentAction } from "./game/simulation";

// Prefer immediate threats over forecasts. Break ties by lane, never spawn order.
const priority = ["slam", "open", "critical", "armor", "escort", "acid", "pressure"] as const;
export interface LaneAlert {
  row: number;
  label: string;
  code: typeof priority[number];
}

/** One actionable warning per lane. Only actual targets and the short forecast count. */
export function assessLanes(
  state: Snapshot,
  field: EnvironmentAction | null,
  charging: (id: number) => boolean,
): LaneAlert[] {
  const alerts = new Map<number, LaneAlert>();
  const add = (row: number, code: LaneAlert["code"], label: string) => {
    if (!alerts.has(row)) alerts.set(row, { row, code, label });
  };
  const enemies = state.enemies.filter(e => e.health > 0);
  for (const enemy of enemies)
    if (enemy.kind === "gargantua" && charging(enemy.id))
      add(enemy.row, "slam", "Slam · adjacent lanes");
  for (let row = 0; row < ROWS; row++) {
    const units = state.towers.filter(t => t.row === row && t.health > 0);
    const guns = units.filter(t => TOWERS[t.kind].damage);
    const hostiles = enemies.filter(e => e.row === row);
    const forecast = state.incoming.find(item => item.row === row);
    if (hostiles.length && !guns.length) add(row, "open", "Exposed · no firing line");
    if (hostiles.some(e => !guns.some(t => canReachForward(t.col, e.x))))
      add(row, "open", "Past the firing line");
    const critical = units.find(t => t.health < TOWERS[t.kind].health * 0.3);
    if (critical) add(row, "critical", TOWERS[critical.kind].name + " critical");
    const counters = guns.filter(t => TOWERS[t.kind].armorPierce);
    if (hostiles.some(e => e.kind === "tank" && !counters.some(t => canReachForward(t.col, e.x))))
      add(row, "armor", "Tank · no plating counter");
    if (state.mission === "bridge-under-siege" && hostiles.some(e => shelteredByManhunter(hostiles, e)))
      add(row, "escort", "Escort shielding active");
    if (forecast && !guns.length) add(row, "open", "Exposed · inbound");
    if (forecast?.kinds.includes("tank") && !counters.length)
      add(row, "armor", "Tank inbound · no plating counter");
    if (hostiles.length >= 3) add(row, "pressure", hostiles.length + " hostiles");
    else if (forecast && forecast.count >= 3) add(row, "pressure", forecast.count + " incoming");
  }
  if (state.mission === "heart-of-the-swarm" && field?.available && field.targetCount >= 2)
    add(-1, "acid", "Pulse ready · " + field.targetCount + " targets");
  return [...alerts.values()].sort((a, b) =>
    priority.indexOf(a.code) - priority.indexOf(b.code) || a.row - b.row);
}

export function laneAlerts(
  state: Snapshot,
  field: EnvironmentAction | null,
  charging: (id: number) => boolean,
) {
  return state.phase === "playing" ? assessLanes(state, field, charging) : [];
}
