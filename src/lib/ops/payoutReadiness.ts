/**
 * Payout Readiness & Next Action (pure, presentation only).
 * Never authorizes funding, approval, signing or publication; server gates stay authoritative.
 * Unknown inputs are reported as null (UNKNOWN), never as 0.
 */
export interface ChainEpoch { id: number; allocation: number; claimed: number; claimStart: number; claimEnd: number; cancelled: boolean; released: boolean }
export interface ReadinessChain { paused: boolean; publisherHasRole: boolean; nonceLatest: number; noncePending: number; epochs: ChainEpoch[] }
export interface ReadinessDb {
  fundedUnallocated: number; fundedUnallocatedWallets: number;
  proposed: { count: number; flow: number }; approved: { count: number; flow: number };
  confirmedUnlinked: { count: number; flow: number };
  preparedUnpublished: { epochId: number; flow: number; wallets: number } | null;
  unknownAttempts: number;
  unfundedByProgram: Record<string, number>; heldHistorical: number;
  autoApproval: { enabled: boolean; suspended: boolean; programs: string[] } | null;
  vaultV2Credited: number | null;
}
export type BlockerCode = 'UNKNOWN' | 'PUBLISH_ATTEMPT_UNKNOWN' | 'CONTRACT_PAUSED' | 'PUBLISHER_ROLE_MISSING' | 'PUBLISHER_NONCE_PENDING'
  | 'BATCH_AWAITING_PUBLISHER' | 'CONFIRMED_AWAITING_BATCH' | 'AWAITING_CONFIRMATION' | 'AWAITING_SECOND_APPROVER'
  | 'EXPIRED_UNCLAIMED_ROUND' | 'READY_TO_PROPOSE' | 'FUNDING_NOT_VERIFIED' | 'NONE';
export interface Stage { id: string; label: string; flow: number | null; note?: string }
export interface Readiness { stages: Stage[]; blocker: { code: BlockerCode; message: string }; nextAction: { label: string; who: string }; automation: string }

const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

