# Round #4 expired-claim recovery — PREPARATION CHECKLIST ONLY (PRIVATE)
Status: **NOT AUTHORIZED.** No release, reissue, signing, settled-accounting change or executor is approved. Wallet addresses are intentionally omitted; use the stored batch.

## Verified read-only facts (BOT 677 block 32,605,455, 2026-12-05 02:42:25 UTC)
- [x] Distributor `0x7b80…b922`, epoch 4 root `0x1d650adc…928c` equals the stored, publication-verified batch root
- [x] allocation 1,090 FLOW · claimed 0 · released false · cancelled false · claimEnd 2026-11-27 18:00 UTC (past)
- [x] 11 stored leaves, 11 unique accounts, sum 1,090 FLOW, 11/11 Merkle proofs verify against the live root, 11/11 `isClaimed=false`
- [x] BUDGET_MANAGER_ROLE held by `0x88a4…9507`. PUBLISHER_ROLE held by `0x971E…3f94` (nonce latest = pending = 17 at 02:31)
- [x] Contract semantics: `releaseExpiredEpoch` only succeeds after claimEnd, sets `released` once (a second call reverts with EpochNotLive), and subtracts `allocation − claimed` from `totalReserved`. It moves no FLOW and does not change campaignBudget.

## Required before any transaction (owner decisions)
1. Written owner approval of the exact action `releaseExpiredEpoch(4)` from the budget-manager wallet, with an exact gas cap.
2. Written approval to reissue exactly the same 11 entitlements (account and amount unchanged) in the next epoch under the new-round minimum. No additions, no changed amounts, no goodwill.
3. Re-verify everything above at a fresh pinned block immediately before signing. Abort if claimed > 0, if released is already true, or if any leaf is claimed.
4. Confirm that `campaignBudget − (totalReserved − 1,090) ≥ 1,090` and that the FLOW balance covers totalReserved after reissue.

## Single-use and double-pay controls to implement after approval (not built)
- An append-only service-only `reward_epoch_releases` record (epoch, tx hash, block, released amount, the leaf set hash) written only after the receipt and `released=true` are verified on chain. A unique epoch key makes it single-use.
- Settled-accounting change: subtract released and unclaimed leaves from `alreadySettledPoints` only when that verified record exists, and only for leaves with `isClaimed=false` at release.
- Reissue uses only those leaves. It is linked write-once to the original approvals, goes through the existing propose → different-super-admin approve → confirm → prepare → manual publisher signing flow, and gets a new 24-hour delay and a 30-day window.
- If a broadcast's outcome is unknown, it is recovered by nonce or receipt and never resent.

## Separate item
Vault V2 has 9,003 verified post-cutover Core Swap Points that are unfunded. They need separately authorized, program-specific verified funding through the existing audited funding path. They are never inferred from the vault balance and are not part of this recovery.
