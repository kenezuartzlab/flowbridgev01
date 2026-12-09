/**
 * Program-specific Vault V2 backing verification (pure). Decides which awards may be pinned by a
 * backing proposal, who may decide it, and the single next funding step per role. Display/pre-check
 * only: the service-only database functions and server role checks stay authoritative.
 */
export type FundingLane = 'VAULT_V2' | 'LEGACY_V1';
export const VAULT_BACKED_PROGRAMS: ReadonlySet<string> = new Set(['CORE_SWAP']);
export const MAX_BACKING_AWARDS = 2000;
export type BackingRole = 'super_admin' | 'internal_operator';

export interface BackingCandidateRow {
  id: string; points: number; chain_id: number | null; provenance_state: string | null; funding_state: string | null;
  reservation_id: string | null; policy_version: string | null; verified_usd: number | null; created_at: string;
  destination: string | null; allocated: boolean; walletBound: boolean; canonicalMismatch: boolean;
}
export type CandidateExclusion = 'NOT_VAULT_V2' | 'NOT_MAINNET' | 'NOT_VERIFIED' | 'NOT_UNFUNDED' | 'ALREADY_ALLOCATED' | 'BEFORE_CUTOVER' | 'POLICY' | 'AMOUNT_EVIDENCE' | 'WALLET' | 'EVIDENCE_MISMATCH';

/** Mirrors vault_v2_backing_eligible_ids: only BOT Mainnet 677, verified, unfunded, post-cutover Vault V2 awards. */
export function backingExclusion(r: BackingCandidateRow, cutoverAt: string | null): CandidateExclusion | null {
  if (r.destination !== 'VAULT_V2') return 'NOT_VAULT_V2';
  if (r.chain_id !== 677) return 'NOT_MAINNET';
  if (r.provenance_state !== 'VERIFIED') return 'NOT_VERIFIED';
  if (r.allocated) return 'ALREADY_ALLOCATED';
  if (r.funding_state !== 'UNFUNDED' || r.reservation_id) return 'NOT_UNFUNDED';
  if (!cutoverAt || !(Date.parse(r.created_at) > Date.parse(cutoverAt))) return 'BEFORE_CUTOVER';
  if (r.policy_version !== 'FLOW_POINTS_V2') return 'POLICY';
  if (!Number.isInteger(r.points) || r.points <= 0 || r.points > 1000 || r.verified_usd === null || !(r.verified_usd >= 5) || r.points > Math.floor(r.verified_usd)) return 'AMOUNT_EVIDENCE';
  if (!r.walletBound) return 'WALLET';
  if (r.canonicalMismatch) return 'EVIDENCE_MISMATCH';
  return null;
}

export interface BackingLike { status: string; proposedBy: string | null }
/** Any admin may propose; only a different, current Super Admin may approve or reject. */
export function backingDecision(b: BackingLike, actor: { userId: string; role: BackingRole }): { ok: true } | { ok: false; reason: string } {
  if (actor.role !== 'super_admin') return { ok: false, reason: 'Only a Super Admin can approve program backing.' };
  if (b.status !== 'PROPOSED') return { ok: false, reason: `Backing proposal is ${b.status}.` };
  if (b.proposedBy && b.proposedBy === actor.userId) return { ok: false, reason: 'The proposer cannot approve their own backing proposal.' };
  return { ok: true };
}

/**
 * Vault V2 lane capacity. Vault free FLOW is only usable after subtracting funded-but-uncredited awards and
 * awards other confirmed backings already pin. `need` must not already be included in pinnedUnfundedPoints.
 * Unreadable (null) vault state fails closed.
 */
export function vaultCapacityCheck(a: { need: number; programRemaining: number | null; freeVaultFlow: number | null; paused: boolean | null; uncreditedPoints: number | null; pinnedUnfundedPoints: number | null }) {
  const encumbered = a.uncreditedPoints === null || a.pinnedUnfundedPoints === null ? null : a.uncreditedPoints + a.pinnedUnfundedPoints;
  const unencumbered = a.freeVaultFlow === null || encumbered === null ? null : a.freeVaultFlow - encumbered;
  const checks = [
    { id: 'PROGRAM_CEILING', pass: a.programRemaining !== null && a.need + (a.pinnedUnfundedPoints ?? 0) <= a.programRemaining, detail: a.programRemaining === null ? 'Program inactive or unreadable' : `${a.need} needed, ${a.programRemaining - (a.pinnedUnfundedPoints ?? 0)} left in program` },
    { id: 'VAULT_NOT_PAUSED', pass: a.paused === false, detail: a.paused === null ? 'Vault V2 unreadable' : a.paused ? 'Vault V2 is paused' : 'Vault V2 active' },
    { id: 'VAULT_BACKING', pass: unencumbered !== null && a.need > 0 && a.need <= unencumbered, detail: unencumbered === null ? 'Vault V2 backing unreadable' : `${unencumbered} FLOW unencumbered in Vault V2` },
  ];
  return { ok: checks.every(c => c.pass), checks };
}

