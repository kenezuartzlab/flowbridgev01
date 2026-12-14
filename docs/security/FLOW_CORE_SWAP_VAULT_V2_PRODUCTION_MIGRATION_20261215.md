# CORE_SWAP → Vault V2 program backing: production database release (2026-12-14/15)

PRIVATE. Aggregates only; no emails, account ids or user wallets.
Owner authorization covered **deploying the schema only**. No backing was proposed, approved or confirmed; no
funding snapshot was created; nothing was reserved, signed, credited, sent or published in this pass.

## 1. What was applied

| Item | Value |
|---|---|
| Migration (versioned, via the supported migration mechanism) | `drizzle/migrations/0077_core_swap_vault_v2_program_backing.sql` |
| Migration SHA-256 | `f68f85fbdf8147755d5751a0d7994f085d48243c6cc6b55f3dd27184406e954d` |
| Release copy (byte-identical to the migration, `cmp` verified) | `docs/security/review-only/core-swap-vault-v2-backing.release-20261215.sql` |
| Original review candidate (kept unchanged for comparison) | `docs/security/review-only/core-swap-vault-v2-backing.sql`, SHA-256 `ecd1a614…9a6fc9` |
| Journal | idx 77, applied migrations 77 → 78 |
| Still **not** applied | `docs/security/review-only/mainnet-rewards-hardening.sql` (Dec 5 draft) |

Difference between the candidate and the applied migration (2 changes only):
1. Header comment (no longer "review only").
2. **Hardening correction:** `vault_v2_backing_eligible_ids` now also requires a confirmed, non-banned account,
   exactly as `vault_v2_canonical_sources` does. Without it an award of an unconfirmed or banned account could have
   been backed and funded but never accepted by the batch scan, stranding reserved points. Live effect today: none
   (105 rows eligible before and after the correction).

Additive only: 1 table, 11 functions, 2 triggers, 2 indexes. No existing function, ceiling, reservation or ledger
row was changed.

## 2. Pre-application audit (against the live schema, read-only)

| Check | Result |
|---|---|
| Every referenced table/column exists with the expected type | PASS (13 tables, incl. `auth.users` as already used by the canonical scan) |
| No name collision with existing tables/functions/triggers | PASS |
| `reward_ops_exceptions.dedupe_key` unique (needed by `ON CONFLICT`) | PASS |
| Local test copies of `confirm_reward_funding_snapshot`, `reserve_reward_budget`, `reward_funding_hash`, `vault_v2_canonical_sources` equal the live bodies | PASS (whitespace-normalized comparison on Dec 14) |
| Only writers of `reward_reservations` are `reserve_reward_budget` and `award_signup_bonus` | PASS — the new fence touches only CORE_SWAP awards destined for Vault V2; signup bonus is unaffected (tested) |
| App callers of the fenced path | none at earn time; Vault V2 allocator only reads reservations |
| SECURITY DEFINER functions pin `search_path = public` | PASS |
| EXECUTE revoked from PUBLIC, anon, authenticated on all 11 functions | PASS (verified live, §3) |
| Role checks inside the database, not trusted from the caller | PASS — admin/super-admin read from `app_admins` + matching profile; proposer ≠ approver enforced on id and email |
| Chain 677 only; destination `VAULT_V2` only; program `CORE_SWAP` only | PASS (table CHECKs + function checks) |
| Vault identity (address + code hash), pause, block number/hash, free FLOW ≥ uncredited + pinned + new, read ≤ 3 min old | PASS — re-checked at propose, at backing confirm and at funding confirm |
| Immutable terms, no delete, legal transitions only, one open proposal per program | PASS |
| Anti-double-pay: award must be UNFUNDED, unreserved, unallocated; overlap with any open/confirmed backing rejected; `reward_reservations.ledger_id` stays unique | PASS |
| Concurrency: program row locked first, then backing, then ledger rows in id order | PASS (race tests: one CONFIRMED, others ALREADY_CONFIRMED; reserved exactly once) |
| Does the migration itself set `funding_verified`, reserve or write any ledger row | No |

Known, accepted limits: `funding_verified` is one flag per program; the V1 distributor lane stays locked in server
code (`verifiedOnlyForVault`) rather than by a second database flag. The live vault read is supplied by the server
(the database pins it to the registered identity and freshness but cannot read the chain itself).

## 3. Live state before and after (read-only)

