// Sécurité anti-blocage YouTube : coupe-circuit au premier signe de limitation,
// puis période de refroidissement enregistrée (survit aux redémarrages).

export interface BlockState {
  blockedUntil?: string;
  reason?: string;
}

/** Durée de refroidissement après un 429 : un blocage dure souvent plusieurs heures. */
export const COOLDOWN_HOURS = 6;

export function isBlocked(stderr: string): boolean {
  return /HTTP Error 429|Too Many Requests|Sign in to confirm you.re not a bot/i.test(stderr);
}

export function blockedUntil(now: Date, hours = COOLDOWN_HOURS): string {
  return new Date(now.getTime() + hours * 3600_000).toISOString();
}

export function cooldownRemainingMs(state: BlockState, now: Date): number {
  if (!state.blockedUntil) return 0;
  return Math.max(0, new Date(state.blockedUntil).getTime() - now.getTime());
}

/** Pause aléatoire entre deux vidéos, en millisecondes. */
export function pauseMs(minSec: number, maxSec: number, rand: () => number = Math.random): number {
  return Math.round((minSec + (maxSec - minSec) * rand()) * 1000);
}
