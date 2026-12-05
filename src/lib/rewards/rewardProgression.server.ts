/**
 * V34 — server-only resolver for the caller's OWN reward progression and
 * next-best-action. Read-only: SELECTs and eth_call. Never trusts client values.
 */
import { computeRewardProgression, type ProgressionAllocation, type RewardProgression } from "./rewardProgression";
import { reconcileAccount, OWNER_REVIEW_DECISIONS, MAINNET_CHAIN_ID, mainnetSwapEvidence, type ReconLedgerRow } from "./historicalReconciliation";
import { resolveNextBestAction, type NextBestAction } from "@/lib/growth/nextBestAction";
import { completeRewardRead } from './completeRewardRead';
import { canonicalLedgerEvidence } from './canonicalLedgerEvidence';

const WEI = 10n ** 18n;

function toRow(l: any): ReconLedgerRow & { programId: string | null } {
  const md = (l.metadata ?? {}) as Record<string, unknown>;
  return {
    id: l.id, reason: l.reason, points: l.points, chainId: l.chain_id, createdAt: new Date(l.created_at).toISOString(),
    evidenceKey: l.activity_key ?? (l.tx_hash ? `${String(l.tx_hash).toLowerCase()}:${l.source_log_index ?? ""}` : null),
    verifiedUsd: l.verified_usd == null ? null : Number(l.verified_usd), dayKey: l.day_key,
    refereeId: typeof md.refereeId === "string" ? md.refereeId : null, reservationId: l.reservation_id,
    fundingState: l.funding_state, provenanceState: l.provenance_state, programId: l.program_id,
  };
}

export interface PersonalProgress {
  progression: RewardProgression;
  nextBestAction: NextBestAction;
  confirmedMainnetTrades: number;
  missionNextStep: { id: string; title: string; href: string } | null;
  chainReadable: boolean;
  observedAt: string;
  /** V37 — the caller's own Ops payout approvals (points). */
  payoutApproval: { awaitingApproval: number; approvedFlow: number; status: string | null; awaitingPublicationFlow: number; publishedWaitingFlow: number; claimOpensAt: string | null };
}

