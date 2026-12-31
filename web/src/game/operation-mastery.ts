import type { OperationId } from "./operations";
import type { Simulation, Snapshot } from "./simulation";

export const distinctions = {
  blackout: {
    name: "Night Watch",
    goal: "Finish buying and upgrading before wave 4. Salvage remains safe.",
  },
  crossfire: {
    name: "Elite Twelve",
    goal: "Use at most 12 deployments, including replacements. Upgrades and field tools do not count.",
  },
  containment: {
    name: "Guard Detail",
    goal: "Lose no firing defenders to attacks or slams. Barriers, growers and salvage are exempt.",
  },
} as const satisfies Record<OperationId, {name: string; goal: string}>;

/** Read-only. Wave number changes on the first spawn, including after a call. */
export function operationMastery(game: Simulation, state: Snapshot = game.snapshot()) {
  const id = game.operation;
  if (!id || game.formationSeed !== undefined || game.difficulty !== "normal") return null;
  const countdown = state.nextWave?.number === 4 ? state.nextWaveIn : null;
  let failed: boolean;
  let progress: string;
  switch (id) {
    case "crossfire":
      failed = state.economy.purchases > 12;
      progress = state.economy.purchases + "/12 deployed";
      break;
    case "containment":
      failed = game.armedLosses > 0;
      progress = game.armedLosses + (game.armedLosses === 1 ? " gunner lost" : " gunners lost");
      break;
    case "blackout":
      failed = game.latePurchases > 0;
      progress = countdown === null ? "Buy and upgrade before wave 4" : "Buy and upgrade within " + countdown + "s";
      if (state.wave === 4)
        progress = failed ? game.latePurchases + " late orders" : "Cutoff reached · do not buy or upgrade";
      break;
  }
  const eligible = !failed && state.integrity === 3 && state.phase !== "lost";
  return {
    ...distinctions[id], eligible, earned: eligible && state.phase === "won",
    progress, failed,
  };
}
