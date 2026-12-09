# CORE_SWAP funding → Vault V2: root cause, repair and release state (2026-12-09)

PRIVATE. Aggregates only; no emails, account ids or user wallets. Preview/repository change only.
Nothing was funded, reserved, signed, sent, published or applied to the live database in this pass.

## 1. Root cause (confirmed in code and live data)

1. **Circular precondition.** `controlCenter.server.ts → capacity()` returned `programRemaining = 0` whenever
   `reward_budgets.funding_verified = false`. `proposeFunding` therefore refused every CORE_SWAP proposal, and no
   other Ops operation could ever set the program as backed. The verification required itself.
2. **Wrong backing source.** The same check read free balance from the legacy V1 distributor (`readChainState`)
   even for awards whose immutable destination is `VAULT_V2`.
3. **No destination check at confirmation.** `confirm_reward_funding_snapshot → reserve_reward_budget` reserves
   rows and sets `FUNDED` without verifying Vault V2 backing or destination.
4. **Result.** `vault_v2_canonical_sources` (requires `FUNDED` + program `funding_verified` + `VAULT_V2`
   destination) returned 0, so Prepare Batch stayed disabled. Not a scan bug and not a UI-only bug.

## 2. Live state, read-only (2026-12-09 01:23 UTC)

| Fact | Value |
|---|---|
| Vault V2 `0x91f7…9006`, BOT Mainnet 677, block 33,059,912 | code hash matches `0xdc9d…75b1`, not paused |
| Vault balance / liabilities / free | 1,008,005 / 1,103 / 1,006,902 FLOW |
| Per-batch and daily cap | 10,000 FLOW each (9,015 fits one batch) |
| Publisher | `0x971E…3f94` (unchanged) |
| CORE_SWAP program | ceiling 1,000,000, reserved 1,057, ACTIVE, funding_verified = false |
| Funding snapshots | 1 CONFIRMED (CORE_SWAP, 1,047 PTS, 14 rows) — legacy lane, untouched |
| Vault V2 batches | 2, both CREDITED (2,998 FLOW / 13 wallets; 100 FLOW / 1 wallet) — history |
| Chain 677 VERIFIED UNFUNDED | 110 rows / 9,514 PTS (all Vault V2-destined) |
| → exact backing candidates | **100 rows / 9,015 PTS / 5 wallets** |
| → held (wallet binding/evidence) | 10 rows / 499 PTS — not fundable |
| Chain 677 PENDING UNFUNDED | 19 rows / 1,140 PTS — held, never funded here |
| Chain 677 FUNDED (EXCEPTION_APPROVED 9 / 1,022; PENDING 7 / 35) | legacy lane; never re-credited |
| Chain 968 (testnet) | 10 rows / 3,786 PTS — **never paid** |
| Funded-but-uncredited Vault V2 points | 0 |
| V1 distributor round #4 (1,090 FLOW / 11 wallets, expired) | separate flow, unchanged |
| Backing table in live database | absent (change not applied) |

Row counts for PENDING/testnet differ from the figures quoted in the request (41 and 12 rows); the totals above
are what the database returned at the stated time.

## 3. What was built

### Database change — REVIEW ONLY, NOT APPLIED
`docs/security/review-only/core-swap-vault-v2-backing.sql`. Additive: one new table, new functions, one new
trigger. No existing function is redefined; no ceiling, distributor budget or historical row is changed.

- `reward_program_backings` — service-only (RLS on, no policies, no anon/authenticated grants), immutable terms,
  one open proposal per program, no delete.
- `propose_program_backing` — any current admin; **no precondition on funding_verified**. Pins the exact award
  ids; every award must be CORE_SWAP, chain 677, VERIFIED, UNFUNDED, post-cutover, Vault V2-destined, wallet-bound,
  priced (≥ $5, points ≤ floor(USD), ≤ 1,000), backed by a CONFIRMED verified activity and unallocated.
  Hash covers program, destination, chain, amount, vault address, code hash, ids and row contents.
- `decide_program_backing` — current Super Admin, different person than the proposer, hash-checked.
- `confirm_program_backing` — current Super Admin; locks program and awards; re-checks eligibility and hash
  (otherwise STALE); requires a fresh (≤ 3 min) read of the registered vault: chain 677, address + code hash equal
  to the registered identity, not paused, block number/hash, and free FLOW ≥ uncredited + already-pinned + this
  amount; respects the unchanged program ceiling. Records actor, time, block, hash, free/liabilities, prior
  reservations; audited. Only this path sets the program as backed.
