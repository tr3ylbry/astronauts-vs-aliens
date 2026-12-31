import { ENEMIES, ROWS, TOWERS, type TowerKind } from "./content";
import type { Enemy, Projectile, Tower } from "./simulation";
import type { UpgradeId } from "./upgrades";

interface UpgradePerformance {
  id: UpgradeId;
  purchased: number;
  damage: number;
  plated: number;
  splashHits: number;
  railHits: number;
  absorbed: number;
}

function laneCounters() {
  return {
    arrivals: 0, peak: 0, kills: 0, breaches: 0, deployed: 0, lost: 0,
    damage: 0, plated: 0, absorbed: 0, acidDamage: 0, firstArmed: null as number | null,
  };
}

export interface FirstBreach {
  row: number;
  threat: Enemy["kind"];
  elapsed: number;
  defense: "never" | "destroyed" | "salvaged" | "past";
  piercing: boolean;
  shelteredHit: boolean;
  simultaneous: number;
}

/** Attempt-local counters. Keep the facts at the first breach even if the lane is rebuilt. */
export class CombatHistory {
  readonly lanes = Array.from({ length: ROWS }, laneCounters);
  armedLosses = 0;
  private lastExit: ("destroyed" | "salvaged" | undefined)[] = [];
  private protectedTargets = new WeakSet<Enemy>();
  private first: FirstBreach | null = null;
  private upgrades = new Map<UpgradeId, UpgradePerformance>();
  private splashHits = 0;
  private railHits = 0;
  private overkill = 0;

  arrive(row: number, simultaneous: number) {
    const lane = this.lanes[row];
    lane.arrivals++;
    lane.peak = Math.max(lane.peak, simultaneous);
  }

  deploy(row: number, kind: TowerKind, elapsed: number) {
    const lane = this.lanes[row];
    lane.deployed++;
    if (TOWERS[kind].damage > 0) lane.firstArmed ??= elapsed;
  }

  departure(tower: Tower, cause: "destroyed" | "salvaged") {
    if (cause === "destroyed") this.lanes[tower.row].lost++;
    if (!TOWERS[tower.kind].damage) return;
    this.lastExit[tower.row] = cause;
    if (cause === "destroyed") this.armedLosses++;
  }

  breach(enemy: Enemy, elapsed: number, towers: Tower[], enemies: Enemy[], piercing: boolean) {
    const row = enemy.row;
    this.lanes[row].breaches++;
    if (this.first) return;
    const guns = towers.some(t => t.row === row && t.health > 0 && TOWERS[t.kind].damage > 0);
    this.first = {
      row, elapsed, threat: enemy.kind, piercing,
      defense: guns ? "past" : this.lastExit[row] ?? "never",
      shelteredHit: this.protectedTargets.has(enemy),
      simultaneous: enemies.filter(e => e.row === row && e.health > 0).length,
    };
  }

  upgrade(id: UpgradeId) {
    const stats = this.upgrades.get(id);
    if (stats) stats.purchased++;
    else this.upgrades.set(id, {
      id, purchased: 1, damage: 0, plated: 0, splashHits: 0, railHits: 0, absorbed: 0,
    });
  }

  absorb(tower: Tower, damage: number) {
    this.lanes[tower.row].absorbed += damage;
    const upgrade = tower.upgrade && this.upgrades.get(tower.upgrade);
    if (upgrade) upgrade.absorbed += damage;
  }

  hit(enemy: Enemy, shot: Projectile, effective: number, excess: number, sheltered: boolean,
      impact: "direct" | "rail" | "splash") {
    const lane = this.lanes[enemy.row];
    const plated = ENEMIES[enemy.kind].armor > 0;
    lane.damage += effective;
    if (plated) lane.plated += effective;
    if (sheltered) this.protectedTargets.add(enemy);
    this.overkill += excess;
    if (impact === "rail") this.railHits++;
    if (impact === "splash") this.splashHits++;
    // The shot retains its launch-time specialization even after salvage.
    const upgrade = shot.upgrade && this.upgrades.get(shot.upgrade);
    if (upgrade) {
      upgrade.damage += effective;
      if (plated) upgrade.plated += effective;
      if (impact === "rail") upgrade.railHits++;
      if (impact === "splash") upgrade.splashHits++;
    }
  }

  report() {
    return {
      lanes: this.lanes.map(row => ({ ...row })),
      first: this.first && { ...this.first },
      armedLosses: this.armedLosses,
      splashHits: this.splashHits,
      railHits: this.railHits,
      overkill: this.overkill,
      upgrades: Array.from(this.upgrades.values(), row => ({ ...row })),
    };
  }
}
