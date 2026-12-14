import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { backingDecision, backingExclusion, coreSwapFundingStep, vaultCapacityCheck, type BackingCandidateRow } from './programBacking';
import { buildFundingQueue, type QueueLedgerRow } from './fundingQueue';

const CUTOVER = '2026-11-03T04:19:42Z';
const row = (o: Partial<BackingCandidateRow> = {}): BackingCandidateRow => ({ id: 'a', points: 90, chain_id: 677, provenance_state: 'VERIFIED', funding_state: 'UNFUNDED', reservation_id: null, policy_version: 'FLOW_POINTS_V2', verified_usd: 90.5, created_at: '2026-11-20T00:00:00Z', destination: 'VAULT_V2', allocated: false, walletBound: true, canonicalMismatch: false, ...o });

describe('Vault V2 backing candidates', () => {
  it('accepts only verified unfunded post-cutover BOT Mainnet 677 Vault V2 awards', () => {
    expect(backingExclusion(row(), CUTOVER)).toBeNull();
  });
  it.each([[968], [56], [97], [1024], [null]])('never counts chain %s', (chain) => {
    expect(backingExclusion(row({ chain_id: chain }), CUTOVER)).toBe('NOT_MAINNET');
  });
  it('excludes legacy, held, funded, credited, pre-cutover, mis-priced, unbound and mismatched awards', () => {
    expect(backingExclusion(row({ destination: null }), CUTOVER)).toBe('NOT_VAULT_V2');
    expect(backingExclusion(row({ provenance_state: 'PENDING' }), CUTOVER)).toBe('NOT_VERIFIED');
    expect(backingExclusion(row({ provenance_state: 'EXCEPTION_APPROVED' }), CUTOVER)).toBe('NOT_VERIFIED');
    expect(backingExclusion(row({ funding_state: 'FUNDED', reservation_id: 'r' }), CUTOVER)).toBe('NOT_UNFUNDED');
    expect(backingExclusion(row({ allocated: true }), CUTOVER)).toBe('ALREADY_ALLOCATED');
    expect(backingExclusion(row({ created_at: '2026-10-01T00:00:00Z' }), CUTOVER)).toBe('BEFORE_CUTOVER');
    expect(backingExclusion(row(), null)).toBe('BEFORE_CUTOVER');
    expect(backingExclusion(row({ policy_version: 'V1' }), CUTOVER)).toBe('POLICY');
    expect(backingExclusion(row({ verified_usd: 4.99, points: 4 }), CUTOVER)).toBe('AMOUNT_EVIDENCE');
    expect(backingExclusion(row({ points: 91 }), CUTOVER)).toBe('AMOUNT_EVIDENCE');
    expect(backingExclusion(row({ points: 1001, verified_usd: 5000 }), CUTOVER)).toBe('AMOUNT_EVIDENCE');
    expect(backingExclusion(row({ verified_usd: null }), CUTOVER)).toBe('AMOUNT_EVIDENCE');
    expect(backingExclusion(row({ walletBound: false }), CUTOVER)).toBe('WALLET');
    expect(backingExclusion(row({ canonicalMismatch: true }), CUTOVER)).toBe('EVIDENCE_MISMATCH');
  });
  it('separates the precise post-cutover set (100 / 9,015) from broader older obligations (110 / 9,514)', () => {
    const precise = Array.from({ length: 100 }, (_, i) => row({ id: `p${i}`, points: i < 5 ? 93 : 90, verified_usd: 93.5 }));
    const held = Array.from({ length: 10 }, (_, i) => row({ id: `h${i}`, points: i === 0 ? 94 : 45, verified_usd: 94, walletBound: false }));
    const all = [...precise, ...held];
    expect([all.length, all.reduce((s, r) => s + r.points, 0)]).toEqual([110, 9514]);
    const ok = all.filter(r => backingExclusion(r, CUTOVER) === null);
    expect([ok.length, ok.reduce((s, r) => s + r.points, 0)]).toEqual([100, 9015]);
  });
  it('labels each queued award with its immutable lane so V1 and V2 never share a snapshot', () => {
    const W = '0x' + 'a'.repeat(40);
    const q = (o: Partial<QueueLedgerRow>): QueueLedgerRow => ({ id: 'r', user_id: 'u', points: 10, reason: 'CORE_SWAP_V2', chain_id: 677, funding_state: 'UNFUNDED', reservation_id: null, program_id: 'CORE_SWAP', policy_version: 'FLOW_POINTS_V2', wallet_address: W, provenance_state: 'VERIFIED', tx_hash: '0x1', verified_activity_id: 'a', created_at: '2026-11-20', ...o });
    const out = buildFundingQueue([q({ id: 'v2', destination: 'VAULT_V2' }), q({ id: 'v1', tx_hash: '0x2' }), q({ id: 't', tx_hash: '0x3', chain_id: 968, destination: 'VAULT_V2' })], new Map([['u', W]]), new Map());
    expect(out.eligible.CORE_SWAP?.map(i => [i.id, i.destination])).toEqual([['v1', 'LEGACY_V1'], ['v2', 'VAULT_V2']]);
    expect(out.excluded.map(e => e.reason)).toEqual(['NOT_MAINNET']);
  });
});

