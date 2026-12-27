import { TOWERS } from "./game/content";
import { canReachForward } from "./game/combat";
import { shelteredByManhunter } from "./game/alien-abilities";
import type { Snapshot, EnvironmentAction } from "./game/simulation";

export interface LaneAlert {
  row: number;
  label: string;
  code: "armor" | "open" | "escort" | "critical" | "slam" | "acid";
}

/** One actionable warning per lane. Only actual targets and the short forecast count. */
export function laneAlerts(
  state: Snapshot,
  field: EnvironmentAction | null,
  charging: (id: number) => boolean,
) {
  if (state.phase !== "playing") return [];
  const alerts = new Map<number, LaneAlert>();
  const add = (row: number, code: LaneAlert["code"], label: string) => {
    if (!alerts.has(row)) alerts.set(row, { row, code, label });
  };
  for (const enemy of state.enemies)
    if (enemy.kind === "gargantua" && charging(enemy.id))
      add(enemy.row, "slam", "Slam · adjacent lanes");
  for (const tower of state.towers)
    if (tower.health < TOWERS[tower.kind].health * 0.3)
      add(tower.row, "critical", TOWERS[tower.kind].name + " critical");
  const check = (row: number, x: number, tank: boolean) => {
    let armed = false;
    for (const tower of state.towers) {
      if (
        tower.row !== row ||
        tower.health <= 0 ||
        !TOWERS[tower.kind].damage ||
        !canReachForward(tower.col, x)
      )
        continue;
      armed = true;
      if (TOWERS[tower.kind].armorPierce) return;
    }
    if (!armed) add(row, "open", "Exposed · no firing line");
    else if (tank) add(row, "armor", "Tank · no plating counter");
  };
  for (const enemy of state.enemies) check(enemy.row, enemy.x, enemy.kind === "tank");
  for (const item of state.incoming) check(item.row, Infinity, item.kinds.includes("tank"));
  if (state.mission === "bridge-under-siege")
    for (const enemy of state.enemies)
      if (shelteredByManhunter(state.enemies, enemy))
        add(enemy.row, "escort", "Escort shielding active");
  if (state.mission === "heart-of-the-swarm" && field?.available && field.targetCount >= 2)
    add(-1, "acid", "Pulse ready · " + field.targetCount + " targets");
  return [...alerts.values()];
}
