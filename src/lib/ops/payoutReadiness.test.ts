import { describe, expect, it } from 'vitest';
import { classifyUnfunded, weiToWholeFlow, payoutReadiness, type ReadinessChain, type ReadinessDb } from './payoutReadiness';
import { buildApprovalQueue, type ApprovalAccountRow } from '@/lib/rewards/approvalQueue';
import { claimMinimumForEpoch } from '@/lib/rewards/claimMinimumPolicy';

const NOW = Date.UTC(2026, 11, 5) / 1000;
const day = 86400;
const chain = (o: Partial<ReadinessChain> = {}): ReadinessChain => ({ paused: false, publisherHasRole: true, nonceLatest: 17, noncePending: 17,
  epochs: [{ id: 3, allocation: 1122, claimed: 1122, claimStart: NOW - 40 * day, claimEnd: NOW - 10 * day, cancelled: false, released: false }], ...o });
const db = (o: Partial<ReadinessDb> = {}): ReadinessDb => ({ fundedUnallocated: 0, fundedUnallocatedWallets: 0, proposed: { count: 0, flow: 0 }, approved: { count: 0, flow: 0 },
  confirmedUnlinked: { count: 0, flow: 0 }, preparedUnpublished: null, unknownAttempts: 0, unfundedV1ByProgram: {}, unfundedV2ByProgram: {}, excludedNonMainnet: { testnetOrOther: 0, unknownChain: 0 }, heldHistorical: 0,
  autoApproval: { enabled: true, suspended: false, programs: [] }, vaultV2Credited: 0, ...o });
const row = (o: Partial<ApprovalAccountRow>): ApprovalAccountRow => ({ userId: 'u', wallet: '0xa', fundedPoints: 0, authoritative: 0, alreadySettledPoints: 0, pendingReview: 0, classification: 'MATCH', openProposal: false, ...o });

describe('payout readiness', () => {
  it('missing backend or chain reads are UNKNOWN, never zero', () => {
    const r = payoutReadiness(null, null, NOW);
    expect(r.blocker.code).toBe('UNKNOWN');
    expect(r.stages.every(s => s.flow === null)).toBe(true);
  });
  it('an unknown publish attempt outranks everything and never suggests resending', () => {
    const r = payoutReadiness(chain(), db({ unknownAttempts: 1, preparedUnpublished: { epochId: 5, flow: 10, wallets: 2 } }), NOW);
    expect(r.blocker.code).toBe('PUBLISH_ATTEMPT_UNKNOWN');
    expect(r.nextAction.label).not.toMatch(/sign/i);
  });
  it('publisher EOA without role or with a pending nonce blocks signing', () => {
    expect(payoutReadiness(chain({ publisherHasRole: false }), db(), NOW).blocker.code).toBe('PUBLISHER_ROLE_MISSING');
    expect(payoutReadiness(chain({ noncePending: 18 }), db(), NOW).blocker.code).toBe('PUBLISHER_NONCE_PENDING');
  });
  it('expired unclaimed round is reported with its reserved amount, not as claimable', () => {
    const r = payoutReadiness(chain({ epochs: [{ id: 4, allocation: 1090, claimed: 0, claimStart: NOW - 38 * day, claimEnd: NOW - 8 * day, cancelled: false, released: false }] }), db(), NOW);
    expect(r.blocker.code).toBe('EXPIRED_UNCLAIMED_ROUND');
    expect(r.stages.find(s => s.id === 'claimable')?.flow).toBe(0);
    expect(r.stages.find(s => s.id === 'expired')?.flow).toBe(1090);
  });
  it('no public claim before the verified window opens', () => {
    const r = payoutReadiness(chain({ epochs: [{ id: 5, allocation: 50, claimed: 0, claimStart: NOW + day, claimEnd: NOW + 31 * day, cancelled: false, released: false }] }), db(), NOW);
    expect(r.stages.find(s => s.id === 'claimable')?.flow).toBe(0);
    expect(r.stages.find(s => s.id === 'waiting')?.flow).toBe(50);
  });
  it('two-person review stages are ordered: confirm before second approver', () => {
    expect(payoutReadiness(chain(), db({ approved: { count: 1, flow: 100 }, proposed: { count: 1, flow: 100 } }), NOW).blocker.code).toBe('AWAITING_CONFIRMATION');
    expect(payoutReadiness(chain(), db({ proposed: { count: 1, flow: 100 } }), NOW).nextAction.who).toBe('Different super admin');
  });
  it('confirmed approvals without a batch ask for one rebuild; a prepared batch goes to the publisher', () => {
    expect(payoutReadiness(chain(), db({ confirmedUnlinked: { count: 3, flow: 30 } }), NOW).blocker.code).toBe('CONFIRMED_AWAITING_BATCH');
    expect(payoutReadiness(chain(), db({ confirmedUnlinked: { count: 3, flow: 30 }, preparedUnpublished: { epochId: 5, flow: 30, wallets: 3 } }), NOW).blocker.code).toBe('BATCH_AWAITING_PUBLISHER');
  });
  it('unfunded points need funding verification, never a payout', () => {
    const r = payoutReadiness(chain(), db({ unfundedV2ByProgram: { CORE_SWAP: 9003 } }), NOW);
    expect(r.blocker.code).toBe('FUNDING_NOT_VERIFIED');
    expect(r.stages.find(s => s.id === 'funded')?.flow).toBe(0);
  });
  it('automation with no enabled programs is reported honestly', () => {
    expect(payoutReadiness(chain(), db(), NOW).automation).toMatch(/no programs enabled/);
  });
});

