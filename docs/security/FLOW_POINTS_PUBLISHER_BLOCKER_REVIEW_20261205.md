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

## Correction addendum (02:45 UTC, after commit 611a98a0)
Defect: `readReadinessDb` filtered `chain_id !== 6770` (a typo for 677). It also read unfunded rows with a single `.limit(10000)` request, which the 1,000-row Data API default truncates, and it truncated wei with `split('.')`.

| Unfunded aggregate | Before (611a98a0) | After |
|---|---|---|
| Shown as "Earned, unfunded" | 14,853 (single lump) | split below |
| V1-round payable deficit (chain 677, non-V2) | included in lump | **0** |
| Vault V2 destination (chain 677) | included in lump | **10,642**: 9,003 post-cutover VERIFIED Core Swap; 499 pre-cutover VERIFIED Core Swap; 515 PENDING Core Swap; 625 PENDING unattributed |
| Other chains (968 testnet) | wrongly counted | 3,786, excluded and labelled |
| Unknown chain (non-signup) | wrongly counted | 425, excluded and labelled |

The earlier text calling 9,003 "the" unfunded figure is correct only for verified post-cutover V2 Core Swap. None of it is V1 payable, and V1 and V2 are never mixed.

Fixes:
- `classifyUnfunded`: only chain 677 counts as Mainnet. A row with no chain counts only for the source-approved signup reasons; every other row is excluded and labelled. V2 destinations are reported separately.
- `pageAll`: pages through results 1,000 rows at a time with a bound. An error or exceeding the bound returns UNKNOWN.
- `weiToWholeFlow`: exact BigInt conversion. Fractional or malformed values return UNKNOWN.
- GET remains SELECT/eth_call-only with `persistBatch:false` (`buildSettlement` persists only when `persistBatch !== false`). It is behind `requireAdmin`, and a failed read becomes UNKNOWN.
- Round #4 still shows as EXPIRED_UNCLAIMED_ROUND.

Tests: the negative tests cover chains 677, 968, 56, 6770 and null, plus V2 separation, wei precision and pagination truncation. No live DB writes.
