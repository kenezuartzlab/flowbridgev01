import type { RoundView } from './mainnetClaimRounds';
/** Opt-in in-app notices only; never email, transact, or infer a claim from Points. */
export function claimWindowReminders(rounds: RoundView[], nowSec: number, optedIn: boolean) {
  if (!optedIn) return [];
  return rounds.flatMap(r => {
    if (r.status !== 'CLAIMABLE' || !r.preparation?.claimable || r.claimEnd == null || r.claimStart == null || nowSec < r.claimStart || nowSec > r.claimEnd) return [];
    const remaining = r.claimEnd - nowSec;
    const threshold = remaining <= 48 * 3600 ? '48h' : remaining <= 7 * 86400 ? '7d' : null;
    return threshold ? [{ id: `claim-window:${r.epochId}:${threshold}`, epochId: r.epochId, claimEnd: r.claimEnd, threshold }] : [];
  });
}