- `confirm_vault_v2_funding_snapshot` — Vault V2 lane of the existing two-person funding snapshot: all awards must
  be Vault V2-destined and pinned by a confirmed backing; live vault revalidated; then the existing
  `confirm_reward_funding_snapshot` runs unchanged (atomic reservation, STALE handling, audit).
- `guard_vault_v2_reservation` — a Vault V2-destined CORE_SWAP award can be reserved only through that wrapper.
  Earn-time funded SIGNUP_BONUS is unaffected.

### Server
- `src/lib/rewards/programBacking.ts` (pure) and `programBacking.server.ts`: candidate rules, capacity, live vault
  evidence, propose/decide/confirm, read-only state. The server builds the award set; the browser sends only
  ids and hashes.
- `controlCenter.server.ts`: every queued award carries its lane. `proposeFunding(..., 'VAULT_V2')` uses Vault V2
  backing (not the distributor) and only pinned awards. `confirmFunding` detects the lane from immutable
  destinations, rejects mixed snapshots, and for Vault V2 never builds or prepares a V1 distributor batch.
  A program verified only for Vault V2 keeps the V1 distributor lane locked.
- `/api/admin/rewards-control`: `backing-state`, `backing-propose`, `backing-approve`, `backing-reject`,
  `backing-confirm`; `propose` accepts `lane`. Admin gate (verified email + bound wallet) unchanged.
- If the database change is absent every write returns "not released yet" and changes nothing.

### Ops (Vault V2 tab)
`CoreSwapBackingPanel`: one next action with the responsible role, exact counts and reason, seven-step list:
verify backing → independent approval → live-vault confirm → fund verified awards → Super Admin prepares one
batch → bound publisher signs once → recipient claims. Shows verified-not-backed, backed-not-funded,
funded-ready, held, vault free, already committed, ceiling. Credited batches stay history. Control Center notes
that Vault V2 awards are funded from the Vault tab.

With the two current Ops accounts: Operator proposes (backing, funding); Super Admin approves, confirms and
prepares; the publisher-bound Operator signs. No budget change is requested anywhere.

## 4. Evidence

| Check | Result |
|---|---|
| Local disposable PostgreSQL, verbatim live funding functions + the draft (`scripts/rewards/core-swap-backing-local.py`) | **56/56** |
| Full test suite | **3,943/3,943 across 324 files** (baseline 3,916/3,916) |
| Typecheck | clean |
| Build incl. BNB Swap embargo guard | OK, embargo guard PASS |
| AutoTrade + embargo regression tests | 267/267 |

Local database run covers: 100 awards / 9,015 PTS / 5 wallets end to end; zero canonical sources before funding
and after credit; chain 968/56, pending, legacy, over-priced and wallet-mismatch awards rejected; tampered code
hash, wrong contract, testnet chain evidence, paused vault, low backing and stale read rejected at propose,
confirm and funding; same proposer/approver; operator approve/confirm; wrong hash; replay; immutable terms;
ceiling; three-way confirm races (exactly one CONFIRMED, reserved once); one reservation per award; funded
awards cannot be re-proposed or re-funded; STALE after an award changes; mixed V1/V2 snapshots rejected on both
paths; legacy award cannot enter the Vault lane; anon/authenticated cannot execute or read.

"Credited" in the local run is a simulated receipt row. No real receipt, claim or wallet flow was executed.

## 5. Limitations

- The database change is not applied, so the live workflow currently reports "not released yet". It was not
  written into `drizzle/migrations` because anything there is applied to the live database automatically.
- The Ops panel was checked by server-rendered tests, not in a signed-in browser (needs an admin session with a
  bound wallet); 360/390 px layout is unverified on a device.
- Publishing is all-or-nothing for this project: a publish would also ship every other unpublished preview
  change. A rewards-only release cannot be scoped from here, so nothing was published.
- The 10 held rows (499 PTS), 19 pending rows and all testnet rows stay excluded. Round #4 recovery is separate.
- Limits: one backing pins at most 2,000 awards; one batch credits at most 100 wallets.

## 6. One next executable action

**Owner: authorize applying `docs/security/review-only/core-swap-vault-v2-backing.sql` as one versioned
migration (byte-for-byte) and decide on publication.** Immediately after that the Operator opens
Ops → Vault V2 and presses **Verify backing** (100 awards / 9,015 PTS); the remaining steps follow in the panel.
