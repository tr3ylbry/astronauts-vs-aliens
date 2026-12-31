import { medalLimit, type mastery } from "./mastery";
import { operationMastery } from "./game/operation-mastery";
import type { Simulation, Snapshot } from "./game/simulation";

/** One secondary strip. Liquid credits belong to the HUD, never to the medal meter. */
export function updateObjective(
  panel: HTMLElement, game: Simulation, state: Snapshot,
  normal: boolean, medal: ReturnType<typeof mastery>,
) {
  const honor = operationMastery(game, state);
  const seed = game.formationSeed;
  panel.hidden = !normal && !honor && seed === undefined;
  if (panel.hidden) return;
  const cap = normal ? medalLimit(state.mission) : 0;
  const lanes = honor && state.wave ? game.operationLanes(state.wave) : [];
  const name = honor?.name ?? (normal ? medal.name : "Practice");
  const text = honor ? [
    honor.progress, honor.eligible ? "Hold all shields" : "Mastery missed · victory still counts",
    lanes.length ? "Wave " + state.wave + " heavy lanes " + lanes.join(" & ") : "",
  ].filter(Boolean).join(" · ") : normal ? medal.detail : "Seed " + seed + " · Progress off";
  const missed = honor ? !honor.eligible : cap > 0 && (state.economy.spent > cap || state.integrity < 3);
  const signature = [name, text, missed].join("/");
  if (panel.dataset.signature === signature) return;
  panel.dataset.signature = signature;
  panel.classList.toggle("missed", missed);
  const heading = document.createElement("strong");
  heading.textContent = (honor || normal ? "Mastery · " : "") + name;
  panel.replaceChildren(heading, " · " + text);
  if (cap) {
    const meter = document.createElement("meter");
    meter.max = cap;
    meter.value = Math.min(state.economy.spent, cap);
    meter.setAttribute("aria-label", "Cumulative mastery spending");
    meter.setAttribute("aria-valuetext", state.economy.spent + " spent of " + cap + " credits");
    panel.append(meter);
  }
}
