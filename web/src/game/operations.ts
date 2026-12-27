import type { EnemyKind, Wave } from "./content";
import { MISSIONS, type MissionId } from "./missions";

interface Operation {
  title: string;
  host: MissionId;
  briefing: string;
  tactics: string;
  commendation: string;
  waves: readonly Wave[];
}

// Keep both columns in time order, then screen the other four shuffled lanes.
function columns(start: number, title: string, gap: number, group: EnemyKind[], briefing: string): Wave {
  const arrivals = group.flatMap((kind, i) =>
    [0, 1].map(laneSlot => ({ kind, laneSlot, offset: i * gap + laneSlot * 0.25 })));
  for (let laneSlot = 2; laneSlot < 6; laneSlot++)
    arrivals.push({ kind: "sprinter", laneSlot, offset: group.length * gap + (laneSlot - 2) * 1.2 });
  return {
    start, title, briefing,
    enemies: arrivals.map(a => a.kind),
    entries: arrivals.map(({ laneSlot, offset }) => ({ laneSlot, offset })),
  };
}

export const OPERATIONS = {
  crossfire: {
    title: "Crossfire", host: "bridge-under-siege", commendation: "Bridge sentinel",
    briefing: "Break two compact columns, then face a wider formation in two highlighted lanes.",
    tactics: "Splash hits tight groups. Save credits for piercing fire and use the bridge field to delay the spread attack.",
    waves: [
      ...MISSIONS["bridge-under-siege"].waves.slice(0, 2),
      columns(80, "Close ranks", 0.9, ["manhunter","tank","tank","manhunter"],
        "Compact pairs. Moon Zeus can splash multiple targets."),
      columns(125, "Open ranks", 1.8, ["manhunter","tank","tank","tank","tank","tank","manhunter"],
        "Spread columns. Reinforce both lanes with Augie or Astro Joe X."),
    ],
  },
  blackout: {
    title: "Blackout", host: "canyon-escalation", commendation: "Solar reserve",
    briefing: "Supply runs for 15 seconds, then cuts out for 25. The cycle repeats throughout the defense.",
    tactics: "Plant early. Growers, bounties and early calls still pay in the dark. Save for the armored rush.",
    waves: [
      ...MISSIONS["canyon-escalation"].waves.slice(0, 3),
      columns(94, "Night shift", 1.2, ["tank","manhunter","tank","tank","gargantua"],
        "Two heavy lanes. Reserve piercing fire before the next outage."),
    ],
  },
  containment: {
    title: "Containment", host: "heart-of-the-swarm", commendation: "Swarm warden",
    briefing: "Hold two breach lanes against repeated armored assaults and a pair of Gargantuas.",
    tactics: "Place Asteroids beyond your gunners. Pulse acid as the columns cross and keep clear of the third-hit slam.",
    waves: [
      ...MISSIONS["heart-of-the-swarm"].waves.slice(0, 2),
      columns(88, "First breach", 1, ["tank","sprinter","tank","manhunter","sprinter"],
        "Stall the rush with barriers and watch the acid target count."),
      columns(134, "Double breach", 1, ["tank","tank","manhunter","tank","tank","gargantua","manhunter","sprinter"],
        "Twin bosses. Reinforce both columns before the slam."),
    ],
  },
} as const satisfies Record<string, Operation>;

export type OperationId = keyof typeof OPERATIONS;
export const operationIds = (Object.keys(OPERATIONS) as OperationId[]).sort(
  (a, b) => MISSIONS[OPERATIONS[a].host].order - MISSIONS[OPERATIONS[b].host].order,
);

// The last delivery at second 15 settles before the outage begins.
export function blackoutSupply(elapsed: number) {
  const cycle = Math.floor(elapsed) % 40;
  const offline = cycle >= 15;
  return {
    offline,
    deliveryDue: cycle > 0 && cycle <= 15 && cycle % 5 === 0,
    untilOutage: 15 - cycle,
    nextDelivery: offline ? 45 - cycle : 5 - cycle % 5,
  };
}
