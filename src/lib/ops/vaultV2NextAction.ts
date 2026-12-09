/**
 * Pure, display-only Vault V2 next-action model for Ops. Never authorizes anything:
 * server role checks, reservation RPCs and publisher identity gates stay authoritative.
 */
export type VaultPipelineRow = { program_id: string; chain_id: number | null; funding_state: string; provenance_state: string; points: number; allocated: boolean };
export type VaultProgram = { program_id: string; funding_verified: boolean; status: string };
export type VaultStage = 'ALREADY_ALLOCATED' | 'PROGRAM_INACTIVE' | 'NON_MAINNET_EXCLUDED' | 'PROVENANCE_HELD' | 'PROGRAM_FUNDING_NOT_VERIFIED' | 'ROW_NOT_FUNDED' | 'CANDIDATE';
export const STAGE_LABEL: Record<VaultStage, string> = {
  ALREADY_ALLOCATED: 'Already credited or reserved (never re-credited)',
  PROGRAM_INACTIVE: 'Program not active',
  NON_MAINNET_EXCLUDED: 'Not BOT Mainnet 677 — excluded',
  PROVENANCE_HELD: 'Evidence not verified — held',
  PROGRAM_FUNDING_NOT_VERIFIED: 'Program backing not verified',
  ROW_NOT_FUNDED: 'Award not yet funded',
  CANDIDATE: 'Funded candidate (identity/wallet checks at prepare)',
};

export function classifyVaultSource(r: VaultPipelineRow, programs: VaultProgram[]): VaultStage {
  if (r.allocated) return 'ALREADY_ALLOCATED';
  const p = programs.find(x => x.program_id === r.program_id);
  if (!p || p.status !== 'ACTIVE') return 'PROGRAM_INACTIVE';
  const signup = r.program_id === 'SIGNUP_BONUS';
  if (!(r.chain_id === 677 || (signup && r.chain_id === null))) return 'NON_MAINNET_EXCLUDED';
  if (!signup && r.provenance_state !== 'VERIFIED') return 'PROVENANCE_HELD';
  if (!p.funding_verified) return 'PROGRAM_FUNDING_NOT_VERIFIED';
  if (r.funding_state !== 'FUNDED') return 'ROW_NOT_FUNDED';
  return 'CANDIDATE';
}

export type PipelineGroup = { program_id: string; stage: VaultStage; rows: number; points: number };
export function summarizePipeline(rows: VaultPipelineRow[], programs: VaultProgram[]): PipelineGroup[] {
  const m = new Map<string, PipelineGroup>();
  for (const r of rows) {
    const stage = classifyVaultSource(r, programs), k = `${r.program_id}|${stage}`;
    const g = m.get(k) ?? { program_id: r.program_id, stage, rows: 0, points: 0 };
    g.rows++; g.points += r.points; m.set(k, g);
  }
  return [...m.values()].sort((a, b) => a.program_id.localeCompare(b.program_id) || b.points - a.points);
}

type Batch = { batch_id: string; state: string; total_wei: string | number; wallets: string[] };
type Attempt = { batch_id: string; phase: string; tx_hash: string | null };
export type Role = 'super_admin' | 'internal_operator' | string | null | undefined;
export type NextAction = {
  kind: 'DISABLED' | 'UNKNOWN' | 'RESUME_VERIFICATION' | 'REVIEW_AND_SIGN' | 'PREPARE' | 'NO_ELIGIBLE';
  title: string; detail: string; actor: 'PUBLISHER' | 'SUPER_ADMIN' | 'OWNER' | 'NONE';
  canPrepare: boolean; viewerGate: string | null;
};
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const same = (a?: string | null, b?: string | null) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

/** Only an uncredited batch is pending. A CREDITED batch is history and can never be reopened or re-signed. */
export function pendingBatch<B extends Batch>(batches: B[]): B | undefined { return batches.find(b => b.state !== 'CREDITED'); }
export function creditedHistory<B extends Batch>(batches: B[]): B[] { return batches.filter(b => b.state === 'CREDITED'); }

