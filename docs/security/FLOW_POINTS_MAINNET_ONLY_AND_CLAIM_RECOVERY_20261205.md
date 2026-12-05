# BOT Mainnet-only FLOW Points and claim recovery — 2026-12-05

PRIVATE review evidence. Code/testing/read-only diagnostics only. No live migration, ledger rewrite, budget/funding/program change, transaction, signature, release, publication or deployment occurred. This is not financial authorization or independent certification.

## Fresh facts

BOT RPC independently returned chain 677. At block 32,613,782: epochCount 4; distributor unpaused; lifetime claimed 1,133 FLOW; campaign budget 2,002,011 FLOW. Epoch 4 has allocation **1,090 FLOW / 11 leaves**, claimed 0, cancelled false, released false. All eleven live isClaimed reads were false. Window ended 2026-11-27 18:00 UTC; the original immutable root remains on chain. Expiry does not erase settled accounting or release its obligation.

Fresh aggregate SQL (no emails, wallets, account identifiers or transaction identifiers):
- Mainnet swap rows: 1,022 FUNDED EXCEPTION_APPROVED points (9 rows), 35 FUNDED PENDING points (7), 1,140 UNFUNDED PENDING points (19), 9,502 UNFUNDED VERIFIED points (109).
- Testnet 968: 3,786 UNFUNDED PENDING points (10). These are not Mainnet earnings or payable capacity.
- All V2 destination records: 156 awards / 12,102 points, across programs and evidence states. This aggregate is **not** verified, funded or credited capacity and must not be added to V1.
- Approvals: 11 CONFIRMED / 1,090 points, one APPROVED / 100, one PROPOSED / 100.
- Automatic approval enabled, unsuspended, selected programs `[]`: it approves nothing. No live selection was changed.

The earlier 9,003 post-cutover snapshot is not substituted for these fresh totals. The 9,502 figure covers all Mainnet VERIFIED UNFUNDED swap rows, not solely accepted V2-destination rows. Vault token balance is not award reservation or credit.

## Targeted corrections

1. Authoritative daily swap usage now explicitly filters `chain_id = 677`, VERIFIED provenance and core-swap reasons, with complete ordered pages. Testnet same-wallet/day awards cannot consume the application's Mainnet daily cap. Referral qualification reads are similarly Mainnet-only and fail closed.
2. V3/V4 ingestion checks actual `eth_chainId = 0x2a5`, requested transaction identity, canonical block hash/number and matching receipt/transaction; the existing routing/event/finality/server-pricing gates remain. Browser USD and chain hints do not establish earnings. Replay uniqueness remains unchanged.
3. Reconciliation rejects unknown/non-Mainnet core swaps and explicit non-Mainnet signup labels; unsupported or held evidence cannot become eligible. Personal and solvency readers also match VERIFIED ledger rows to stored canonical activities: exact activity/log, chain, wallet, positive amount, SWAP_EXECUTED, CONFIRMED, approved Router V3/V4 evidence source. Funding queue rejects mismatches. Historical exception decisions remain subject to their separate audited policy; nothing was promoted or retroactively rewritten.
4. Daily usage, referral evidence, personal progression, solvency, approval lists and funding queue use complete ordered pagination past 1,000. Failed/missing pages or the 100,000-row bound raise unavailable/UNKNOWN, not partial financial totals. Existing keyset V2 source scans remain intact.
5. Personal recorded totals no longer use potentially contaminated profile lifetime points. Signup totals use source-attributed funded signup evidence. V1 capacity and V2 pending/funded-recorded stages are separate; a V2 record is not a V1 leaf or a live credit.
6. Legacy off-chain claim/conversion endpoints return authenticated 410 regardless of the old environment override. Only canonical on-chain wallet claims pay FLOW.
7. The solvency GET explicitly passes `persistBatch:false`, as do existing payout/approval read paths. Read-only checks do not freeze a batch. Post-confirmation preparation remains explicit and prepare-only; manual publisher signing and receipt confirmation are preserved.
8. Ops explicitly warns when no programs are selected and provides selection review controls without a live save path. A service-only, bound-super-admin, stale-review-checked, audited program-selection function is included **only in the unapplied SQL draft**. No activation, budget change or silent program enrollment.
9. Opt-in in-app claim-window reminders use verified CLAIMABLE rounds and current windows only, at seven-day/48-hour thresholds. No email, background transaction or points-based fabricated notice. Existing Claim All still sends and confirms one transaction per round; Vault V2 remains separate.