export async function resolvePersonalProgress(args: { userId: string; emailVerified: boolean }): Promise<PersonalProgress> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const cols = "id,user_id,reason,points,policy_version,wallet_address,chain_id,created_at,activity_key,tx_hash,source_log_index,verified_activity_id,verified_usd,day_key,metadata,reservation_id,funding_state,program_id,provenance_state";
  const [profileResult, ledgerData] = await Promise.all([
    supabaseAdmin.from("profiles").select("id,created_at,flow_points,points_self,points_referral_signup,wallet_address").eq("id", args.userId).maybeSingle(),
    completeRewardRead((f, t) => supabaseAdmin.from("flow_points_ledger").select(cols).eq("user_id", args.userId).order('id').range(f, t)),
  ]);
  if (profileResult.error || !profileResult.data) throw new Error('Reward identity unavailable');
  const profile = profileResult.data;
  const activityRows = await completeRewardRead((f,t) => supabaseAdmin.from('verified_activities').select('activity_id,source_chain_id,source_tx_hash,source_log_index,user_wallet,kind,status,evidence_source,amount_raw').eq('source_chain_id',677).order('activity_id').range(f,t));
  const activityById = new Map(activityRows.map(v => [v.activity_id,v]));
  const ledger = (ledgerData ?? []).map(l => ({ ...toRow(l), canonicalMismatch: l.provenance_state === 'VERIFIED' && ['CORE_SWAP','CORE_SWAP_V2'].includes(l.reason) && !canonicalLedgerEvidence(l, activityById.get(l.verified_activity_id ?? '')) }));
  const refereeIds = [...new Set(ledger.map((r) => r.refereeId).filter((x): x is string => !!x))];
  const evidence = new Map<string, ReconLedgerRow[]>();
  if (refereeIds.length) {
    const data = await completeRewardRead((f, t) => supabaseAdmin.from("flow_points_ledger").select(cols).in("user_id", refereeIds).eq("chain_id", MAINNET_CHAIN_ID).order('id').range(f, t));
    for (const l of data ?? []) evidence.set(l.user_id, [...(evidence.get(l.user_id) ?? []), { ...toRow(l), canonicalMismatch: !canonicalLedgerEvidence(l, activityById.get(l.verified_activity_id ?? '')) }]);
  }
  const recon = reconcileAccount(
    { userId: args.userId, createdAt: new Date(profile?.created_at ?? Date.now()).toISOString(), storedFlowPoints: Number(profile?.flow_points ?? 0) + ledger.filter((r) => r.reason === "SIGNUP_BONUS_REFEREE" || r.reason === "REFERRAL_SIGNUP_BONUS").reduce((s, r) => s + r.points, 0), storedPointsSelf: Number(profile?.points_self ?? 0), storedReferralSignup: Number(profile?.points_referral_signup ?? 0), ledger },
    evidence,
    OWNER_REVIEW_DECISIONS.get(args.userId),
  );

  const wallet = typeof profile?.wallet_address === "string" && /^0x[0-9a-fA-F]{40}$/.test(profile.wallet_address) ? profile.wallet_address.toLowerCase() : null;
  const allocations: ProgressionAllocation[] = [];
  let chainReadable = true;
  if (wallet) {
    try {
      // V36.1: public round data comes from a shared 60s cache; this wallet's
      // own isClaimed status is always read fresh, in parallel.
      const { getPublishedRoundsCached, readIsClaimed } = await import("./settlement.server");
      const { live, found } = await getPublishedRoundsCached(supabaseAdmin);
      if (!live) chainReadable = false;
      else {
        const mine = found.filter((f) => f.verification.complete)
          .map(({ batch }) => ({ batch, leaf: batch.leaves.find((l) => l.account.toLowerCase() === wallet) }))
          .filter((x) => !!x.leaf);
        const claims = await Promise.all(mine.map(({ batch, leaf }) => leaf ? readIsClaimed(batch.epochId, leaf.index) : Promise.resolve(null)));
        mine.forEach(({ batch, leaf }, i) => {
          const claimed = claims[i];
          if (claimed == null || !leaf) { chainReadable = false; return; }
          allocations.push({ epochId: batch.epochId, amountFlow: Number(BigInt(leaf.amount) / WEI), walletMatches: true, proofValid: true, onChain: true, claimed, claimStart: batch.claimStart, claimEnd: batch.claimEnd });
        });
      }
    } catch { chainReadable = false; }
  }

  // V36.5: signup rows carry no chain id; count them as BOT Mainnet ONLY when
  // the canonical attributeSignupAward() proves provenance + verified funding.
  const signupMainnet = await attributeOwnSignupRows(supabaseAdmin, ledgerData ?? [], wallet);
  const excludedIds = new Set(recon.excluded.map((r) => r.rowId));
  const v2Destinations = await completeRewardRead((f,t) => supabaseAdmin.from('reward_award_destinations').select('ledger_id').eq('destination','VAULT_V2').order('ledger_id').range(f,t));
  const v2Ids = new Set(v2Destinations.map(d => d.ledger_id));
  // Recorded Mainnet history is separate from payable eligibility. Never use
  // profile lifetime aggregates that may contain old Testnet awards.
  const mainnetRecorded = ledger.filter(r => r.chainId === MAINNET_CHAIN_ID || signupMainnet.has(r.id) || (r.chainId == null && r.reason.startsWith('REFERRAL_') && recon.eligibleRowIds.includes(r.id))).reduce((s,r) => s + Math.max(0,r.points),0);
  const progression = computeRewardProgression({
    ledger: ledger.map((r) => ({ points: r.points, destination: v2Ids.has(r.id) ? 'VAULT_V2' : 'LEGACY', excluded: (r.chainId === MAINNET_CHAIN_ID || r.chainId == null) && (!recon.eligibleRowIds.includes(r.id) || excludedIds.has(r.id) || ((r.reason === 'SIGNUP_BONUS_REFEREE' || r.reason === 'REFERRAL_SIGNUP_BONUS') && !signupMainnet.has(r.id))), chainId: signupMainnet.has(r.id) ? MAINNET_CHAIN_ID : r.chainId, fundingState: r.fundingState, programId: r.programId })),
    reconciledPoints: recon.authoritative,
    reviewHeldPoints: recon.pendingReview,
    historicalNonclaimable: recon.nonclaimableHistorical,
    reconciliationOk: recon.classification === "MATCH" || recon.classification === "EXPLAINED_DIFFERENCE",
    // V36: same Total Points rule as /api/users/incentives (profile + ledger-only signup bonuses).
    storedFlowPoints: mainnetRecorded,
    walletBound: !!wallet,
    allocations,
    nowSec: Math.floor(Date.now() / 1000),
  });
  progression.recordedComposition = {
    storedHistory: Number(profile?.flow_points ?? 0),
    ownSignup: ledger.filter((r) => r.reason === 'SIGNUP_BONUS_REFEREE' && signupMainnet.has(r.id)).reduce((s, r) => s + r.points, 0),
    referralSignup: ledger.filter((r) => r.reason === 'REFERRAL_SIGNUP_BONUS' && signupMainnet.has(r.id)).reduce((s, r) => s + r.points, 0),
  };
  const historicalHeld = recon.excluded.filter((r) => r.cause === 'OWNER_REVIEWED_HISTORICAL_HOLD').reduce((s, r) => s + r.points, 0);
  progression.reconciliationEvidence = { coreSwap: recon.breakdown.coreSwap, historicalHeld, unsupportedStored: Math.max(0, recon.nonclaimableHistorical - historicalHeld), provenanceHeld: recon.excluded.filter((r) => r.cause === 'PROVENANCE_REVIEW_REQUIRED').reduce((s, r) => s + r.points, 0), unresolvedReview: recon.unresolvedReviewPoints, classification: recon.classification, difference: recon.difference };

  let missionNextStep: PersonalProgress["missionNextStep"] = null;
  try {
    const { listMissions } = await import("@/lib/ai/mission/missionStore.server");
    const m = (await listMissions({ userId: args.userId, limit: 5 })).find((x: any) => x.status === "ACTIVE" || x.status === "IN_PROGRESS");
    const step = m?.steps.find((s: any) => s.id === m.currentStepId);
    if (m && step) missionNextStep = { id: `${m.id}:${step.id}`, title: step.title, href: "/assistant" };
  } catch { /* optional */ }

  let activeCampaigns = 0;
  try {
    const { count } = await supabaseAdmin.from("campaigns").select("id", { count: "exact", head: true }).eq("status", "active").gt("ends_at", new Date().toISOString());
    activeCampaigns = count ?? 0;
  } catch { activeCampaigns = 0; }

  const confirmedMainnetTrades = mainnetSwapEvidence(ledger).length;
  const nextBestAction = resolveNextBestAction({
    signedIn: true, emailVerified: args.emailVerified, walletBound: !!wallet, progression,
    activeMissionHref: missionNextStep?.href ?? null, confirmedMainnetTrades, eligibleRoutesAvailable: true,
    liquidityPositions: 0, activeStakes: 0, activeCampaigns,
  });
  let payoutApproval: PersonalProgress["payoutApproval"] = { awaitingApproval: 0, approvedFlow: 0, status: null, awaitingPublicationFlow: 0, publishedWaitingFlow: 0, claimOpensAt: null };
  try {
    const { approvalStage } = await import("./approvalLinkage");
    const { data: ap } = await supabaseAdmin.from("reward_payout_approvals").select("points,status,settlement_batch_id").eq("user_id", args.userId).order("created_at", { ascending: false }).limit(10);
    const rows = ap ?? [];
    const ids = [...new Set(rows.map((r) => r.settlement_batch_id).filter(Boolean))] as string[];
    const { data: bs } = ids.length ? await supabaseAdmin.from("reward_settlement_batches").select("id,claim_start,claim_end").in("id", ids) : { data: [] };
    const win = new Map((bs ?? []).map((b) => [b.id, b]));
    const now = Math.floor(Date.now() / 1000);
    const staged = rows.map((r) => { const b = r.settlement_batch_id ? win.get(r.settlement_batch_id) : undefined;
      return { r, b, stage: approvalStage({ status: r.status, linked: !!b, claimStartSec: b ? Number(b.claim_start) : null, claimEndSec: b ? Number(b.claim_end) : null }, now) }; });
    const sum = (k: string) => staged.filter((x) => x.stage === k).reduce((s, x) => s + Number(x.r.points), 0);
    const waiting = staged.filter((x) => x.stage === "PUBLISHED_WAITING_FOR_CLAIM_WINDOW").flatMap((x) => x.b ? [Number(x.b.claim_start)] : []).sort((a, b) => a - b);
    payoutApproval = {
      awaitingApproval: sum("AWAITING_APPROVAL"),
      awaitingPublicationFlow: sum("AWAITING_PUBLICATION"),
      publishedWaitingFlow: sum("PUBLISHED_WAITING_FOR_CLAIM_WINDOW"),
      claimOpensAt: waiting.length ? new Date(waiting[0] * 1000).toISOString() : null,
      // Claimable FLOW itself comes only from the live on-chain progression, never from approvals.
      approvedFlow: sum("AWAITING_PUBLICATION") + sum("PUBLISHED_WAITING_FOR_CLAIM_WINDOW"),
      status: rows[0]?.status ?? null,
    };
  } catch { /* optional; balances fall back to progression only */ }
  return { progression, nextBestAction, confirmedMainnetTrades, missionNextStep, chainReadable, observedAt: new Date().toISOString(), payoutApproval };
}

