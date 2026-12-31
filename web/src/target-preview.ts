import { canReachForward, railTarget, withinSplash } from "./game/combat";
import { ENEMIES, TOWERS, type TowerKind } from "./game/content";
import type { Enemy, Snapshot, Tower } from "./game/simulation";
import { upgradeFor, type UpgradeId } from "./game/upgrades";

/** Current geometry only. Nothing advances while inspecting a possible shot. */
export function targetPreview(
  enemies: readonly Enemy[],
  row: number,
  col: number,
  kind: TowerKind,
  path?: UpgradeId,
) {
  const base = TOWERS[kind];
  const upgrade = path && upgradeFor(kind, path);
  const radius = upgrade && "radius" in upgrade ? upgrade.radius : base.splashRadius;
  const pierce = upgrade?.armorPierce ?? base.armorPierce;
  let primary: Enemy | undefined;
  let passed = 0;
  if (base.damage) {
    for (const enemy of enemies) {
      if (enemy.row !== row || enemy.health <= 0) continue;
      if (!canReachForward(col, enemy.x)) passed++;
      else if (!primary || enemy.x < primary.x) primary = enemy;
    }
  }
  const secondary = primary && upgrade?.id === "rail" ? railTarget(enemies, primary) : undefined;
  const splash = primary && radius ? enemies.filter(e => withinSplash(e, primary, radius)) : [];
  return { primary, passed, secondary, splash, radius, pierce };
}

export function estimateText(preview: ReturnType<typeof targetPreview>) {
  const { primary, secondary, splash, passed } = preview;
  if (!primary) return passed ? "Past the firing line" : "No target in range";
  const name = ENEMIES[primary.kind].name;
  const extra = secondary ? " + 1 behind" : splash.length ? " + " + splash.length + " splash" : "";
  return "Est. " + name + extra + (passed ? " · " + passed + " past" : "");
}

/** Keep both comparisons available on touch, including before the upgrade is affordable. */
export function updateUpgradePreviews(box: HTMLElement, state: Snapshot, tower: Tower) {
  if (!TOWERS[tower.kind].damage) return;
  for (const button of box.querySelectorAll<HTMLButtonElement>("button[data-upgrade]")) {
    const path = button.dataset.upgrade as UpgradeId;
    const text = estimateText(targetPreview(state.enemies, tower.row, tower.col, tower.kind, path));
    let line = button.querySelector<HTMLElement>(".target-estimate");
    if (!line) {
      line = document.createElement("span");
      line.className = "target-estimate";
      line.dataset.impact = button.getAttribute("aria-description") ?? "";
      button.append(line);
    }
    if (line.textContent !== text) {
      line.textContent = text;
      button.setAttribute("aria-description", [line.dataset.impact, text].filter(Boolean).join(". "));
    }
  }
}

/** Event delegation survives replacement of the two buttons. No layout reads on frame updates. */
export function installUpgradePreview(box: HTMLElement) {
  let hover: HTMLButtonElement | null = null;
  const buttonFor = (target: EventTarget | null) =>
    target instanceof Element ? target.closest<HTMLButtonElement>("button[data-upgrade]") : null;
  box.addEventListener("pointerover", event => {
    if (event.pointerType === "mouse") hover = buttonFor(event.target);
  });
  box.addEventListener("pointerleave", () => { hover = null; });
  return () => {
    const button = hover?.isConnected ? hover : buttonFor(document.activeElement);
    return button?.dataset.upgrade as UpgradeId | undefined;
  };
}
