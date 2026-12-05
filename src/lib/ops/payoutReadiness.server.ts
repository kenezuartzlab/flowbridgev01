import { createPublicClient, http, parseAbi, type Address } from 'viem';
import { MAINNET_PAYOUT_AUDIT } from '@/lib/rewards/rewardFundingPlan';
import { SETTLEMENT_SIGNER, DISTRIBUTOR_ROLES } from '@/lib/rewards/settlementPlanner';
import type { ReadinessChain, ReadinessDb } from './payoutReadiness';

const ABI = parseAbi(['function paused() view returns (bool)', 'function epochCount() view returns (uint256)', 'function hasRole(bytes32,address) view returns (bool)',
  'function getEpoch(uint256) view returns ((bytes32 root,uint256 allocation,uint256 claimed,uint64 claimStart,uint64 claimEnd,bool cancelled,bool released))']);
const flow = (w: bigint) => Number(w / 10n ** 18n);

/** eth_call + nonce reads only; null on any failure (shown as UNKNOWN). */
export async function readReadinessChain(): Promise<ReadinessChain | null> {
  try {
    const c = createPublicClient({ transport: http('https://rpc.botchain.ai', { timeout: 12000, retryCount: 1 }) });
    if (await c.getChainId() !== 677) return null;
    const address = MAINNET_PAYOUT_AUDIT.address as Address, signer = SETTLEMENT_SIGNER.address as Address;
    const [paused, count, role, nonceLatest, noncePending] = await Promise.all([
      c.readContract({ address, abi: ABI, functionName: 'paused' }), c.readContract({ address, abi: ABI, functionName: 'epochCount' }),
      c.readContract({ address, abi: ABI, functionName: 'hasRole', args: [DISTRIBUTOR_ROLES.PUBLISHER_ROLE, signer] }),
      c.getTransactionCount({ address: signer, blockTag: 'latest' }), c.getTransactionCount({ address: signer, blockTag: 'pending' })]);
    if (count > 1000n) return null;
    const epochs = await Promise.all(Array.from({ length: Number(count) }, (_, i) => c.readContract({ address, abi: ABI, functionName: 'getEpoch', args: [BigInt(i + 1)] })
      .then(e => ({ id: i + 1, allocation: flow(e.allocation), claimed: flow(e.claimed), claimStart: Number(e.claimStart), claimEnd: Number(e.claimEnd), cancelled: e.cancelled, released: e.released }))));
    return { paused, publisherHasRole: role, nonceLatest, noncePending, epochs };
  } catch { return null; }
}

type Admin = Awaited<typeof import('@/integrations/supabase/client.server')>['supabaseAdmin'];
/** SELECT-only aggregates; no identities are returned. */
export async function readReadinessDb(admin: Admin, q: { fundedUnallocated: number; fundedUnallocatedWallets: number; heldHistorical: number }): Promise<ReadinessDb | null> {
  try {
    const [appr, batches, retired, attempts, ledger, dest, auto, v2] = await Promise.all([
      admin.from('reward_payout_approvals').select('status,points,settlement_batch_id'),
      admin.from('reward_settlement_batches').select('id,epoch_id,total_wei,leaves,publication_verified_at').eq('chain_id', 677).is('publication_verified_at', null),
      admin.from('reward_retired_drafts').select('batch_id'),
      admin.from('reward_publish_attempts').select('phase,retry_safe'),
      admin.from('flow_points_ledger').select('id,program_id,points,funding_state,chain_id').neq('funding_state', 'FUNDED').limit(10000),
      admin.from('reward_award_destinations').select('ledger_id').eq('destination', 'VAULT_V2'),
      admin.from('reward_auto_approval_config').select('enabled,suspended,enabled_programs').limit(1).maybeSingle(),
      admin.from('reward_vault_v2_batches').select('state,total_wei'),
    ]);
    if ([appr, batches, retired, attempts, ledger, dest, auto, v2].some(r => r.error)) return null;
    const agg = (rows: { points: number }[]) => ({ count: rows.length, flow: rows.reduce((a, r) => a + Number(r.points), 0) });
    const a = appr.data ?? [];
    const retiredIds = new Set((retired.data ?? []).map(r => r.batch_id));
    const prepared = (batches.data ?? []).filter(b => !retiredIds.has(b.id)).sort((x, y) => y.epoch_id - x.epoch_id)[0];
    const FINAL = new Set(['CONFIRMED_VERIFIED', 'CONFIRMED', 'CONFIRMED_MISMATCH']);
    const unfundedByProgram: Record<string, number> = {};
    for (const l of ledger.data ?? []) if (l.chain_id !== 6770) { const k = l.program_id ?? 'UNATTRIBUTED'; unfundedByProgram[k] = (unfundedByProgram[k] ?? 0) + Number(l.points); }
    return {
      ...q,
      proposed: agg(a.filter(r => r.status === 'PROPOSED')), approved: agg(a.filter(r => r.status === 'APPROVED')),
      confirmedUnlinked: agg(a.filter(r => r.status === 'CONFIRMED' && !r.settlement_batch_id)),
      preparedUnpublished: prepared ? { epochId: prepared.epoch_id, flow: flow(BigInt(String(prepared.total_wei).split('.')[0])), wallets: Array.isArray(prepared.leaves) ? prepared.leaves.length : 0 } : null,
      unknownAttempts: (attempts.data ?? []).filter(t => !FINAL.has(String(t.phase)) && !t.retry_safe).length,
      unfundedByProgram, heldHistorical: q.heldHistorical,
      autoApproval: auto.data ? { enabled: !!auto.data.enabled, suspended: !!auto.data.suspended, programs: (auto.data.enabled_programs as string[] | null) ?? [] } : null,
      vaultV2Credited: (v2.data ?? []).filter(b => b.state === 'CREDITED').reduce((s, b) => s + flow(BigInt(String(b.total_wei).split('.')[0])), 0),
    };
  } catch { return null; }
}
