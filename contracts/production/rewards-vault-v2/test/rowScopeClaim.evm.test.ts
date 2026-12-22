/**
 * Local-only end-to-end proof for the row-scoped Vault V2 gate (2026-12-23): real reconciliation code over a
 * fixture shaped like the live case (accounts with stored-balance discrepancies, 94 verified funded awards,
 * 8,906 FLOW), then creditBatch + claim on an in-memory EVM running the frozen vault. No network, no keys.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { createVM } from '@ethereumjs/vm';
import { Account, createAddressFromString, bytesToHex, hexToBytes } from '@ethereumjs/util';
import { encodeDeployData, encodeFunctionData, decodeFunctionResult } from 'viem';
import { compile } from '../scripts/compile.mjs';
import { scanEligibleVaultSources, type VaultSourceRow } from '@/lib/rewards/vaultV2Allocator.server';
import { canonicalVaultSnapshot, selectBoundedVaultSources } from '@/lib/rewards/vaultV2Allocator';
import { loadVaultAccountReconciliation } from '@/lib/rewards/vaultV2Reconciliation.server';
import { vaultRowGate } from '@/lib/rewards/vaultV2RowEligibility';

type Row = Record<string, any>;
const uid = (i: number) => `00000000-0000-4000-8000-${i.toString().padStart(12, '0')}`;
const wallet = (i: number) => `0x${(0xa000 + i).toString(16).padStart(40, '0')}`;
const CUTOVER = '2026-11-02T00:00:00Z';
const unit = 10n ** 18n;
const A = uid(1), B = uid(2), C = uid(3), D = uid(4), E = uid(5);
let seq = 0;
const ledger: Row[] = [];
const swap = (user: string, points: number, extra: Row = {}) => {
  const n = ++seq, id = uid(1000 + n);
  ledger.push({ id, user_id: user, reason: 'CORE_SWAP', points, chain_id: 677, created_at: '2026-12-10T00:00:00Z', activity_key: `swap:${n}`, tx_hash: null, source_log_index: null, verified_usd: points + 0.5, day_key: '2026-12-10', metadata: {}, reservation_id: uid(5000 + n), funding_state: 'FUNDED', provenance_state: 'VERIFIED', ...extra });
  return id;
};
const src = (id: string, w?: string): VaultSourceRow => { const l = ledger.find(r => r.id === id)!; return { id, user_id: l.user_id, economic_award_id: `econ:${id}`, wallet: w ?? walletOf[l.user_id]!, points: l.points, program_id: 'CORE_SWAP', destination: 'VAULT_V2', created_at: l.created_at, policy_version: 'FLOW_POINTS_V2' }; };
const walletOf: Record<string, string> = { [A]: wallet(1), [B]: wallet(2), [C]: wallet(3), [D]: wallet(4), [E]: wallet(5) };

// First batch (already credited before the fix): 8 awards, one wallet, 285 FLOW.
const credited = [...Array.from({ length: 7 }, () => swap(D, 35)), swap(D, 40)];
// The 94 pending awards: 66 + 27 + 1 = 94 rows, 5,198 + 3,602 + 106 = 8,906 points.
const aRows = [...Array.from({ length: 65 }, () => swap(A, 78)), swap(A, 128)];
const bRows = [...Array.from({ length: 26 }, () => swap(B, 138)), swap(B, 14)];
const cRows = [swap(C, 106)];
// Rows that must stay held even if they were ever offered as a source.
const heldProvenance = swap(A, 354, { provenance_state: 'PENDING_REVIEW' });
const duplicate = swap(A, 78, { activity_key: 'swap:9' });               // same evidence as an earlier A award
const testnet = swap(A, 500, { chain_id: 968 });
const underMinimum = swap(B, 4, { verified_usd: 4.2 });
const overPriced = swap(B, 50, { verified_usd: 20 });
const verifiedUnfunded = swap(C, 60, { funding_state: 'UNFUNDED', reservation_id: null }); // never emitted by canonical SQL
// Account whose ONLY history difference is BOT Testnet points once added to its stored profile total.
const eMainnet = [swap(E, 40), swap(E, 60)];
const eTestnet = swap(E, 3786, { chain_id: 968 });

const profiles: Row[] = [
  { id: A, created_at: '2026-09-01T00:00:00Z', flow_points: 7000, points_self: 7000, points_referral_signup: 0, wallet_address: walletOf[A] },
  { id: B, created_at: '2026-09-01T00:00:00Z', flow_points: 3268, points_self: 3268, points_referral_signup: 0, wallet_address: walletOf[B] },
  { id: C, created_at: '2026-09-01T00:00:00Z', flow_points: 216, points_self: 216, points_referral_signup: 0, wallet_address: walletOf[C] },
  { id: D, created_at: '2026-09-01T00:00:00Z', flow_points: 285, points_self: 285, points_referral_signup: 0, wallet_address: walletOf[D] },
  { id: E, created_at: '2026-09-01T00:00:00Z', flow_points: 100 + 3786, points_self: 100 + 3786, points_referral_signup: 0, wallet_address: walletOf[E] },
];

function fakeDb(sources: VaultSourceRow[]) {
  const tables: Record<string, Row[]> = { flow_points_ledger: ledger, profiles };
  const from = (table: string) => {
    let rows = [...(tables[table] ?? [])]; let lim = 1000;
    const q: any = {
      select: () => q,
      in: (col: string, vals: string[]) => { rows = rows.filter(r => vals.includes(r[col])); return q; },
      order: (col: string) => { rows.sort((a, b) => (a[col] < b[col] ? -1 : 1)); return q; },
      gt: (col: string, v: string) => { rows = rows.filter(r => r[col] > v); return q; },
      limit: (n: number) => { lim = Math.min(n, 1000); return q; },
      then: (res: (v: unknown) => void) => res({ data: rows.slice(0, lim), error: null }),
    };
    return q;
  };
  const rpc = async (_name: string, args: { p_after: string | null; p_limit: number }) => {
    const all = [...sources].sort((a, b) => a.id.localeCompare(b.id));
    return { data: all.filter(r => !args.p_after || r.id > args.p_after).slice(0, args.p_limit), error: null };
  };
  return { from, rpc } as never;
}
const MAX = 10_000n * unit;
const pending = () => [...aRows, ...bRows, ...cRows].map(id => src(id));
const sum = (rows: { points: number }[]) => rows.reduce((t, r) => t + r.points, 0);

describe('row-scoped gate over real reconciliation', () => {
  it('accounts with unrelated stored-balance discrepancies no longer veto their 94 verified funded awards (exactly 8,906)', async () => {
    const recon = await loadVaultAccountReconciliation(fakeDb([]), [A, B, C]);
    expect(recon.map(r => r.classification).sort()).toEqual(['UNEXPLAINED_NEGATIVE_DIFFERENCE', 'UNEXPLAINED_POSITIVE_DIFFERENCE', 'UNEXPLAINED_POSITIVE_DIFFERENCE']);
    const r = await scanEligibleVaultSources(fakeDb(pending()), MAX);
    expect(r.eligible).toHaveLength(94);
    expect(sum(r.eligible)).toBe(8906);
    expect(new Set(r.eligible.map(x => x.user_id)).size).toBe(3);
    expect(r.audit).toEqual({ scannedRows: 94, eligibleRows: 94, eligiblePoints: 8906, eligibleRowsWithAccountHistoryDiscrepancy: 94, accountsWithHistoryDiscrepancy: 3, heldRowNotIndividuallyVerified: 0, heldWalletBindingMismatch: 0, heldReconciliationMissing: 0 });
    expect(JSON.stringify(r.audit)).not.toMatch(/0x|0000-4000/); // counts only
  });
  it('held provenance, duplicate evidence, testnet, under-minimum and over-priced rows stay held and add nothing', async () => {
    const offered = [...pending(), ...[heldProvenance, duplicate, testnet, underMinimum, overPriced].map(id => src(id))];
    const r = await scanEligibleVaultSources(fakeDb(offered), MAX);
    expect(r.eligible).toHaveLength(94);
    expect(sum(r.eligible)).toBe(8906);
    expect(r.audit.heldRowNotIndividuallyVerified).toBe(5);
    for (const id of [heldProvenance, duplicate, testnet, underMinimum, overPriced]) expect(r.eligible.some(x => x.id === id)).toBe(false);
  });
  it('a source whose wallet differs from the current binding is held; the rest of that account still passes', async () => {
    const offered = pending().map(s => (s.id === cRows[0] ? { ...s, wallet: wallet(99) } : s));
    const r = await scanEligibleVaultSources(fakeDb(offered), MAX);
    expect(r.eligible).toHaveLength(93);
    expect(sum(r.eligible)).toBe(8906 - 106);
    expect(r.audit.heldWalletBindingMismatch).toBe(1);
  });
  it('only canonical SQL sources can be selected: a verified but unfunded ledger row is never added by reconciliation', async () => {
    const r = await scanEligibleVaultSources(fakeDb(pending()), MAX);
    expect(r.eligible.some(x => x.id === verifiedUnfunded)).toBe(false);
    expect(r.eligible.every(x => pending().some(p => p.id === x.id))).toBe(true);
  });
  it('a history difference caused only by BOT Testnet points does not block verified chain-677 awards, and the testnet row is never a source', async () => {
    const [e] = await loadVaultAccountReconciliation(fakeDb([]), [E]);
    expect(e!.classification).toBe('UNEXPLAINED_POSITIVE_DIFFERENCE');
    const r = await scanEligibleVaultSources(fakeDb([...eMainnet, eTestnet].map(id => src(id))), MAX);
    expect(r.eligible.map(x => x.id).sort()).toEqual([...eMainnet].sort());
    expect(sum(r.eligible)).toBe(100);
    expect(r.audit.heldRowNotIndividuallyVerified).toBe(1);
  });
  it('missing reconciliation never passes the shared gate', () => {
    expect(vaultRowGate(undefined, { id: 'x', wallet: wallet(1) })).toBe('RECONCILIATION_MISSING');
    expect(vaultRowGate({ userId: A, classification: 'MATCH', eligibleRowIds: ['x'], wallet: null }, { id: 'x', wallet: wallet(1) })).toBe('WALLET_BINDING_MISMATCH');
    expect(vaultRowGate({ userId: A, classification: 'MATCH', eligibleRowIds: [], wallet: wallet(1) }, { id: 'x', wallet: wallet(1) })).toBe('ROW_NOT_INDIVIDUALLY_VERIFIED');
    expect(vaultRowGate({ userId: A, classification: 'UNEXPLAINED_POSITIVE_DIFFERENCE', eligibleRowIds: ['x'], wallet: wallet(1).toUpperCase().replace('0X', '0x') }, { id: 'x', wallet: wallet(1) })).toBe('ELIGIBLE');
  });
});

describe('second batch after the credited 285: publisher credit and recipient claims on a local EVM', () => {
  const admin = '0x0000000000000000000000000000000000000001', publisher = '0x0000000000000000000000000000000000000002', stranger = '0x0000000000000000000000000000000000000009';
  const mock = `// SPDX-License-Identifier: MIT
pragma solidity 0.8.20;
contract Token { mapping(address=>uint) public balanceOf; uint8 public decimals=18;
function mint(address a,uint n) external {balanceOf[a]+=n;}
function transfer(address a,uint n) external returns(bool) {balanceOf[msg.sender]-=n;balanceOf[a]+=n;return true;}}
`;
  let vm: any, token: string, vault: string, abi: any, tokenAbi: any;
  const call = (from: string, to: string | undefined, data: string) => vm.evm.runCall({ caller: createAddressFromString(from), ...(to ? { to: createAddressFromString(to) } : {}), data: hexToBytes(data as any), gasLimit: 30_000_000n, block: { header: { timestamp: 20n * 86400n + 1n, number: 1n, gasLimit: 30_000_000n, coinbase: createAddressFromString(admin), baseFeePerGas: 0n, prevRandao: new Uint8Array(32), difficulty: 0n } } });
  const send = async (name: string, args: any[], from: string, to = vault, a = abi) => call(from, to, encodeFunctionData({ abi: a, functionName: name, args }));
  const ok = async (name: string, args: any[], from: string, to = vault, a = abi) => { const r = await send(name, args, from, to, a); expect(r.execResult.exceptionError?.error).toBeUndefined(); return r; };
  const bad = async (name: string, args: any[], from: string) => expect((await send(name, args, from)).execResult.exceptionError).toBeDefined();
  const read = async (name: string, args: any[] = [], to = vault, a = abi) => decodeFunctionResult({ abi: a, functionName: name, data: bytesToHex((await ok(name, args, admin, to, a)).execResult.returnValue) }) as bigint;

  beforeAll(async () => {
    const compiled = compile({ 'Token.sol': { content: mock } });
    abi = compiled['FlowRewardsVaultV2.sol'].FlowRewardsVaultV2.abi; tokenAbi = compiled['Token.sol'].Token.abi;
    vm = await createVM();
    for (const a of [admin, publisher, stranger, ...Object.values(walletOf)]) await vm.stateManager.putAccount(createAddressFromString(a), new Account(0n, 10n ** 30n));
    const t = await call(admin, undefined, encodeDeployData({ abi: tokenAbi, bytecode: `0x${compiled['Token.sol'].Token.evm.bytecode.object}` })); token = t.createdAddress.toString();
    const v = await call(admin, undefined, encodeDeployData({ abi, bytecode: `0x${compiled['FlowRewardsVaultV2.sol'].FlowRewardsVaultV2.evm.bytecode.object}`, args: [token, admin, publisher] })); vault = v.createdAddress.toString();
    await ok('mint', [vault, 1_010_000n * unit], admin, token, tokenAbi); await ok('setLimits', [10_000n * unit, 10_000n * unit], admin); await ok('unpause', [], admin);
  }, 120_000);

  it('credits 94 awards to 3 distinct wallets once, recipients claim, nothing is paid twice', async () => {
    // Batch 1 (historical): the 8 awards / 285 FLOW already credited to one wallet.
    const first = canonicalVaultSnapshot(credited.map(id => src(id)), CUTOVER, 1_010_000n * unit, 10_000n * unit, 10_000n * unit);
    expect(first.total).toBe(285n * unit);
    await ok('creditBatch', [first.batchId, first.wallets, first.amounts], publisher);
    expect(await read('claimable', [walletOf[D]])).toBe(285n * unit);

    // Batch 2: allocated awards are no longer canonical sources; the scan yields exactly the 94 pending awards.
    const live = { free: await read('freeBalance'), cap: await read('batchCap'), daily: 10_000n * unit - 285n * unit };
    const max = [live.free, live.cap, live.daily].reduce((a, b) => (a < b ? a : b));
    const scan = await scanEligibleVaultSources(fakeDb(pending()), max);
    const selected = selectBoundedVaultSources(scan.eligible, max);
    const snap = canonicalVaultSnapshot(selected, CUTOVER, live.free, live.cap, live.daily);
    expect(snap.sourceIds).toHaveLength(94);
    expect(snap.total).toBe(8906n * unit);
    expect(snap.wallets).toHaveLength(3);
    expect(snap.wallets.map((w: string) => w.toLowerCase())).not.toContain(walletOf[D]);
    expect(snap.sourceIds.some((id: string) => credited.includes(id))).toBe(false);
    // Stable snapshot: a second independent scan produces the identical immutable batch.
    const again = canonicalVaultSnapshot(selectBoundedVaultSources((await scanEligibleVaultSources(fakeDb(pending()), max)).eligible, max), CUTOVER, live.free, live.cap, live.daily);
    expect(again.batchId).toBe(snap.batchId);
    expect(again.amounts).toEqual(snap.amounts);
    expect(snap.batchId).not.toBe(first.batchId);

    // Only the publisher can credit; an Ops administrator or stranger cannot.
    await bad('creditBatch', [snap.batchId, snap.wallets, snap.amounts], admin);
    await bad('creditBatch', [snap.batchId, snap.wallets, snap.amounts], stranger);
    expect(await read('claimable', [walletOf[A]])).toBe(0n); // no claim before credit
    await bad('claim', [], walletOf[A]!);
    await ok('creditBatch', [snap.batchId, snap.wallets, snap.amounts], publisher);
    // Recovery / retry of the same immutable batch can never credit again.
    await bad('creditBatch', [snap.batchId, snap.wallets, snap.amounts], publisher);
    await bad('creditBatch', [first.batchId, first.wallets, first.amounts], publisher);
    expect(await read('totalLiabilities')).toBe((285n + 8906n) * unit);

    const expected: Record<string, bigint> = { [A]: 5198n, [B]: 3602n, [C]: 106n, [D]: 285n };
    for (const [user, points] of Object.entries(expected)) {
      const w = walletOf[user]!;
      expect(await read('claimable', [w])).toBe(points * unit);
      await bad('claim', [], stranger);
      await ok('claim', [], w);
      expect(await read('balanceOf', [w], token, tokenAbi)).toBe(points * unit);
      await bad('claim', [], w); // nothing left: no double claim
    }
    expect(await read('totalLiabilities')).toBe(0n);
    // Once allocated, the same awards are gone from the canonical source and nothing further is selectable.
    expect((await scanEligibleVaultSources(fakeDb([]), max)).eligible).toEqual([]);
  }, 120_000);
});
