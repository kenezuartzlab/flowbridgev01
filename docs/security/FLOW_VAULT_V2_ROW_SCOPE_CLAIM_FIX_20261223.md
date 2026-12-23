# Vault V2 row-scoped eligibility fix — 2026-12-23 (PRIVATE)

Status: code fix committed to the project (preview). Database function change PREPARED, NOT APPLIED.
Public app: NOT published (still at commit 49023d8c, 2026-12-14). No on-chain write, signature, funding record,
reservation, credit or claim was made. All live reads were SELECT / eth_call only. No account, wallet or email
identifier appears in this report.

## 1. What was wrong

94 verified, funded BOT Mainnet (677) CORE_SWAP awards worth 8,906 FLOW across 3 accounts were never selected
into a Vault V2 batch, so Ops showed nothing to prepare and the recipients had nothing to claim.

Cause: the batch selection required the *whole account* to reconcile cleanly against its stored profile points
total (`MATCH` / `EXPLAINED_DIFFERENCE`). All three accounts carry an old, unrelated difference between the stored
total and the ledger, so every one of their awards was dropped — even though each award is individually verified.

The same account-wide condition exists in three places:

| # | Place | Before | Now |
|---|-------|--------|-----|
| 1 | `src/lib/rewards/vaultV2Allocator.server.ts` — `scanEligibleVaultSources` (line 46) | account classification AND row AND wallet | row AND wallet (`vaultRowGate`) |
| 2 | `src/lib/rewards/vaultV2Publisher.server.ts` — `reviewVaultPublisher` (line 27) | same | same shared `vaultRowGate` |
| 3 | Live database function `reserve_vault_v2_new_awards` | same | **unchanged live — draft prepared (section 5)** |

Item 3 was not in the original diagnosis. A code-only fix is therefore not sufficient: with only 1 and 2 changed,
Prepare would select the 94 awards and the database would reject the reservation
("canonical account reconciliation missing"). Nothing would be paid wrongly, but nothing would be paid either.

## 2. Read-only reproduction against live data (2026-12-22 ~19:00 UTC)

Service-level replay of the real reconciliation code over a private read-only copy of the ledger and profiles,
with the canonical CORE_SWAP source query (identical joins/filters to `vault_v2_canonical_sources`, minus the
`auth.users` join the sandbox role cannot read — count matched the service figure exactly: 94 / 8,906 / 3).

| Account | Classification | Sources | Points | Row individually verified | Wallet matches | Passed old gate |
|---|---|---|---|---|---|---|
| 1 | UNEXPLAINED_POSITIVE_DIFFERENCE | 1 | 106 | 1 | 1 | 0 |
| 2 | UNEXPLAINED_NEGATIVE_DIFFERENCE | 27 | 3,602 | 27 | 27 | 0 |
| 3 | UNEXPLAINED_POSITIVE_DIFFERENCE | 66 | 5,198 | 66 | 66 | 0 |
| **Total** | | **94** | **8,906** | **94** | **94** | **0** |

Rejection reasons: classification 94 / 94. Row not individually verified 0. Wallet mismatch 0. Other 0.

History detail (aggregates): stored vs ledger-verified 156 vs 106 (+50); 3,368 vs 3,702 (−334);
7,100 vs 6,838 (+262, with 354 points of separately provenance-held rows that remain excluded).
None of these differences involve the 94 awards themselves.

Replay with the patched code: scanned 94, eligible 94, 8,906 points, 3 wallets (5,198 / 3,602 / 106),
held 0. Exactly 94 / 8,906 — nothing more. 8,906 FLOW is under the live batch limit (10,000), daily remaining
(10,000) and free vault balance (1,006,617 FLOW at block 34,642,090), so it fits in one batch.

## 3. The fix (minimal)

- New pure module `src/lib/rewards/vaultV2RowEligibility.ts`: `vaultRowGate` returns ELIGIBLE only when the award
  id is in the account's individually verified ledger rows AND the currently bound wallet equals the source wallet.
  The account-wide classification is recorded as counts only.
- Allocator and publisher review both call it. Nothing else changed: canonical SQL sources, identity, funding,
  V1/V2 economic-award fence, caps, snapshot hashing, signing and ingestion are untouched.
- A row lacking individually verified evidence stays held (testnet, provenance-held, duplicate evidence,
  under-minimum, over-priced). Stored profile balances are never used as a source.
- Audit: the scan returns and logs `vault_v2_row_scope` counts (scanned, eligible, eligible despite account-history
  discrepancy, accounts with discrepancy, held by reason). No identifiers.
- Old credited batches are not re-signed or altered.

## 4. Test proof

- `contracts/production/rewards-vault-v2/test/rowScopeClaim.evm.test.ts` — 7 / 7 pass. Real reconciliation code;
  three accounts with stored-balance discrepancies pass exactly 94 awards / 8,906; held-provenance, duplicate,
  testnet 968, under-$5 and over-priced rows held; wrong wallet held; verified-but-unfunded row never selectable
  (not a canonical source); testnet-only history difference does not block chain-677 awards; then on a local
  in-memory EVM running the frozen vault: first batch 8 awards / 285 FLOW credited, second batch 94 awards /
  8,906 FLOW to 3 distinct wallets, identical snapshot on re-scan, non-publisher cannot credit, batch replay
  rejected, each recipient claims exactly its amount once, liabilities end at 0.
