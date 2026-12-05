import { describe, expect, it, vi } from 'vitest';
import { completeRewardRead } from './completeRewardRead';
import { computeRewardProgression } from './rewardProgression';
import { mainnetSwapEvidence, reconcileAccount, type ReconLedgerRow } from './historicalReconciliation';
const row = (chainId: number | null): ReconLedgerRow => ({ id: 'r', reason: 'CORE_SWAP_V2', points: 5, chainId, createdAt: '2026-12-05', evidenceKey: 'event', verifiedUsd: 5, dayKey: '2026-12-05', refereeId: null, reservationId: 'r', fundingState: 'FUNDED', provenanceState: 'VERIFIED' });
describe('Mainnet-only rewards boundary', () => {
  it.each([968, 56, 97, 1024, 6770, null])('chain %s never enters eligible or pending payable totals', chainId => {
    expect(mainnetSwapEvidence([row(chainId)])).toEqual([]);
    const p = computeRewardProgression({ ledger: [{ points: 5, chainId, fundingState: 'UNFUNDED', programId: 'CORE_SWAP' }], reconciledPoints: 5, reviewHeldPoints: 0, historicalNonclaimable: 0, reconciliationOk: true, storedFlowPoints: 5, walletBound: true, allocations: [], nowSec: 1 });
    expect(p.pendingUnfunded).toBe(0); expect(p.eligibleFundedFlow).toBe(0); expect(p.claimButton).toBe(false);
  });
  it('677 evidence at $5 qualifies exactly once', () => {
    expect(mainnetSwapEvidence([row(677), { ...row(677), id: 'duplicate' }]).reduce((s, r) => s + r.points, 0)).toBe(5);
    expect(mainnetSwapEvidence([{ ...row(677), verifiedUsd: 4.99 }])).toEqual([]);
  });
  it('V2 awards never become V1 allocation capacity', () => {
    const p = computeRewardProgression({ ledger: [{ points: 9003, chainId: 677, fundingState: 'UNFUNDED', programId: 'CORE_SWAP', destination: 'VAULT_V2' }, { points: 100, chainId: 677, fundingState: 'FUNDED', programId: 'CORE_SWAP', destination: 'VAULT_V2' }], reconciledPoints: 9103, reviewHeldPoints: 0, historicalNonclaimable: 0, reconciliationOk: true, storedFlowPoints: 9103, walletBound: true, allocations: [], nowSec: 1 });
    expect(p.eligibleFundedFlow).toBe(0); expect(p.vaultV2PendingFunding).toBe(9003); expect(p.vaultV2FundedRecorded).toBe(100); expect(p.pendingFundingByProgram?.CORE_SWAP).toBe(0);
  });
  it.each([968, 56, 97, 1024, 6770])('signup labels cannot relabel explicit chain %s', chainId => {
    const r = { ...row(chainId), reason: 'SIGNUP_BONUS_REFEREE', points: 100 };
    const result = reconcileAccount({ userId: 'u', createdAt: '2026-12-05', storedFlowPoints: 100, storedPointsSelf: 0, storedReferralSignup: 0, ledger: [r] }, new Map());
    expect(result.authoritative).toBe(0); expect(result.eligibleRowIds).toEqual([]);
  });
  it('reads beyond 1000 and rejects a failed second page', async () => {
    const page = vi.fn().mockResolvedValueOnce({ data: Array.from({ length: 1000 }, () => 1), error: null }).mockResolvedValueOnce({ data: [2], error: null });
    expect((await completeRewardRead<number>(page)).reduce((s, n) => s + n, 0)).toBe(1002);
    expect(page).toHaveBeenLastCalledWith(1000, 1999);
    await expect(completeRewardRead<number>(vi.fn().mockResolvedValueOnce({ data: Array(1000).fill(1), error: null }).mockResolvedValueOnce({ data: null, error: 'offline' }))).rejects.toThrow('unavailable');
  });
});