export function vaultNextAction(i: {
  enabled: boolean; batches: Batch[]; attempts: Attempt[]; eligibleSourceCount: number | null;
  pipeline: PipelineGroup[] | null; publisher: string | null; publisherOpsRole: Role; viewerRole: Role; wallet?: string | null;
}): NextAction {
  const pub = i.publisher ? `Connect publisher ${short(i.publisher)}` + (i.publisherOpsRole ? ` with the Ops account bound to it (${i.publisherOpsRole === 'super_admin' ? 'Super Admin' : 'Operator'})` : '') : 'Publisher not configured';
  const publisherGate = same(i.wallet, i.publisher) ? null : `${pub}. Only that wallet reviews and signs.`;
  const adminGate = i.viewerRole === 'super_admin' ? null : 'Preparing a batch needs the Super Admin account with its bound wallet. Operators cannot prepare.';
  if (!i.enabled) return { kind: 'DISABLED', title: 'Vault V2 disabled', detail: 'No financial actions until deployment, cutover and limits are verified.', actor: 'OWNER', canPrepare: false, viewerGate: null };
  const pending = pendingBatch(i.batches);
  if (pending) {
    const a = i.attempts.find(x => x.batch_id === pending.batch_id && !['CANCELLED', 'REVERTED'].includes(x.phase));
    if (a && a.phase !== 'CREDITED') return { kind: 'RESUME_VERIFICATION', title: 'Resume verification of the submitted batch', detail: 'Never send again; verification only reads the original nonce and receipt.', actor: 'PUBLISHER', canPrepare: false, viewerGate: publisherGate };
    return { kind: 'REVIEW_AND_SIGN', title: 'Review and sign the one prepared batch', detail: 'The bound publisher reviews fresh gas/backing, then signs once.', actor: 'PUBLISHER', canPrepare: false, viewerGate: publisherGate };
  }
  if (i.eligibleSourceCount === null || i.pipeline === null) return { kind: 'UNKNOWN', title: 'Source state unavailable', detail: 'Refresh. Nothing is assumed eligible or zero.', actor: 'NONE', canPrepare: false, viewerGate: null };
  if (i.eligibleSourceCount > 0) return { kind: 'PREPARE', title: `Prepare a batch from ${i.eligibleSourceCount} funded post-cutover awards`, detail: 'Prepare runs final identity, wallet and reconciliation checks, then the publisher signs.', actor: 'SUPER_ADMIN', canPrepare: !adminGate, viewerGate: adminGate };
  const blocking = i.pipeline.filter(g => g.stage !== 'ALREADY_ALLOCATED' && g.stage !== 'NON_MAINNET_EXCLUDED').sort((a, b) => b.points - a.points)[0];
  if (!blocking) return { kind: 'NO_ELIGIBLE', title: 'No new awards to credit', detail: 'Every post-cutover Vault award is already credited or excluded. Nothing to prepare.', actor: 'NONE', canPrepare: false, viewerGate: null };
  const detail = blocking.stage === 'PROGRAM_FUNDING_NOT_VERIFIED'
    ? `${blocking.rows} ${blocking.program_id} awards (${blocking.points.toLocaleString('en-US')} PTS) wait for program backing verification. Follow the Core Swap funding steps below. Vault free balance is not program funding.`
    : `${blocking.rows} ${blocking.program_id} awards (${blocking.points.toLocaleString('en-US')} PTS): ${STAGE_LABEL[blocking.stage]}.`;
  return { kind: 'NO_ELIGIBLE', title: 'No new funded, authorized post-cutover awards', detail, actor: blocking.stage === 'PROGRAM_FUNDING_NOT_VERIFIED' ? 'SUPER_ADMIN' : 'NONE', canPrepare: false, viewerGate: null };
}