describe('backing approval and capacity', () => {
  it('requires a different Super Admin', () => {
    expect(backingDecision({ status: 'PROPOSED', proposedBy: 'op' }, { userId: 'sa', role: 'super_admin' }).ok).toBe(true);
    expect(backingDecision({ status: 'PROPOSED', proposedBy: 'sa' }, { userId: 'sa', role: 'super_admin' })).toMatchObject({ ok: false, reason: expect.stringContaining('proposer') });
    expect(backingDecision({ status: 'PROPOSED', proposedBy: 'x' }, { userId: 'op', role: 'internal_operator' }).ok).toBe(false);
    expect(backingDecision({ status: 'CONFIRMED', proposedBy: 'x' }, { userId: 'sa', role: 'super_admin' }).ok).toBe(false);
  });
  const base = { need: 9015, programRemaining: 1_000_000 - 1057, freeVaultFlow: 1_006_902, paused: false, uncreditedPoints: 0, pinnedUnfundedPoints: 0 };
  it('passes with the live-like state', () => { expect(vaultCapacityCheck(base).ok).toBe(true); });
  it('fails on low vault backing, including backing already promised elsewhere', () => {
    expect(vaultCapacityCheck({ ...base, freeVaultFlow: 9014 }).ok).toBe(false);
    expect(vaultCapacityCheck({ ...base, freeVaultFlow: 10_000, uncreditedPoints: 600, pinnedUnfundedPoints: 400 }).ok).toBe(false);
    expect(vaultCapacityCheck({ ...base, freeVaultFlow: 10_015, uncreditedPoints: 600, pinnedUnfundedPoints: 400 }).ok).toBe(true);
  });
  it('fails closed when paused, unreadable, inactive, or over the unchanged program ceiling', () => {
    expect(vaultCapacityCheck({ ...base, paused: true }).ok).toBe(false);
    expect(vaultCapacityCheck({ ...base, paused: null, freeVaultFlow: null }).ok).toBe(false);
    expect(vaultCapacityCheck({ ...base, uncreditedPoints: null }).ok).toBe(false);
    expect(vaultCapacityCheck({ ...base, programRemaining: null }).ok).toBe(false);
    expect(vaultCapacityCheck({ ...base, programRemaining: 9014 }).ok).toBe(false);
    expect(vaultCapacityCheck({ ...base, need: 0 }).ok).toBe(false);
  });
});

