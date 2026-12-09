import { beforeEach, describe, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ rpc: vi.fn(), report: vi.fn(), state: vi.fn(), vaultIds: [] as string[], status: 'APPROVED', live: vi.fn(), cap: vi.fn() }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { rpc: m.rpc, from: () => { const q = { select: () => q, eq: () => q, in: async (_c: string, ids: string[]) => ({ data: ids.filter(i => m.vaultIds.includes(i)).map(ledger_id => ({ ledger_id })), error: null }), maybeSingle: async () => ({ data: { program_id: 'CORE_SWAP', total_points: 180, status: m.status, ledger_ids: ['a', 'b'] } }) }; return q; } } }));
vi.mock('./settlement.server', () => ({ readChainState: m.state }));
vi.mock('./rewardSolvency.server', () => ({ buildRewardSolvencyReport: m.report }));
vi.mock('./programBacking.server', () => ({ liveVaultEvidence: m.live, vaultLaneCapacity: m.cap, notReleased: (e: { code?: string }) => e?.code === 'PGRST202', verifiedOnlyForVault: async () => true, confirmedBackingIds: async () => new Set<string>() }));
import { confirmFunding } from './controlCenter.server';
const admin = { userId: 'sa', email: 'sa@example.test', wallet: 'w', role: 'super_admin' as const };
const evidence = { chainId: 677, contract: '0x91f7', codeHash: '0xdc9d', paused: false, freeWei: '1', liabilitiesWei: '0', blockNumber: '1', blockHash: '0x', readAt: 'now' };
beforeEach(() => { vi.resetAllMocks(); m.vaultIds = ['a', 'b']; m.status = 'APPROVED'; m.rpc.mockResolvedValue({ data: { outcome: 'CONFIRMED' }, error: null }); m.live.mockResolvedValue({ evidence, blockNumber: '1' }); m.cap.mockResolvedValue({ ok: true, checks: [] }); });

describe('Vault V2 funding lane confirmation', () => {
  it('confirms only through the Vault V2 wrapper with a fresh live vault read and never prepares a V1 batch', async () => {
    const r = await confirmFunding(admin, 'snap', 'hash');
    expect(r).toMatchObject({ ok: true, lane: 'VAULT_V2', next: 'PREPARE_VAULT_V2_BATCH' });
    expect(m.rpc).toHaveBeenCalledTimes(1);
    expect(m.rpc.mock.calls[0]?.[0]).toBe('confirm_vault_v2_funding_snapshot');
    expect(m.rpc.mock.calls[0]?.[1]).toMatchObject({ p_snapshot: 'snap', p_expected_hash: 'hash', p_chain: evidence });
    expect(m.report).not.toHaveBeenCalled();
    expect(m.state).not.toHaveBeenCalled();
  });
  it('rejects a snapshot mixing Vault V2 and legacy awards before any financial call', async () => {
    m.vaultIds = ['a'];
    expect(await confirmFunding(admin, 'snap', 'hash')).toMatchObject({ ok: false, error: expect.stringContaining('mixes') });
    expect(m.rpc).not.toHaveBeenCalled();
  });
  it('stops when vault backing is insufficient or the live vault is unreadable', async () => {
    m.cap.mockResolvedValue({ ok: false, checks: [{ id: 'VAULT_BACKING', pass: false }] });
    expect((await confirmFunding(admin, 'snap', 'hash')).ok).toBe(false);
    m.cap.mockResolvedValue({ ok: true, checks: [] }); m.live.mockResolvedValue(null);
    expect(await confirmFunding(admin, 'snap', 'hash')).toMatchObject({ ok: false, error: expect.stringContaining('unreadable') });
    expect(m.rpc).not.toHaveBeenCalled();
  });
  it('reports NOT RELEASED when the reviewed database change is absent', async () => {
    m.rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } });
    expect(await confirmFunding(admin, 'snap', 'hash')).toMatchObject({ ok: false, error: expect.stringContaining('not released') });
  });
  it('keeps the legacy V1 lane locked when the program was verified only for Vault V2', async () => {
    m.vaultIds = []; m.state.mockResolvedValue({ balanceWei: 10n ** 24n, totalReservedWei: 0n, totalClaimedWei: 0n });
    const q = await import('@/integrations/supabase/client.server');
    const from = q.supabaseAdmin.from as unknown as () => Record<string, unknown>;
    const original = from();
    (q.supabaseAdmin as unknown as { from: (t: string) => unknown }).from = (t: string) => t === 'reward_budgets' ? { select: async () => ({ data: [{ program_id: 'CORE_SWAP', total_points: 1_000_000, reserved_points: 1057, status: 'ACTIVE', funding_verified: true }] }) } : original;
    expect(await confirmFunding(admin, 'snap', 'hash')).toMatchObject({ ok: false, error: expect.stringContaining('Capacity changed') });
    expect(m.rpc).not.toHaveBeenCalled();
  });
  it('operators can never confirm', async () => {
    expect((await confirmFunding({ ...admin, role: 'internal_operator' }, 'snap', 'hash')).ok).toBe(false);
    expect(m.rpc).not.toHaveBeenCalled();
  });
});