export function payoutReadiness(chain: ReadinessChain | null, db: ReadinessDb | null, nowSec: number): Readiness {
  const live = (chain?.epochs ?? []).filter(e => !e.cancelled && !e.released);
  const open = live.filter(e => nowSec >= e.claimStart && nowSec <= e.claimEnd);
  const waiting = live.filter(e => nowSec < e.claimStart);
  const expired = live.filter(e => nowSec > e.claimEnd && e.claimed < e.allocation);
  const c = (f: (e: ChainEpoch) => number, l: ChainEpoch[]) => chain ? l.reduce((a, e) => a + f(e), 0) : null;
  const unfunded = db ? sum(db.unfundedByProgram) : null;
  const stages: Stage[] = [
    { id: 'funded', label: 'Qualified funded, unallocated', flow: db?.fundedUnallocated ?? null, note: db ? `${db.fundedUnallocatedWallets} wallet(s)` : undefined },
    { id: 'pending', label: 'Pending approval', flow: db ? db.proposed.flow + db.approved.flow : null, note: db ? `${db.proposed.count} proposed · ${db.approved.count} approved, not confirmed` : undefined },
    { id: 'confirmed', label: 'Confirmed, awaiting batch', flow: db?.confirmedUnlinked.flow ?? null },
    { id: 'batch', label: 'Batch awaiting publisher', flow: db ? db.preparedUnpublished?.flow ?? 0 : null, note: db?.preparedUnpublished ? `round #${db.preparedUnpublished.epochId}` : undefined },
    { id: 'recovery', label: 'Pending broadcast recovery', flow: null, note: db ? `${db.unknownAttempts} attempt(s)` : 'UNKNOWN' },
    { id: 'waiting', label: 'Published, window not open', flow: c(e => e.allocation - e.claimed, waiting) },
    { id: 'claimable', label: 'Claimable now', flow: c(e => e.allocation - e.claimed, open) },
    { id: 'expired', label: 'Expired unclaimed (still reserved)', flow: c(e => e.allocation - e.claimed, expired), note: expired.length ? `round(s) #${expired.map(e => e.id).join(', #')}` : undefined },
    { id: 'claimed', label: 'Claimed (V1 rounds)', flow: c(e => e.claimed, chain?.epochs ?? []) },
    { id: 'v2', label: 'Credited to Vault V2', flow: db?.vaultV2Credited ?? null },
    { id: 'unfunded', label: 'Earned, unfunded', flow: unfunded, note: db ? Object.entries(db.unfundedByProgram).filter(([, v]) => v > 0).map(([k, v]) => `${k} ${v.toLocaleString()}`).join(' · ') || undefined : undefined },
    { id: 'held', label: 'Held historical (restricted)', flow: db?.heldHistorical ?? null },
  ];
  const automation = !db?.autoApproval ? 'Automatic approval UNKNOWN'
    : !db.autoApproval.enabled ? 'Automatic approval OFF'
    : db.autoApproval.suspended ? 'Automatic approval SUSPENDED'
    : db.autoApproval.programs.length === 0 ? 'Automatic approval ON · no programs enabled (approves nothing)'
    : `Automatic approval ON · ${db.autoApproval.programs.join(', ')}`;
  const r = (code: BlockerCode, message: string, label: string, who: string): Readiness => ({ stages, blocker: { code, message }, nextAction: { label, who }, automation });
  if (!chain || !db) return r('UNKNOWN', `Live ${!chain ? 'chain' : 'database'} state could not be read. Counts are UNKNOWN.`, 'Re-check', 'Any operator');
  if (db.unknownAttempts > 0) return r('PUBLISH_ATTEMPT_UNKNOWN', `${db.unknownAttempts} publish attempt(s) have an unknown outcome. Never resend until recovery proves the result.`, 'Run publish recovery in Publish panel', 'Publisher');
  if (chain.paused) return r('CONTRACT_PAUSED', 'The payout contract is paused; claims and publication are halted.', 'Owner decides whether to unpause', 'Contract owner');
  if (!chain.publisherHasRole) return r('PUBLISHER_ROLE_MISSING', 'The bound publisher wallet does not hold PUBLISHER_ROLE on chain.', 'Owner grants or corrects role', 'Contract owner');
  if (chain.noncePending !== chain.nonceLatest) return r('PUBLISHER_NONCE_PENDING', `Publisher has ${chain.noncePending - chain.nonceLatest} pending transaction(s). Wait for them before signing.`, 'Wait and re-check', 'Publisher');
  if (db.preparedUnpublished) return r('BATCH_AWAITING_PUBLISHER', `Round #${db.preparedUnpublished.epochId} (${db.preparedUnpublished.flow.toLocaleString()} FLOW, ${db.preparedUnpublished.wallets} wallet(s)) is prepared and unsigned.`, 'Review and sign in Publish panel', 'Publisher wallet');
  if (db.confirmedUnlinked.count > 0) return r('CONFIRMED_AWAITING_BATCH', `${db.confirmedUnlinked.count} confirmed approval(s) (${db.confirmedUnlinked.flow.toLocaleString()} FLOW) have no prepared batch.`, 'Re-check to rebuild the batch', 'Any operator');
  if (db.approved.count > 0) return r('AWAITING_CONFIRMATION', `${db.approved.count} approved payout(s) (${db.approved.flow.toLocaleString()} FLOW) need hash-checked confirmation.`, 'Confirm in Approval Queue', 'Super admin');
  if (db.proposed.count > 0) return r('AWAITING_SECOND_APPROVER', `${db.proposed.count} proposal(s) (${db.proposed.flow.toLocaleString()} FLOW) need a different super admin to approve.`, 'Approve in Approval Queue', 'Different super admin');
  if (expired.length) { const e = expired[0]; return r('EXPIRED_UNCLAIMED_ROUND', `Round #${e.id} closed ${new Date(e.claimEnd * 1000).toISOString().slice(0, 10)} with ${(e.allocation - e.claimed).toLocaleString()} FLOW unclaimed and still reserved. Those users cannot claim it until it is released and reissued.`, `Authorize releaseExpiredEpoch(${e.id}), then reissue the same obligations`, 'Owner + budget manager'); }
  if (db.fundedUnallocated > 0) return r('READY_TO_PROPOSE', `${db.fundedUnallocated.toLocaleString()} funded FLOW across ${db.fundedUnallocatedWallets} wallet(s) can be proposed.`, 'Propose in Approval Queue', 'Any admin');
  if ((unfunded ?? 0) > 0) return r('FUNDING_NOT_VERIFIED', `${(unfunded ?? 0).toLocaleString()} earned Points are unfunded; they need a verified funded reservation before any payout.`, 'Review funding in Control Center', 'Super admin');
  return r('NONE', 'Nothing is waiting.', 'Re-check later', 'Any operator');
}