describe('one next funding action per role', () => {
  const z = { rows: 0, points: 0 }, c = { rows: 100, points: 9015 };
  const base = { released: true as boolean | null, program: 'CORE_SWAP', candidates: z, pinnedUnfunded: z, fundedUncredited: z, openBacking: null, openFunding: null };
  it('walks propose → approve → confirm → fund → approve → confirm → prepare without a circular precondition', () => {
    const s1 = coreSwapFundingStep({ ...base, candidates: c, viewerRole: 'internal_operator' });
    expect([s1.kind, s1.viewerCan]).toEqual(['PROPOSE_BACKING', true]);
    expect(s1.title).toContain('100 awards (9,015 PTS)');
    const proposed = { ...base, openBacking: { status: 'PROPOSED', proposedByViewer: true } };
    expect(coreSwapFundingStep({ ...proposed, viewerRole: 'internal_operator' })).toMatchObject({ kind: 'APPROVE_BACKING', viewerCan: false });
    expect(coreSwapFundingStep({ ...proposed, viewerRole: 'super_admin' })).toMatchObject({ kind: 'APPROVE_BACKING', viewerCan: false, gate: expect.stringContaining('different Super Admin') });
    expect(coreSwapFundingStep({ ...base, openBacking: { status: 'PROPOSED', proposedByViewer: false }, viewerRole: 'super_admin' })).toMatchObject({ kind: 'APPROVE_BACKING', viewerCan: true });
    expect(coreSwapFundingStep({ ...base, openBacking: { status: 'APPROVED', proposedByViewer: false }, viewerRole: 'super_admin' })).toMatchObject({ kind: 'CONFIRM_BACKING', viewerCan: true });
    expect(coreSwapFundingStep({ ...base, openBacking: { status: 'APPROVED', proposedByViewer: true }, viewerRole: 'internal_operator' })).toMatchObject({ kind: 'CONFIRM_BACKING', viewerCan: false });
    expect(coreSwapFundingStep({ ...base, pinnedUnfunded: c, viewerRole: 'internal_operator' })).toMatchObject({ kind: 'PROPOSE_FUNDING', viewerCan: true });
    expect(coreSwapFundingStep({ ...base, pinnedUnfunded: c, openFunding: { status: 'PROPOSED', proposedByViewer: true }, viewerRole: 'internal_operator' })).toMatchObject({ kind: 'APPROVE_FUNDING', viewerCan: false });
    expect(coreSwapFundingStep({ ...base, pinnedUnfunded: c, openFunding: { status: 'PROPOSED', proposedByViewer: false }, viewerRole: 'super_admin' })).toMatchObject({ kind: 'APPROVE_FUNDING', viewerCan: true });
    expect(coreSwapFundingStep({ ...base, pinnedUnfunded: c, openFunding: { status: 'APPROVED', proposedByViewer: false }, viewerRole: 'super_admin' })).toMatchObject({ kind: 'CONFIRM_FUNDING', viewerCan: true });
    expect(coreSwapFundingStep({ ...base, fundedUncredited: c, viewerRole: 'super_admin' })).toMatchObject({ kind: 'PREPARE_BATCH', viewerCan: true });
    expect(coreSwapFundingStep({ ...base, fundedUncredited: c, viewerRole: 'internal_operator' })).toMatchObject({ kind: 'PREPARE_BATCH', viewerCan: false });
  });
  it('never offers prepare when nothing is funded, and shows nothing pending once everything is credited', () => {
    expect(coreSwapFundingStep({ ...base, candidates: c, viewerRole: 'super_admin' }).kind).toBe('PROPOSE_BACKING');
    expect(coreSwapFundingStep({ ...base, viewerRole: 'super_admin' })).toMatchObject({ kind: 'NONE', viewerCan: false });
  });
  it('reports NOT_RELEASED and UNKNOWN instead of zero', () => {
    expect(coreSwapFundingStep({ ...base, released: false, candidates: c, viewerRole: 'super_admin' })).toMatchObject({ kind: 'NOT_RELEASED', viewerCan: false });
    expect(coreSwapFundingStep({ ...base, released: null, viewerRole: 'super_admin' }).kind).toBe('UNKNOWN');
    expect(coreSwapFundingStep({ ...base, candidates: null, viewerRole: 'super_admin' }).kind).toBe('UNKNOWN');
  });
});

describe('program backing database change', () => {
  const applied = 'drizzle/migrations/0077_core_swap_vault_v2_program_backing.sql';
  const sql = readFileSync(applied, 'utf8');
  it('is applied once, byte-identical to the release copy, and redefines no existing function', () => {
    expect(readdirSync('drizzle/migrations').filter(f => /backing/i.test(f))).toEqual([applied.split('/').pop()]);
    expect(sql).toBe(readFileSync('docs/security/review-only/core-swap-vault-v2-backing.release-20261215.sql', 'utf8'));
    expect(sql).not.toMatch(/CREATE OR REPLACE|DROP |ALTER TABLE public\.(?!reward_program_backings)/);
    expect(sql).toContain('u.email_confirmed_at IS NOT NULL');
  });
  it('is service-only, Mainnet-only, and never flips the flag outside the confirmed path', () => {
    expect(sql).toMatch(/REVOKE ALL ON FUNCTION[^;]+FROM PUBLIC, anon, authenticated;/);
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');
    expect(sql).not.toMatch(/GRANT[^;]+TO (anon|authenticated)/);
    expect(sql.match(/funding_verified = true/g)).toHaveLength(1);
    expect(sql).toContain("(p_chain->>'chainId') IS DISTINCT FROM '677'");
    expect(sql).not.toMatch(/total_points\s*=/);
  });
});
