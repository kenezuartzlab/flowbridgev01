import { describe, expect, it } from 'vitest';
import { classifyVaultSource, summarizePipeline, vaultNextAction, pendingBatch, creditedHistory } from './vaultV2NextAction';
const PUB = '0x971E7790FE6C8F77dc666Bb05D4aedA362653f94';
const programs = [
  { program_id: 'CORE_SWAP', funding_verified: false, status: 'ACTIVE' },
  { program_id: 'SIGNUP_BONUS', funding_verified: true, status: 'ACTIVE' },
];
const credited = { batch_id: '0x0ebf', state: 'CREDITED', total_wei: '100000000000000000000', wallets: ['0xdb88'] };
const row = (o: Partial<Parameters<typeof classifyVaultSource>[0]>) => ({ program_id: 'CORE_SWAP', chain_id: 677, funding_state: 'FUNDED', provenance_state: 'VERIFIED', points: 10, allocated: false, ...o });
const base = { enabled: true, attempts: [], publisher: PUB, publisherOpsRole: 'internal_operator', viewerRole: 'super_admin', wallet: '0x8512' };

describe('Vault V2 next action', () => {
  it('a CREDITED batch is history, never pending, and with no source nothing can be prepared', () => {
    expect(pendingBatch([credited])).toBeUndefined();
    expect(creditedHistory([credited])).toHaveLength(1);
    const pipeline = summarizePipeline([row({ funding_state: 'UNFUNDED', points: 9015 }), row({ program_id: 'SIGNUP_BONUS', chain_id: null, allocated: true, points: 100 })], programs);
    const n = vaultNextAction({ ...base, batches: [credited], eligibleSourceCount: 0, pipeline });
    expect(n.kind).toBe('NO_ELIGIBLE');
    expect(n.canPrepare).toBe(false);
    expect(n.detail).toContain('program-specific funding verification');
    expect(n.detail).toContain('Vault free balance is not program funding');
  });
  it('funded candidate: super admin may prepare, operator may not', () => {
    expect(vaultNextAction({ ...base, batches: [credited], eligibleSourceCount: 3, pipeline: [] }).canPrepare).toBe(true);
    const op = vaultNextAction({ ...base, viewerRole: 'internal_operator', batches: [credited], eligibleSourceCount: 3, pipeline: [] });
    expect(op.canPrepare).toBe(false);
    expect(op.viewerGate).toContain('Super Admin');
  });
  it('publisher mismatch names the exact publisher; matching publisher has no gate', () => {
    const b = { ...credited, batch_id: '0x1', state: 'PREPARED' };
    const mism = vaultNextAction({ ...base, batches: [b, credited], eligibleSourceCount: 0, pipeline: [] });
    expect(mism.kind).toBe('REVIEW_AND_SIGN');
    expect(mism.viewerGate).toContain('Connect publisher 0x971E…3f94');
    expect(mism.viewerGate).toContain('Operator');
    expect(vaultNextAction({ ...base, wallet: PUB.toLowerCase(), batches: [b], eligibleSourceCount: 0, pipeline: [] }).viewerGate).toBeNull();
  });
  it('unknown nonce/submission resumes verification, never re-sends', () => {
    const b = { ...credited, batch_id: '0x2', state: 'RESERVED' };
    const n = vaultNextAction({ ...base, batches: [b], attempts: [{ batch_id: '0x2', phase: 'UNKNOWN', tx_hash: null }], eligibleSourceCount: 0, pipeline: [] });
    expect(n.kind).toBe('RESUME_VERIFICATION');
    expect(n.detail).toContain('Never send again');
  });
  it('unreadable sources report UNKNOWN, not zero', () => {
    expect(vaultNextAction({ ...base, batches: [], eligibleSourceCount: null, pipeline: null }).kind).toBe('UNKNOWN');
  });
  it('only Mainnet 677 counts; 968/56/null Core Swap excluded; null allowed only for signup', () => {
    const f = [{ program_id: 'CORE_SWAP', funding_verified: true, status: 'ACTIVE' }, programs[1]];
    expect(classifyVaultSource(row({}), f)).toBe('CANDIDATE');
    for (const c of [968, 56, null]) expect(classifyVaultSource(row({ chain_id: c }), f)).toBe('NON_MAINNET_EXCLUDED');
    expect(classifyVaultSource(row({ program_id: 'SIGNUP_BONUS', chain_id: null, provenance_state: 'PENDING' }), f)).toBe('CANDIDATE');
    expect(classifyVaultSource(row({ provenance_state: 'REVIEW' }), f)).toBe('PROVENANCE_HELD');
  });
  it('program funding verification is separate from row funding and vault balance', () => {
    expect(classifyVaultSource(row({}), programs)).toBe('PROGRAM_FUNDING_NOT_VERIFIED');
    expect(classifyVaultSource(row({ program_id: 'X' }), programs)).toBe('PROGRAM_INACTIVE');
    expect(classifyVaultSource(row({ program_id: 'SIGNUP_BONUS', chain_id: null, funding_state: 'UNFUNDED' }), programs)).toBe('ROW_NOT_FUNDED');
  });
  it('previously allocated sources are never candidates again', () => {
    expect(classifyVaultSource(row({ allocated: true }), [{ program_id: 'CORE_SWAP', funding_verified: true, status: 'ACTIVE' }])).toBe('ALREADY_ALLOCATED');
  });
  it('disabled vault offers no action', () => {
    expect(vaultNextAction({ ...base, enabled: false, batches: [], eligibleSourceCount: 5, pipeline: [] }).canPrepare).toBe(false);
  });
});
