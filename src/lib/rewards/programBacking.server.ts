/**
 * Program-specific Vault V2 backing verification — server side. Off-chain only: reads the live vault,
 * builds the exact candidate award set and calls the service-only propose/decide/confirm functions.
 * Never signs, never moves tokens, never changes a program ceiling or the V1 distributor budget.
 */
import type { Address, Hex } from 'viem';
import type { AdminContext } from '@/lib/admin/adminGate.server';
import { backingExclusion, coreSwapFundingStep, vaultCapacityCheck, MAX_BACKING_AWARDS, VAULT_BACKED_PROGRAMS, type BackingRole } from './programBacking';

const WEI = 10n ** 18n;
type Raw = { from(t: string): any; rpc(f: string, a?: unknown): any };
async function db() { return (await import('@/integrations/supabase/client.server')).supabaseAdmin; }
async function raw() { return (await db()) as unknown as Raw; }
type DbError = { code?: string; message?: string } | null | undefined;
/** True when the reviewed database change has not been applied yet. */
export const notReleased = (e: DbError) => !!e && (['PGRST202', 'PGRST205', '42P01', '42883'].includes(e.code ?? '') || /could not find the (table|function)|does not exist/i.test(e.message ?? ''));
const rpcMessage = (e: DbError) => (notReleased(e) ? 'The program backing workflow is not released yet. Nothing was changed.' : (e?.message ?? 'Action failed safely; nothing was changed.').replace(/^.*?ERROR:\s*/, ''));

/** One fresh, block-pinned read of the registered BOT Mainnet vault (chain id, code identity, pause, free, liabilities). */
export async function liveVaultEvidence() {
  const admin = await db();
  const { data: cfg, error } = await admin.from('reward_vault_v2_config').select('contract_address,code_hash,publisher,cutover_accepted').maybeSingle();
  if (error || !cfg?.contract_address || !cfg.code_hash || !cfg.publisher) return null;
  const { readVaultV2 } = await import('./vaultV2Read');
  const live = await readVaultV2(undefined, { enabled: false, chainId: 677, address: cfg.contract_address as Address, codeHash: cfg.code_hash as Hex, publisher: cfg.publisher as Address, cutoverVerified: cfg.cutover_accepted }).catch(() => null);
  if (!live) return null;
  return {
    freeFlow: Number(live.free / WEI), liabilitiesFlow: Number(live.liabilities / WEI), paused: live.paused, blockNumber: live.blockNumber.toString(),
    evidence: { chainId: 677, contract: live.address.toLowerCase(), codeHash: live.codeHash.toLowerCase(), paused: live.paused, freeWei: live.free.toString(), liabilitiesWei: live.liabilities.toString(), blockNumber: live.blockNumber.toString(), blockHash: live.blockHash.toLowerCase(), readAt: new Date().toISOString() },
  };
}

type BackingRow = { id: string; program_id: string; status: string; ledger_ids: string[]; authorized_points: number; row_count: number; wallet_count: number; backing_hash: string; proposed_by: string | null; prior_funding_verified: boolean; created_at: string; confirmed_at: string | null; confirmed_chain: { blockNumber?: string } | null };
/** null = workflow not released. */
async function loadBackings(programId: string): Promise<BackingRow[] | null> {
  const r = await (await raw()).from('reward_program_backings').select('id,program_id,status,ledger_ids,authorized_points,row_count,wallet_count,backing_hash,proposed_by,prior_funding_verified,created_at,confirmed_at,confirmed_chain').eq('program_id', programId).order('created_at', { ascending: false }).limit(200);
  if (r.error) { if (notReleased(r.error)) return null; throw new Error('Backing records unavailable'); }
  return (r.data ?? []) as BackingRow[];
}
export async function confirmedBackingIds(programId: string): Promise<Set<string> | null> {
  const b = await loadBackings(programId);
  return b === null ? null : new Set(b.filter(x => x.status === 'CONFIRMED').flatMap(x => x.ledger_ids));
}
/** The shared funding_verified flag was first set by a Vault V2 backing: the V1 distributor lane stays locked. */
export async function verifiedOnlyForVault(programId: string): Promise<boolean> {
  const b = await loadBackings(programId).catch(() => null);
  const first = (b ?? []).filter(x => x.status === 'CONFIRMED').sort((x, y) => String(x.confirmed_at).localeCompare(String(y.confirmed_at)))[0];
  return !!first && first.prior_funding_verified === false;
}