- `scripts/rewards/vault-v2-local-concurrency.py` on a disposable local PostgreSQL with the draft applied — all
  stages PASS, including the new stage: unverified row, wrong wallet, wrong account and missing classification
  rejected; verified row with account-history discrepancy reserved once and audited by count; 8-way concurrent
  reservation still yields one batch; publisher two-account permission, single signing intent, recovery and
  single credit stages unchanged and PASS. With `VAULT_ROW_SCOPE=0` (current live function) all stages PASS.
- Full suite, typecheck, build and BNB Swap release firewall: see section 8.

## 5. Prepared database change (NOT applied — needs owner authorization)

`docs/security/review-only/vault-v2-row-scoped-reservation.sql`
SHA-256 `b26e2a2117117ff08bbd11ff7efe23b02df9e1063110172f18a94d741f37c17c`

It replaces only the function body of `reserve_vault_v2_new_awards`. Diff versus the live definition read on
2026-12-22: (a) the per-award check drops `classification IN ('MATCH','EXPLAINED_DIFFERENCE')` and keeps
"award id listed as individually verified" + "wallet matches" + "account present with a recorded classification";
(b) the existing audit event gains aggregate `rowScope` counts. Installing it reads and changes no data, changes no
budget, ceiling, funding record or table, and keeps service-only execution.

Effect of applying it while the public app is still on 49023d8c: none — the published code still filters on the
account classification before it ever calls the function.

## 6. Already-credited recipients (read-only chain check, block 34,642,090)

Vault unpaused; liabilities 1,388 FLOW; free 1,006,617 FLOW. Of 15 credited wallet entries across the 3 credited
batches, 2 have claimed (1,214 and 781 FLOW) and 13 have not. The latest batch's single recipient has
**285 FLOW claimable on chain right now, 0 claimed**. Sum of unclaimed credits = 1,388 = on-chain liabilities.

Claim panel (`FlowRewardsVaultV2Panel`): the Claim button appears only when the person is signed in, their bound
wallet is the credited wallet, the vault status endpoint reports enabled, and the on-chain read succeeds and shows
a balance above zero. It never shows Claim for uncredited points. No defect was demonstrated in the claim flow, so
it was not changed. One unconfirmed observation, not changed: if the on-chain read fails, the panel says the
rewards wallet "is not active yet" rather than "could not be read".

## 7. Publication status

- Public app: commit 49023d8c (2026-12-14). Unpublished: 1cb1b1cd (the four requested security fixes) and this fix.
- The unpublished difference contains no BNB Swap or AutoTrade files; both were already in the published commit,
  BNB Swap excluded by the build firewall and AutoTrade public OFF. The firewall passes on this commit.
- Publishing ships the whole current project; I found no way to publish only this fix. An isolated draft would
  share the same database and still has to be merged before it can go live.
- `verified_queue_enabled` is ON: once BOTH the database change is applied AND this code is published, the existing
  scheduled prepare-only queue may prepare the 94-award batch by itself (no signing; publisher still signs
  manually). Until then nothing is prepared automatically.

## 8. Validation results

Full suite: 330 files, 3,982 / 3,982 tests passed (2026-12-22 19:09 UTC). Typecheck/build check: OK.
Focused: 7 / 7 (row-scope end-to-end). Local DB: all stages PASS in both modes. BNB Swap embargo guard: PASS.

## 9. Single next authorized sequence

1. Owner authorizes applying the prepared database change (section 5) as a versioned migration.
2. Owner authorizes publishing (ships 1cb1b1cd + this fix only; firewall re-checked at build).
3. Bound Super Admin: Ops → Vault V2 → Prepare batch → expect 94 awards / 8,906 FLOW / 3 wallets.
4. Bound Publisher: review, sign once, wait for receipt-confirmed credit. Never resend an unknown submission.
5. Recipients: Earn → Claim FLOW (one confirmation each, own wallet, own gas).

Still separate and untouched: 19 newer verified awards (671 PTS) are unfunded and need their own backing/funding;
3,786 testnet-968 pending points stay excluded; epoch-4 recovery; BNB Swap embargo; AutoTrade.

## Addendum — 2026-12-23 09:58 UTC: database change applied

- The row-scoped reservation function was applied as `drizzle/migrations/0078_vault_v2_row_scoped_reservation.sql` after Project monitoring confirmed that, without it, Prepare rejected every batch containing a history-discrepancy account.
- Read-only verification after apply: live `reserve_vault_v2_new_awards` carries the `ROW_SCOPED_V1` gate; execute is granted to the service role only (anon and authenticated: no). It is the only database function that referenced the account classification.
- No data, budgets, funding records, batches or reservations were changed. Nothing was prepared, signed, credited or published.
- Still account-scoped by existing policy and intentionally unchanged: V1 Merkle draft allocation (`rewardFundingPlan.ts`, `settlement*.ts`, `approvalQueue.ts`, `publicClaimPolicy.ts`) and the progress display flag (`rewardProgression.server.ts`).
