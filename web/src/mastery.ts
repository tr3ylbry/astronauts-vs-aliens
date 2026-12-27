import type { MissionId } from "./game/missions";
import { CAMPAIGN_ORDER } from "./game/missions";
import type { Snapshot } from "./game/simulation";

export const objectives = {
  "first-contact": { name: "Light Footprint", goal: "Hold all shields and spend at most 850 credits." },
  "canyon-escalation": { name: "Set the Pace", goal: "Call at least two waves early and win." },
  "broken-ground": {
    name: "Small Crew",
    goal: "Win with at most 11 deployments. Salvage still counts.",
  },
  "bridge-under-siege": {
    name: "Traffic Control",
    goal: "Slow four moving aliens at once and hold all shields.",
  },
  "into-the-nest": {
    name: "Leave No One Behind",
    goal: "Win without losing a defender to enemy attacks.",
  },
  "heart-of-the-swarm": {
    name: "Surgical Defense",
    goal: "Hold all shields and spend at most 1,030 credits.",
  },
} as const;

export function medalLimit(id: MissionId) {
  return id === "first-contact" ? 850 : id === "heart-of-the-swarm" ? 1030 : 0;
}

export function mastery(state: Snapshot, bridgePeak: number) {
  const { mission, integrity, economy, earlyLaunches } = state;
  const intact = integrity === 3;
  const status = (met: boolean, detail: string) => ({
    earned: met && state.phase === "won",
    detail,
    name: objectives[mission].name,
  });
  switch (mission) {
    case "first-contact":
    case "heart-of-the-swarm": {
      const left = medalLimit(mission) - economy.spent;
      return status(
        intact && left >= 0,
        (left < 0 ? -left + " over budget" : left + " budget left") + " · " + integrity + "/3 shields",
      );
    }
    case "canyon-escalation":
      return status(earlyLaunches >= 2, earlyLaunches + " early calls · need 2");
    case "broken-ground":
      return status(economy.purchases <= 11, economy.purchases + " deployed · max 11");
    case "bridge-under-siege":
      return status(
        bridgePeak >= 4 && intact,
        "Peak slow " + bridgePeak + " · need 4 · " + integrity + "/3 shields",
      );
    case "into-the-nest":
      return status(economy.losses === 0, economy.losses + " crew lost · aim for 0");
  }
}

export function parseSeed(raw: string): number | null {
  return /^\d{1,10}$/.test(raw) && Number(raw) <= 0xffffffff ? Number(raw) : null;
}

type Best = { spent: number; losses: number; seconds: number; medal: boolean };
type Records = Partial<Record<MissionId, Best>>;
const key = "ava-mastery-v1";
function decode(raw: string | null): Records {
  const records: Records = {};
  if (!raw) return records;
  const data: unknown = JSON.parse(raw);
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Invalid records");
  for (const id of CAMPAIGN_ORDER) {
    if (!Object.hasOwn(data, id)) continue;
    const row = (data as Records)[id];
    if (
      row &&
      [row.spent, row.losses].every((n) => Number.isSafeInteger(n) && n >= 0) &&
      Number.isFinite(row.seconds) &&
      row.seconds > 0 &&
      typeof row.medal === "boolean"
    )
      records[id] = { spent: row.spent, losses: row.losses, seconds: row.seconds, medal: row.medal };
  }
  return records;
}

function combine(a: Best | undefined, b: Best): Best {
  return a
    ? {
        spent: Math.min(a.spent, b.spent),
        losses: Math.min(a.losses, b.losses),
        seconds: Math.min(a.seconds, b.seconds),
        medal: a.medal || b.medal,
      }
    : b;
}

/** Personal bests are independent minima across standard Normal wins. */
export class CampaignRecords {
  private records: Records = {};
  warning = "";
  private readonly unavailable =
    "Mastery records are available only in this tab. Check browser storage.";
  constructor() {
    try {
      this.records = decode(localStorage.getItem(key));
    } catch {
      this.warning = this.unavailable;
    }
  }
  best(id: MissionId) {
    return this.records[id];
  }
  record(state: Snapshot, bridgePeak: number) {
    if (state.phase !== "won") return;
    const id = state.mission;
    const result = {
      spent: state.economy.spent,
      losses: state.economy.losses,
      seconds: state.elapsed,
      medal: mastery(state, bridgePeak).earned,
    };
    this.records[id] = combine(this.records[id], result);
    try {
      const saved = decode(localStorage.getItem(key));
      for (const mission of CAMPAIGN_ORDER) {
        const row = saved[mission];
        if (row) this.records[mission] = combine(this.records[mission], row);
      }
      localStorage.setItem(key, JSON.stringify(this.records));
      this.warning = "";
    } catch {
      this.warning = this.unavailable;
    }
  }
  reset() {
    this.records = {};
    try {
      localStorage.removeItem(key);
      this.warning = "";
    } catch {
      this.warning = "Mastery reset applies only in this tab.";
    }
  }
}