async function encumbrance() {
  const r = await raw();
  const [u, p] = await Promise.all([r.rpc('vault_v2_uncredited_points'), r.rpc('vault_v2_pinned_unfunded_points', { p_exclude: null })]);
  if (u.error || p.error || u.data === null || p.data === null) return null;
  return { uncredited: Number(u.data), pinned: Number(p.data) };
}

/** Pre-check only; the database repeats every check atomically. `pinnedIncludesNeed` when the awards are already pinned. */
export async function vaultLaneCapacity(programId: string, need: number, pinnedIncludesNeed: boolean) {
  const admin = await db();
  const [{ data: b }, live, enc] = await Promise.all([admin.from('reward_budgets').select('total_points,reserved_points,status').eq('program_id', programId).maybeSingle(), liveVaultEvidence(), encumbrance()]);
  return vaultCapacityCheck({
    need, programRemaining: b && b.status === 'ACTIVE' ? Number(b.total_points) - Number(b.reserved_points) : null,
    freeVaultFlow: live?.freeFlow ?? null, paused: live?.paused ?? null,
    uncreditedPoints: enc?.uncredited ?? null, pinnedUnfundedPoints: enc ? (pinnedIncludesNeed ? Math.max(0, enc.pinned - need) : enc.pinned) : null,
  });
}

async function candidateSets(programId: string, backings: BackingRow[]) {
  const { loadQueueDetailed } = await import('./controlCenter.server');
  const { queue, rows, cutoverAt } = await loadQueueDetailed();
  const covered = new Set(backings.filter(b => ['PROPOSED', 'APPROVED', 'CONFIRMED'].includes(b.status)).flatMap(b => b.ledger_ids));
  const pinnedIds = new Set(backings.filter(b => b.status === 'CONFIRMED').flatMap(b => b.ledger_ids));
  const lane = (queue.eligible[programId] ?? []).filter(i => i.destination === 'VAULT_V2');
  const eligible = lane.filter(i => { const r = rows.get(i.id); return !!r && backingExclusion(r, cutoverAt) === null; });
  return {
    candidates: eligible.filter(i => !covered.has(i.id)),
    pinnedUnfunded: eligible.filter(i => pinnedIds.has(i.id)),
    heldInLane: lane.length - eligible.length,
  };
}
const tally = (xs: { points: number; userId: string }[]) => ({ rows: xs.length, points: xs.reduce((s, i) => s + i.points, 0), wallets: new Set(xs.map(i => i.userId)).size });

/** Read-only. No emails, wallets or account ids leave the server. */
export async function readBackingState(a: AdminContext, programId = 'CORE_SWAP') {
  if (!VAULT_BACKED_PROGRAMS.has(programId)) throw new Error('Unsupported program');
  const admin = await db();
  const backings = await loadBackings(programId);
  const [sets, live, budget, enc, sources, funding] = await Promise.all([
    candidateSets(programId, backings ?? []).catch(() => null),
    liveVaultEvidence(),
    admin.from('reward_budgets').select('total_points,reserved_points,status,funding_verified').eq('program_id', programId).maybeSingle(),
    backings === null ? Promise.resolve(null) : encumbrance(),
    admin.rpc('vault_v2_source_summary'),
    admin.from('reward_funding_snapshots').select('id,status,total_points,row_count,snapshot_hash,proposed_by').eq('program_id', programId).in('status', ['PROPOSED', 'APPROVED']).eq('evidence->>lane', 'VAULT_V2').order('created_at', { ascending: false }).limit(1),
  ]);
  const summary = sources.error ? null : (Array.isArray(sources.data) ? sources.data[0] : sources.data) as { source_count?: number; source_points?: number } | null;
  const open = (backings ?? []).find(b => b.status === 'PROPOSED' || b.status === 'APPROVED') ?? null;
  const openFunding = funding.error ? null : funding.data?.[0] ?? null;
  const candidates = sets ? tally(sets.candidates) : null, pinnedUnfunded = sets ? tally(sets.pinnedUnfunded) : null;
  const fundedUncredited = summary ? { rows: Number(summary.source_count ?? 0), points: Number(summary.source_points ?? 0) } : null;
  const role = a.role as BackingRole;
  return {
    program: programId, released: backings !== null, viewerRole: role,
    budget: budget.data ? { ceilingPoints: Number(budget.data.total_points), reservedPoints: Number(budget.data.reserved_points), status: budget.data.status, fundingVerified: budget.data.funding_verified } : null,
    vault: live ? { freeFlow: live.freeFlow, liabilitiesFlow: live.liabilitiesFlow, paused: live.paused, blockNumber: live.blockNumber } : null,
    encumbered: enc, candidates, pinnedUnfunded, fundedUncredited, heldInLane: sets?.heldInLane ?? null,
    openBacking: open ? { id: open.id, status: open.status, hash: open.backing_hash, points: Number(open.authorized_points), rows: open.row_count, wallets: open.wallet_count, proposedByViewer: open.proposed_by === a.userId } : null,
    openFunding: openFunding ? { id: openFunding.id, status: openFunding.status, hash: openFunding.snapshot_hash, points: Number(openFunding.total_points), rows: openFunding.row_count, proposedByViewer: openFunding.proposed_by === a.userId } : null,
    confirmedBackings: (backings ?? []).filter(b => b.status === 'CONFIRMED').map(b => ({ id: b.id, points: Number(b.authorized_points), rows: b.row_count, confirmedAt: b.confirmed_at, block: b.confirmed_chain?.blockNumber ?? null })),
    step: coreSwapFundingStep({
      released: backings !== null, program: programId, viewerRole: role, candidates, pinnedUnfunded, fundedUncredited,
      openBacking: open ? { status: open.status, proposedByViewer: open.proposed_by === a.userId } : null,
      openFunding: openFunding ? { status: openFunding.status, proposedByViewer: openFunding.proposed_by === a.userId } : null,
    }),
  };
}