export type FundingStepKind = 'NOT_RELEASED' | 'UNKNOWN' | 'PROPOSE_BACKING' | 'APPROVE_BACKING' | 'CONFIRM_BACKING' | 'PROPOSE_FUNDING' | 'APPROVE_FUNDING' | 'CONFIRM_FUNDING' | 'PREPARE_BATCH' | 'NONE';
export interface FundingStep { kind: FundingStepKind; index: number; title: string; detail: string; actor: 'ANY_ADMIN' | 'SUPER_ADMIN' | 'OWNER' | 'NONE'; viewerCan: boolean; gate: string | null }
export const FUNDING_STEPS = ['Verify backing (propose)', 'Independent Super Admin approves', 'Super Admin confirms against live vault', 'Fund verified awards', 'Super Admin prepares one batch', 'Bound publisher signs once', 'Recipient claims on-chain'] as const;

type Tally = { rows: number; points: number };
type Open = { status: string; proposedByViewer: boolean } | null;
const n = (v: number) => v.toLocaleString('en-US');

/** Exactly one next action. Order: finish what is open before starting something new. */
export function coreSwapFundingStep(i: {
  released: boolean | null; program: string; viewerRole: BackingRole | null;
  candidates: Tally | null; pinnedUnfunded: Tally | null; fundedUncredited: Tally | null;
  openBacking: Open; openFunding: Open;
}): FundingStep {
  const sa = i.viewerRole === 'super_admin';
  const need = (ok: boolean, why: string) => (ok ? null : why);
  const independent = (o: NonNullable<Open>) => need(sa && !o.proposedByViewer, !sa ? 'Needs the Super Admin account with its bound wallet.' : 'You proposed this; a different Super Admin must approve.');
  const step = (kind: FundingStepKind, index: number, title: string, detail: string, actor: FundingStep['actor'], gate: string | null): FundingStep => ({ kind, index, title, detail, actor, viewerCan: gate === null && actor !== 'NONE' && actor !== 'OWNER', gate });
  if (i.released === false) return step('NOT_RELEASED', 0, 'Backing workflow not released yet', 'The reviewed database change for program backing has not been applied. Nothing can be funded until it is released.', 'OWNER', null);
  if (i.released === null || !i.candidates || !i.pinnedUnfunded || !i.fundedUncredited) return step('UNKNOWN', 0, 'Funding state unavailable', 'Refresh. Nothing is assumed funded, eligible or zero.', 'NONE', null);
  if (i.openFunding?.status === 'PROPOSED') return step('APPROVE_FUNDING', 3, 'Approve the funding snapshot', 'A different Super Admin approves the exact hash-pinned award set.', 'SUPER_ADMIN', independent(i.openFunding));
  if (i.openFunding?.status === 'APPROVED') return step('CONFIRM_FUNDING', 3, 'Confirm funding', 'Reserves each pinned award once after a fresh live Vault V2 backing read. No tokens move.', 'SUPER_ADMIN', need(sa, 'Needs the Super Admin account with its bound wallet.'));
  if (i.pinnedUnfunded.rows > 0) return step('PROPOSE_FUNDING', 3, `Fund ${n(i.pinnedUnfunded.rows)} verified awards (${n(i.pinnedUnfunded.points)} PTS)`, 'Creates the funding snapshot for the awards the confirmed backing pins. A Super Admin then approves and confirms.', 'ANY_ADMIN', need(i.viewerRole !== null, 'Sign in with an approved Ops account.'));
  if (i.openBacking?.status === 'PROPOSED') return step('APPROVE_BACKING', 1, `Approve ${i.program} backing`, 'A different Super Admin approves the exact program, amount, awards and Vault V2 destination.', 'SUPER_ADMIN', independent(i.openBacking));
  if (i.openBacking?.status === 'APPROVED') return step('CONFIRM_BACKING', 2, `Confirm ${i.program} backing`, 'Re-reads the live BOT Mainnet vault (code identity, pause, free FLOW, liabilities) and records the verified backing.', 'SUPER_ADMIN', need(sa, 'Needs the Super Admin account with its bound wallet.'));
  if (i.fundedUncredited.rows > 0) return step('PREPARE_BATCH', 4, `Prepare one batch from ${n(i.fundedUncredited.rows)} funded awards`, 'Use Prepare Batch below. The bound publisher then reviews and signs once.', 'SUPER_ADMIN', need(sa, 'Needs the Super Admin account with its bound wallet.'));
  if (i.candidates.rows > 0) return step('PROPOSE_BACKING', 0, `Verify ${i.program} backing for ${n(i.candidates.rows)} awards (${n(i.candidates.points)} PTS)`, 'Proposes backing for exactly these verified BOT Mainnet awards from the Vault V2 free balance. Nothing is funded or sent yet.', 'ANY_ADMIN', need(i.viewerRole !== null, 'Sign in with an approved Ops account.'));
  return step('NONE', 0, 'No verified unfunded Vault V2 awards', 'Every verified post-cutover award is funded, credited or held. Nothing to do.', 'NONE', null);
}