/**
 * V36 — the ONLY claimable-FLOW figure for Flow AI / opportunities: a live,
 * open, unclaimed, proof-valid on-chain allocation. null = could not verify.
 */
export async function resolveClaimableNowFlow(userId: string): Promise<number | null> {
  try {
    const { buildRewardsSummary } = await import("./rewardsSummary");
    const r = await resolvePersonalProgress({ userId, emailVerified: true });
    const s = buildRewardsSummary({ progression: r.progression, chainReadable: r.chainReadable, nowSec: Math.floor(Date.now() / 1000) });
    return s.blocker === "STATE_UNAVAILABLE" ? null : s.claimableNow;
  } catch {
    return null;
  }
}

/** V36.5 — caller-scoped signup attribution via the canonical rule (read-only). */
async function attributeOwnSignupRows(admin: any, rows: any[], boundWallet: string | null): Promise<Set<string>> {
  const out = new Set<string>();
  const { attributeSignupAward, SIGNUP_REASONS } = await import("./signupAttribution");
  const signup = rows.filter((l) => l.program_id === "SIGNUP_BONUS" && (SIGNUP_REASONS as readonly string[]).includes(l.reason));
  if (!signup.length) return out;
  try {
    const refereeOf = (l: any) => l.reason === "SIGNUP_BONUS_REFEREE" ? l.user_id : String(l.metadata?.refereeId ?? "");
    const refIds = [...new Set(signup.map(refereeOf).filter(Boolean))];
    const [budgetResult, refProfiles, refAwards] = await Promise.all([
      admin.from("reward_budgets").select("funding_verified").eq("program_id", "SIGNUP_BONUS").maybeSingle(),
      completeRewardRead<any>((f,t) => admin.from("profiles").select("id,created_at,wallet_address").in("id", refIds).order('id').range(f,t)),
      completeRewardRead<any>((f,t) => admin.from("flow_points_ledger").select("user_id,wallet_address").eq("reason", "SIGNUP_BONUS_REFEREE").in("user_id", refIds).order('id').range(f,t)),
    ]);
    if (budgetResult.error) throw new Error('Signup funding evidence unavailable');
    const budget = budgetResult.data;
    const refWallet = new Map<string, string | null>((refAwards ?? []).map((r: any) => [r.user_id, r.wallet_address?.toLowerCase() ?? null]));
    const wallets = [...new Set([...refWallet.values()].filter(Boolean))] as string[];
    const counts = new Map<string, number>();
    if (wallets.length) {
      const data = await completeRewardRead<any>((f,t) => admin.from("flow_points_ledger").select("wallet_address").eq("reason", "SIGNUP_BONUS_REFEREE").in("wallet_address", wallets).order('id').range(f,t));
      for (const r of data ?? []) { const w = String(r.wallet_address).toLowerCase(); counts.set(w, (counts.get(w) ?? 0) + 1); }
    }
    const created = new Map<string, string>((refProfiles ?? []).map((p: any) => [p.id, new Date(p.created_at).toISOString()]));
    const boundByReferee = new Map<string, string>((refProfiles ?? []).map((p: any) => [p.id, String(p.wallet_address ?? '').toLowerCase()]));
    const email = new Map<string, boolean>();
    await Promise.all(refIds.map(async (id) => {
      try { const { data } = await admin.auth.admin.getUserById(id); email.set(id, !!data.user?.email_confirmed_at); } catch { email.set(id, false); }
    }));
    for (const l of signup) {
      const ref = refereeOf(l); const rw = refWallet.get(ref) ?? null;
      const a = attributeSignupAward({
        points: l.points,
        reason: l.reason, programId: l.program_id, chainId: l.chain_id, fundingState: l.funding_state,  policyVersion: l.policy_version ?? null,
        reservationId: l.reservation_id ?? null, ledgerWallet: l.wallet_address ?? null, refereeCreatedAt: created.get(ref) ?? null,
        refereeEmailVerified: email.get(ref) ?? false, recipientBoundWallet: boundWallet, refereeWalletAwardCount: rw ? counts.get(rw) ?? 0 : 0,
        refereeWalletMatches: !!rw && boundByReferee.get(ref) === rw,
        programFundingVerified: !!budget?.funding_verified,
      });
      if (a === "MAINNET_SIGNUP_ALLOCATION") out.add(l.id);
    }
  } catch { throw new Error('Signup attribution unavailable; no balance assumed'); }
  return out;
}