| Fact | Before (16:20 UTC) | After (16:24 UTC) |
|---|---|---|
| `reward_program_backings` | absent | present, 0 rows, RLS on, 0 policies, no anon/authenticated privileges |
| Backing RPCs / funding wrapper | absent | present; EXECUTE only for the service role; anon/authenticated = false |
| Triggers | — | `guard_reward_program_backing` (update/delete), `guard_vault_v2_reservation` (insert on reservations) |
| CORE_SWAP program | ACTIVE, ceiling 1,000,000, reserved 1,057, funding_verified **false** | identical (row last updated 2026-10-19) |
| SIGNUP_BONUS / REFERRAL_MILESTONE | 2,800 reserved, verified / 0, unverified | identical |
| Reservations | CORE_SWAP 16 / 1,057; SIGNUP_BONUS 28 / 2,800 | identical |
| Funding snapshots | 1 CONFIRMED (CORE_SWAP, 1,047) | identical; no open snapshot |
| Vault V2 batches | 2 CREDITED | identical; no new batch |
| Backing audit events | 0 | 0 |
| Funded, unallocated Vault V2 sources (what a batch could take) | 0 | 0 |
| Open or confirmed backings | n/a | 0 |

Live vault (BOT Mainnet 677, block 33,707,684, 16:22 UTC): address `0x91f7…9006`, code hash `0xdc9d…75b1` matches the
registered identity, not paused, free 1,006,902 FLOW, liabilities 1,103 FLOW.

CORE_SWAP ledger, chain and destination split (unchanged by the migration):

| Group | Rows | PTS |
|---|---|---|
| 677 VERIFIED UNFUNDED, Vault V2-destined | 115 | 9,771 |
| → accepted by the database eligibility rule | 105 | 9,272 (5 wallets) |
| → **what Ops will propose** (server queue is stricter) | **102** | **9,191** |
| → held (wallet binding, evidence or reconciliation) | remainder | not fundable |
| 677 VERIFIED UNFUNDED, no destination (0-point rows) | 48 | 0 |
| 677 PENDING UNFUNDED (Vault V2 19 rows / no destination 22 rows) | 41 | 1,140 — held |
| 677 FUNDED (EXCEPTION_APPROVED 9 / 1,022; PENDING 7 / 35) | 16 | 1,057 — already reserved, already credited where Vault V2-destined; never re-credited |
| 968 testnet PENDING, no destination | 12 | 3,786 — **excluded, never paid** |

Read-only cross-check: the database eligibility function accepts all 102 awards the server would propose
(0 rejected). 9,191 FLOW fits one batch (cap 10,000) and is far below free vault FLOW.

## 4. Ops availability

Read with the live database and each role (no write): the panel reports `released: true` and one next action,
**"Verify CORE_SWAP backing for 102 awards (9,191 PTS)"**, allowed for any Ops admin. Live admin roster: 1 Operator and
1 Super Admin, which satisfies every two-person step below (Operator proposes, Super Admin approves and confirms).
Not verified: clicking the panel in a signed-in Ops session with the bound wallet, and its layout on a phone.

## 5. Tests (actual results)

| Check | Result |
|---|---|
| Isolated PostgreSQL 17 end-to-end + adversarial run against the applied SQL and verbatim live funding functions | **58/58** (56 from Dec 9 + unconfirmed-account and banned-account rejection) |
| Full application suite | **3,971/3,971** (327 files) after updating the one test that asserted "not applied" |
| Type check and build | build log OK after the schema types were regenerated |
| BNB Swap embargo guard | PASS |

The isolated run covers distinct-role sign-off (operator / two Super Admins), stale and replayed hashes, races,
tampered code hash, paused or low vault, testnet/BNB/pending/legacy/mismatched awards, mixed V1/V2 snapshots and
"one earning = one reservation". The chain read in that run is simulated evidence, not a local EVM; publisher
signing and on-chain claiming were not exercised here (covered by the existing Vault V2 suites).

## 6. Public site

- The published site was already on commit `84448ec4` (published 2026-12-14 16:09 UTC, before this work); it has no
  unpublished changes relevant to visitors. **Nothing was published in this pass** and no publish is needed: the
  Ops panel code was already live and activates from the database.
- Files changed here are the migration, regenerated schema types, the local test script and documents only.
- Live probes: BNB Swap endpoint returns 410 `BNB_SWAP_PAUSED`; AutoTrade admin endpoint 401 without admin sign-in;
  AutoTrade worker hook 401 without its secret; rewards control 401 without admin sign-in.
- The embargo source guard passes and runs before every build.

## 7. Next manual role actions (none performed)

1. **Operator** — Ops → Vault V2 → *Verify backing* (proposes the exact 102-award set; figures may move with new swaps).
2. **Super Admin** (different person) — review amount and hash, *Approve*.
3. **Super Admin** — *Confirm* (fresh live vault read; only now is the program marked as backed).
4. **Operator** — *Propose funding* for the backed awards.
5. **Super Admin** — *Approve*, then *Confirm* funding (awards become funded and appear to the batch scan).
6. **Super Admin** — *Prepare* one Vault V2 batch.
7. **Bound Publisher wallet `0x971E…3f94`** — review and sign that batch once.
8. **Recipients** — claim in Earn → Claim FLOW from their bound wallet.

Not authorized and not done: any step above, any token movement, ceiling changes, round #4 reissue, BNB Swap or
AutoTrade activation.
