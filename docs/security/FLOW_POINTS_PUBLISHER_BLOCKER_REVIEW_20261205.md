# FLOW Points publisher/claim blocker review — 2026-12-05 (PRIVATE)

Base head `d1c073dd`. Read-only diagnostics only: no DB writes, chain writes, signing, funding, publication or app publish.

## Live evidence
BOT Mainnet 677, block 32,604,612 (2026-12-05 02:31:53 UTC), distributor V1 `0x7b805B036B22E2B71Ef5E8f7EA21D8791819b922`:
- epochCount 4 · campaignBudget 2,002,011 FLOW · totalClaimed 1,133 · totalReserved 1,090 · FLOW balance 2,498,867 · paused false · minPublishDelay 24 h
- Publisher `0x971E…3f94` holds PUBLISHER_ROLE; nonce latest 17 = pending 17 (no stuck tx)
- Epoch 1: 1/1 claimed · Epoch 2: 10/10 · Epoch 3: 1,122/1,122 · **Epoch 4: 1,090 allocated, 0 claimed, window 2026-10-28 18:00 → 2026-11-27 18:00 UTC — expired, not released**
- Vault V2 `0x91f7…9006` FLOW balance 1,008,005

Database (aggregates only):
- Batches: epochs 1–3 published; epoch 4 published batch (11 wallets, 1,090) + 3 retired drafts; no unretired unpublished batch
- Publish attempts: epochs 3 and 4 CONFIRMED_VERIFIED (nonces 4, 5); no unknown attempts; 1 renewal APPROVED
- Approvals: 11 CONFIRMED linked to epoch 4 (1,090); 1 APPROVED unlinked (100); 1 PROPOSED unlinked (100)
- Budgets: CORE_SWAP 1,057 reserved / 998,943 free, **funding_verified=false**; SIGNUP_BONUS 2,800 reserved, verified; REFERRAL_MILESTONE 0 reserved, unverified
- Auto approval: enabled, not suspended, **enabled_programs = {} (approves nothing)**; per-program auto funding OFF
- Vault V2: cutover accepted 2026-11-03 04:19 UTC; 156 earning-time V2 destinations (99 swap, 54 carryover, 3 signup); 2 batches CREDITED = 3,098 FLOW; legacy carryover snapshot CONFIRMED (1,473 verified + 1,325 goodwill, 11 wallets)
- Unfunded ledger: post-cutover verified CORE_SWAP 9,003 (143 rows, 6 users); pre-cutover CORE_SWAP 515 pending + 499 verified; unattributed pending 4,761; referral 75
- Routine funded-unallocated total: UNKNOWN from here (computed live by the Ops endpoint, needs a bound-wallet session)

## Verified causes
1. **Round #4 expired unclaimed.** 1,090 FLOW for 11 wallets was published and verified but nobody claimed before 2026-11-27. It stays reserved on chain, cannot be claimed and is excluded from re-proposal (double-pay protection counts it as settled). Recovery needs `releaseExpiredEpoch(4)` by BUDGET_MANAGER_ROLE, then a reviewed reissue of the same obligations in a new round. Both need owner authorization.
2. **New swap earnings are unfunded.** Since cutover, verified Core Swap awards go to Vault V2, but the CORE_SWAP program has funding_verified=false, so 9,003 earned points have no funded reservation and cannot be credited. The fix is a separate, authorized funding verification. Do not mark them funded in the database by hand.
3. **Automation approves nothing.** It is ON with an empty program list.
4. **Two-person review is waiting.** One 100 FLOW approval is waiting for confirmation, and one 100 FLOW proposal needs a second super admin.
5. **The Ops screen was misleading.** It hardcoded `securityAccepted:false`, which showed SECURITY BLOCKED even though no payout code path reads release acceptance. It also hardcoded "Automatic funding OFF".
6. **Held points vetoed whole accounts (C).** Any pending-review points excluded the account even when its routine subset came only from verified, funded, reserved, wallet-matched, non-exception, non-V2 rows.
- (B) Claim minimum is fine: live epochCount is 4, so new rounds are epoch 5+ with a 1-FLOW minimum. Epoch 3 keeps 1,000 and is fully claimed.
- (E) There is no unknown publish attempt and no nonce gap. PUBLIC_MAINNET_FLOW_CLAIMS=true, and claims still require an exact live root and an open window.

## Code fixes
- `src/lib/ops/payoutStatus.ts`: release acceptance is now `null` = "tracked separately, not a payout gate", and it no longer drives the next action.
- `src/lib/ops/payoutReadiness(.server).ts`: pure stages, one blocker and one next action, plus SELECT/eth_call-only readers. A failed read shows UNKNOWN.
- `/api/admin/payout-operations` GET returns `readiness`, using `persistBatch:false`.
- `PayoutOperations.tsx`: compact readiness panel and a real automation label.
- `approvalQueue.ts`: `reviewIndependent` is set only on the routine verified-funded subset. Held points are still excluded; they just no longer veto.
- Tests: `src/lib/ops/payoutReadiness.test.ts` (12).

## Operator steps (in order)
1. A super admin confirms the APPROVED 100 FLOW approval; a different super admin decides the PROPOSED one.
2. Owner decides on round #4: authorize `releaseExpiredEpoch(4)` (budget manager signs), then authorize reissuing the 11 obligations in a reviewed new round. A code change is needed so that released-and-unclaimed leaves stop counting as settled. Not done here, because it touches double-pay logic and needs approval first.
3. Owner decides whether to verify CORE_SWAP funding against the Vault V2 backing through the existing audited funding path, then the V2 publisher credits through the existing flow.
4. Optionally enable automation programs via the existing audited switch.

## Not done / needs authorization
Funding, budget changes, releasing an epoch, publishing a round, any signing or contract write, and the app production publish. The BNB Swap embargo is unchanged.