Economics unchanged: $5 minimum, one point per whole verified USD, 1,000 daily Mainnet swap cap; historical epochs ≤3 retain the 1,000 minimum, new approved epochs ≥4 retain the positive-amount minimum.

## Unapplied database safeguard — real blocker

`docs/security/review-only/mainnet-rewards-hardening.sql` is NOT a live migration. It prepares:
- matching chain-677 isolation in the serialized PostgreSQL daily cap;
- a zero-to-positive review-row UPDATE fence;
- stricter V2 canonical-source kind/source/positive-amount predicates;
- service-only explicit audited program selection without enabling automation or changing budgets.

The SQL is tested in a disposable local PostgreSQL fixture, not against Cloud. It deliberately fails on unexpected live function text. Existing live protections remain, but these additional database defenses are **not deployed**; code cannot claim a complete database-layer fix before separately reviewed application. No raw historic deletion/update is proposed.

## Epoch 4 recovery remains BLOCKED

`scripts/rewards/epoch4RecoveryHarness.ts` is isolated, non-executable preparation. Every result has `executable:false`. It checks exact 1,090 FLOW/11 recipients, immutable source digest, Merkle proofs, live claimed-state availability, canonical successful release receipt/epoch/distributor/amount, released remainder, and separate-person review. Its in-memory fence tests uniqueness but is expressly NOT durable production accounting.

Current live state is unreleased, with no authorized canonical release receipt. No recovery-ready verdict or settlement deduction was produced from production. A future recovery needs separately reviewed durable atomic V1/V2 fencing and accounting, immutable exact source, fresh claim-state proof, two-person financial review, then owner-wallet manual steps. No button, RPC, signer, calldata or production executor was added. The existing private `EPOCH4_RECOVERY_PREPARATION_20261205.md` remains applicable. Do not announce epoch 4 as claimable.

## Validation

- Earlier focused reward/activity checks: 805/805 across 83 files.
- Retired endpoints + reconciliation + reminder focused checks: 26/26.
- Disposable PostgreSQL safeguard tests: PASS (Mainnet daily-cap isolation, 1,000 cap, replay uniqueness, zero-point hold, V2 source spoof rejection, program RBAC). No Cloud writes.
- Authenticated real `/earn` progression returned 200, readable chain and no claim button for an unfunded account; zero browser page errors. No account details are included here.
- Actual claim-reminder control inspected at 320/360/390/430/1280 widths: no horizontal overflow. Signed-out progression and both legacy write endpoints return 401. No live financial flow was executed.
- Latest preview build/typecheck: build OK. BNB source/emitted publication embargo guard PASS; no BNB activation. AutoTrade source and scheduler untouched.
- Final full regression: **3,907/3,907 tests across 320 files**, exit 0 (181.41s). Final authenticated `/earn` recheck after all source changes: 200, readable chain, no fabricated claimability; mobile/desktop and unauthorized checks pass.

## Remaining authorization/dependency holds

Reviewed database draft application; program-specific verified backing and explicit program selection; completion of two-person pending review; exact receipt-confirmed publisher credit/publication; epoch-4 release/reissue and durable recovery accounting approval; production publication. None is implicitly authorized by this implementation. Physical wallet claim confirmation and funded pending→published/credited→claimed flow remain unverified because executing them is expressly forbidden.
