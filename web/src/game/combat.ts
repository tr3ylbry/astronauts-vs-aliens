// Shared geometry, unchanged from the original browser simulation.
export const AIM_OFFSET = 0.2;
export const MUZZLE_OFFSET = 0.85;
export const HIT_RADIUS = 0.35;

export function canAimForward(col: number, enemyX: number): boolean {
  return enemyX > col + AIM_OFFSET;
}

/** A fresh right-moving projectile cannot hit behind its starting tolerance. */
export function canReachForward(col: number, enemyX: number): boolean {
  return (
    canAimForward(col, enemyX) && enemyX >= col + MUZZLE_OFFSET - HIT_RADIUS
  );
}

interface Target {
  row: number;
  x: number;
  health: number;
}

/** First living unit behind the point of impact. Equal positions retain spawn order. */
export function railTarget<T extends Target>(enemies: readonly T[], primary: T): T | undefined {
  let next: T | undefined;
  for (const enemy of enemies) {
    if (enemy === primary || enemy.health <= 0 || enemy.row !== primary.row || enemy.x < primary.x) continue;
    if (!next || enemy.x < next.x) next = enemy;
  }
  return next;
}

export function withinSplash(enemy: Target, primary: Target, radius: number): boolean {
  return enemy !== primary && enemy.health > 0 && enemy.row === primary.row &&
    Math.abs(enemy.x - primary.x) <= radius;
}
