# Vault V2 Ops actionability — 2026-12-06 (PRIVATE, preview only)

## Live read-only observations
BOT Mainnet RPC, chainId 677, block 32,679,459 (2026-12-05T18:07:28Z):
- Vault 0x91f70c91…9006, codehash 0xdc9d2b31…75b1 (matches), paused=false
- publisher 0x971E7790…3f94, publisher nonce 17
- freeBalance 1,006,902 FLOW; totalLiabilities 1,103 FLOW
- processedBatch(0x0ebf0c93…c224c175) = true; that batch's single recipient: claimable 100 FLOW, totalClaimed 0

Backend (SELECT only, 2026-12-05T18:07Z, aggregates):
- config: financial_enabled, deployment_verified, cutover_accepted, verified_queue_enabled = true; cutover 2026-11-03T04:19:42Z
- batches: 2, both CREDITED (2,998 FLOW/13 wallets; 100 FLOW/1 wallet); signing attempts: 2, both CREDITED; no pending/unknown
- budgets: CORE_SWAP ACTIVE funding_verified=false; REFERRAL_MILESTONE ACTIVE funding_verified=false; SIGNUP_BONUS ACTIVE funding_verified=true
- post-cutover ledger: CORE_SWAP chain 677 VERIFIED with VAULT_V2 destination: 100 rows / 9,015 PTS, UNFUNDED, unallocated; CORE_SWAP 677 VERIFIED without V2 destination: 48 rows / 0 PTS (REVIEW/UNFUNDED); SIGNUP_BONUS (no chain): 3 rows / 300 PTS, already allocated
- no non-677 row carries a VAULT_V2 destination (12 other-chain ledger rows exist, all excluded)
- legacy carryover snapshot CONFIRMED; 24 verified (1,473) + 30 goodwill (1,325) items, all allocated
- canonical eligible unallocated sources (vault_v2_source_summary) = 0

## Root cause
Not a scan bug. The canonical source SQL correctly requires FUNDED rows in an ACTIVE program with funding_verified. All 9,015 post-cutover Mainnet Core Swap points are UNFUNDED because the CORE_SWAP program's backing is not verified. Vault free balance is not program funding. Every other source is already credited.
UI defects: the tab showed the latest CREDITED batch as current with a Prepare button; Prepare was clickable by operators (server then returned "Super Admin only"); the publisher is bound to the Operator Ops account, while the Super Admin account is bound to a different wallet, so each session hit a different gate.

## Fix (preview only)
- `src/lib/ops/vaultV2NextAction.ts` (pure): pending batch = uncredited only; credited history; per-stage pipeline; one next action with actor and viewer gate.
- Status GET adds a SELECT-only paginated pipeline (UNKNOWN on failure/truncation), the role label of the publisher-bound Ops account, and the viewer role. No reservation or write.
- Tab: Next action panel, collapsed credited history with receipt links, Prepare disabled with the exact reason, no re-sign of credited batches. Server role checks unchanged. No SQL or migration.

## Limitations
- Ops page at 360/390 px not browser-verified (requires a signed-in admin with bound wallet); layout uses wrapping/break-all classes.
- The Dec-5 SQL hardening draft remains unapplied.

## Single real next action
The Super Admin decides whether to authorize and verify program-specific CORE_SWAP funding (separate approval). Until then nothing can be prepared. The 100 FLOW recipient can claim now from their bound wallet at Earn → Claim FLOW.