describe('approval queue subsets', () => {
  it('multiple sub-1000 users qualify for a new epoch-4+ round; historical epoch 3 keeps 1,000', () => {
    const q = buildApprovalQueue([row({ userId: 'a', fundedPoints: 5, authoritative: 5 }), row({ userId: 'b', wallet: '0xb', fundedPoints: 999, authoritative: 999 })]);
    expect(q.candidates.map(c => c.availablePoints)).toEqual([5, 999]);
    expect(claimMinimumForEpoch(3)).toBe(1000);
    expect(claimMinimumForEpoch(4)).toBe(1);
  });
  it('held points veto only when the subset is not independently verified', () => {
    const held = row({ fundedPoints: 40, authoritative: 40, pendingReview: 500 });
    expect(buildApprovalQueue([held]).excluded[0].reason).toBe('UNDER_REVIEW');
    const q = buildApprovalQueue([{ ...held, reviewIndependent: true }]);
    expect(q.candidates[0].availablePoints).toBe(40); // held 500 never included
  });
  it('already allocated points and open proposals are never double-paid', () => {
    expect(buildApprovalQueue([row({ fundedPoints: 100, authoritative: 100, alreadySettledPoints: 100, reviewIndependent: true })]).excluded[0].reason).toBe('NOTHING_AVAILABLE');
    expect(buildApprovalQueue([row({ fundedPoints: 100, authoritative: 100, openProposal: true })]).excluded[0].reason).toBe('ALREADY_PROPOSED');
  });
});

describe('unfunded chain and destination classification', () => {
  const r = (id: string, chain_id: number | null, points: number, reason: string | null = 'SWAP') => ({ id, program_id: 'CORE_SWAP', points, chain_id, reason });
  it('only chain 677 counts; 968, 56 and 6770 are excluded; null only for approved signup reasons', () => {
    const c = classifyUnfunded([r('a', 677, 1), r('b', 968, 10), r('c', 56, 100), r('d', 6770, 1000), r('e', null, 5), { ...r('f', null, 7, 'SIGNUP_BONUS_REFEREE'), program_id: 'SIGNUP_BONUS' }], new Set());
    expect(c.v1).toEqual({ CORE_SWAP: 1, SIGNUP_BONUS: 7 });
    expect(c.excluded).toEqual({ testnetOrOther: 1110, unknownChain: 5 });
  });
  it('Vault V2-destined awards are separate and never V1 payable', () => {
    const c = classifyUnfunded([r('v', 677, 9003), r('w', 677, 4)], new Set(['v']));
    expect(c.v2).toEqual({ CORE_SWAP: 9003 });
    expect(c.v1).toEqual({ CORE_SWAP: 4 });
  });
  it('wei conversion is exact; fractional or malformed is null (UNKNOWN)', () => {
    expect(weiToWholeFlow('1090000000000000000000')).toBe(1090);
    expect(weiToWholeFlow('1090000000000000000001')).toBeNull();
    expect(weiToWholeFlow('1.5e21')).toBeNull();
    expect(weiToWholeFlow(null)).toBeNull();
  });
});

describe('aggregate pagination', () => {
  it('reads past the 1000-row default and returns null instead of a partial total on error', async () => {
    const { pageAll } = await import('./payoutReadiness.server');
    const rows = Array.from({ length: 2500 }, (_, i) => i);
    expect((await pageAll((f, t) => Promise.resolve({ data: rows.slice(f, t + 1), error: null })))?.length).toBe(2500);
    expect(await pageAll((f) => Promise.resolve(f >= 1000 ? { data: null, error: new Error('x') } : { data: rows.slice(0, 1000), error: null }))).toBeNull();
  });
});