/** Any admin. The award set is built on the server from verified records; the client supplies nothing but the program. */
export async function proposeBacking(a: AdminContext, programId: string, note?: string) {
  if (!VAULT_BACKED_PROGRAMS.has(programId)) return { ok: false as const, error: 'This program does not use Vault V2 backing verification.' };
  const backings = await loadBackings(programId);
  if (backings === null) return { ok: false as const, error: rpcMessage({ code: 'PGRST205' }) };
  if (backings.some(b => b.status === 'PROPOSED' || b.status === 'APPROVED')) return { ok: false as const, error: 'A backing proposal for this program is already open.' };
  const items = (await candidateSets(programId, backings)).candidates.slice(0, MAX_BACKING_AWARDS);
  if (!items.length) return { ok: false as const, error: 'No verified unfunded BOT Mainnet Vault V2 awards to back.' };
  const need = items.reduce((s, i) => s + i.points, 0);
  const cap = await vaultLaneCapacity(programId, need, false);
  if (!cap.ok) return { ok: false as const, error: `Backing cannot be proposed: ${cap.checks.filter(c => !c.pass).map(c => c.detail).join('; ')}.`, checks: cap.checks };
  const live = await liveVaultEvidence();
  if (!live) return { ok: false as const, error: 'Live Vault V2 state is unreadable. Nothing was changed; retry.' };
  const r = await (await raw()).rpc('propose_program_backing', { p_program: programId, p_ids: items.map(i => i.id), p_actor: a.userId, p_email: a.email, p_chain: live.evidence, p_note: note ?? null });
  if (r.error) return { ok: false as const, error: rpcMessage(r.error) };
  const d = r.data as { id: string; hash: string; points: number; rows: number; wallets: number };
  return { ok: true as const, id: d.id, hash: d.hash, points: d.points, rows: d.rows, wallets: d.wallets };
}

export async function decideBacking(a: AdminContext, id: string, decision: 'APPROVED' | 'REJECTED', expectedHash: string) {
  if (a.role !== 'super_admin') return { ok: false as const, error: 'Only a Super Admin can approve program backing.' };
  const r = await (await raw()).rpc('decide_program_backing', { p_id: id, p_actor: a.userId, p_email: a.email, p_decision: decision, p_expected_hash: expectedHash });
  if (r.error) return { ok: false as const, error: rpcMessage(r.error) };
  return { ok: true as const, status: decision };
}

/** Super Admin only. Re-reads the live vault immediately before the atomic database confirmation. */
export async function confirmBacking(a: AdminContext, id: string, expectedHash: string) {
  if (a.role !== 'super_admin') return { ok: false as const, error: 'Only a Super Admin can confirm program backing.' };
  const live = await liveVaultEvidence();
  if (!live) return { ok: false as const, error: 'Live Vault V2 state is unreadable. Nothing was changed; retry.' };
  const r = await (await raw()).rpc('confirm_program_backing', { p_id: id, p_actor: a.userId, p_email: a.email, p_expected_hash: expectedHash, p_chain: live.evidence });
  if (r.error) return { ok: false as const, error: rpcMessage(r.error) };
  const d = r.data as { outcome: string; reason?: string; points?: number; rows?: number };
  if (d.outcome === 'STALE') return { ok: false as const, error: `${d.reason ?? 'Records changed.'} The proposal was closed; propose again.`, outcome: d.outcome };
  return { ok: true as const, ...d, block: live.blockNumber };
}
