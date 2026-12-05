/**
 * V12.4A — server-only FLOW Points V2 ledger + referral milestone engine.
 *
 * All economics here are decided from server-derived values only (verified USD
 * from canonical on-chain evidence). Idempotency is enforced twice: a unique
 * index on `flow_points_ledger.activity_key`, and a unique
 * (referrer, referee, milestone) constraint on `referral_milestone_awards`.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getRewardSettings } from "@/lib/appConfig.server";
import { validateApprovedRewardPolicy } from './approvedRewardPolicy';
import { completeRewardRead } from './completeRewardRead';
import {
  DEFAULT_FLOW_POINTS_V2_POLICY,
  FLOW_POINTS_V2_VERSION,
  type FlowPointsV2Policy,
  CORE_SWAP_LEDGER_REASONS,
  isRapidReverseRoundTrip,
  isSelfReferral,
  type LedgerReason,
  type ReferralMilestoneId,
  coreSwapAward,
  isFlowPointsV2Active,
  referralMilestonesDue,
  referralMonthlyCapReached,
  referralRelationshipEligible,
  utcDayKey,
  utcMonthKey,
} from "./flowPointsV2";

/** Merge admin-published reward settings into the typed V2 policy. */
export async function resolveFlowPointsV2Policy(): Promise<FlowPointsV2Policy> {
  const s: any = await getRewardSettings();
  const d = DEFAULT_FLOW_POINTS_V2_POLICY;
  const n = (v: any, f: number) => (Number.isFinite(Number(v)) ? Number(v) : f);
  return validateApprovedRewardPolicy({
    version: FLOW_POINTS_V2_VERSION,
    effectiveAt: typeof s?.v2EffectiveAt === "string" && s.v2EffectiveAt ? s.v2EffectiveAt : d.effectiveAt,
    minSwapUsd: n(s?.minSwapUsd, d.minSwapUsd),
    dailyCoreSwapCap: n(s?.dailyCoreSwapCap, d.dailyCoreSwapCap),
    referralMilestoneFirstSwap: n(s?.referralMilestoneFirstSwap, d.referralMilestoneFirstSwap),
    referralMilestoneVolumeUsd: n(s?.referralClaimMinSwapUsd, d.referralMilestoneVolumeUsd),
    referralMilestoneVolume: n(s?.referralMilestoneVolume, d.referralMilestoneVolume),
    referralMilestoneActiveDays: d.referralMilestoneActiveDays,
    referralMilestoneActiveDaysPoints: n(
      s?.referralMilestoneActiveDaysPoints,
      d.referralMilestoneActiveDaysPoints,
    ),
    referralMaxPerReferredUser: n(s?.referralMaxPerReferredUser, d.referralMaxPerReferredUser),
    referralMonthlyCap: n(s?.referralMonthlyCap, d.referralMonthlyCap),
  });
}

/** Sum of core-swap points already granted to a bound wallet for a UTC day. */
export async function awardedCoreSwapPointsToday(walletAddress: string, dayKey: string) {
  const data = await completeRewardRead((from, to) => supabaseAdmin
    .from("flow_points_ledger")
    .select("points")
    .eq("wallet_address", walletAddress)
    .eq('chain_id', 677)
    .in("reason", [...CORE_SWAP_LEDGER_REASONS])
    .eq("day_key", dayKey).eq('provenance_state', 'VERIFIED').order('id').range(from, to));
  return (data ?? []).reduce((sum: number, r: any) => sum + Number(r.points ?? 0), 0);
}

export interface CoreSwapAccrual {
  award: number;
  base: number;
  reason: LedgerReason;
  /** false when the canonical activity was already recorded (replay). */
  recorded: boolean;
  policy: FlowPointsV2Policy;
  /** V15.3M — set when settlement was refused for missing canonical identity. */
  failClosedReason?: 'MISSING_VERIFIED_ACTIVITY_ID' | 'MISSING_SOURCE_LOG_INDEX' | 'UNVERIFIED_MAINNET_EVIDENCE';
}

/**
 * Compute and record the V2 core-swap accrual for one canonical verified
 * activity.
 *
 * V15.3M — canonical economic identity:
 *   • `verifiedActivityId` is the economic idempotency identity (unique index).
 *   • `sourceLogIndex` is the ACTUAL receipt log index of the canonical
 *     SwapActivity event. It is never substituted or invented — `?? 0` is
 *     forbidden, because log index 0 is a real event position.
 *   • Missing either value fails closed: no ledger row, no points.
 * Returns `award: 0, recorded: false` for a replay of the same activity.
 */
export async function accrueCoreSwapPoints(input: {
  userId: string;
  walletAddress: string;
  verifiedUsd: number;
  chainId: number;
  txHash: string;
  /** Canonical verified_activities.activity_id. Required. */
  verifiedActivityId: string;
  /** Actual canonical SwapActivity receipt log index. Required. */
  sourceLogIndex: number;
  /** Decoded canonical tokens (anti-wash round-trip signal). */
  tokenIn?: string;
  tokenOut?: string;
  at?: Date;
}): Promise<CoreSwapAccrual> {
  const policy = await resolveFlowPointsV2Policy();
  const at = input.at ?? new Date();
  const dayKey = utcDayKey(at);
  const wallet = input.walletAddress.toLowerCase();

  const activityId = input.verifiedActivityId?.trim().toLowerCase();
  if (!activityId) {
    return {
      award: 0,
      base: 0,
      reason: "CORE_SWAP_V2",
      recorded: false,
      policy,
      failClosedReason: "MISSING_VERIFIED_ACTIVITY_ID",
    };
  }
  const logIndex = input.sourceLogIndex;
  if (!Number.isInteger(logIndex) || logIndex < 0) {
    return {
      award: 0,
      base: 0,
      reason: "CORE_SWAP_V2",
      recorded: false,
      policy,
      failClosedReason: "MISSING_SOURCE_LOG_INDEX",
    };
  }

  const refuse = (): CoreSwapAccrual => ({ award: 0, base: 0, reason: 'CORE_SWAP_V2', recorded: false, policy, failClosedReason: 'UNVERIFIED_MAINNET_EVIDENCE' });
  if (input.chainId !== 677) return refuse();
  const { data: profile, error: profileError } = await supabaseAdmin.from('profiles').select('wallet_address').eq('id', input.userId).maybeSingle();
  if (profileError || profile?.wallet_address?.toLowerCase() !== wallet) return refuse();
  // This writer is itself a trust boundary: caller numbers and activity IDs are hints.
  const { ingestMainnetRouterV4Swap } = await import('@/lib/activity/mainnetRouterV4Ingest.server');
  const { ingestMainnetRouterV3Swap } = await import('@/lib/activity/mainnetRouterV3Ingest.server');
  let verified: import('@/lib/activity/mainnetRouterV4Ingest.server').MainnetV4IngestResult | import('@/lib/activity/mainnetRouterV3Ingest.server').MainnetV3IngestResult = await ingestMainnetRouterV4Swap(input.txHash, wallet);
  if (verified.status === 'REJECTED') verified = await ingestMainnetRouterV3Swap(input.txHash, wallet);
  if (verified.status !== 'VERIFIED' || verified.activity.activityId.toLowerCase() !== activityId || verified.activity.logIndex !== logIndex || verified.verifiedUsd == null || !Number.isFinite(verified.verifiedUsd)) return refuse();
  const eventAt = new Date(verified.activity.occurredAt * 1000);
  input = { ...input, verifiedUsd: verified.verifiedUsd, tokenIn: verified.activity.tokenIn, tokenOut: verified.activity.tokenOut, at: new Date(verified.activity.occurredAt * 1000) };
  if (!isFlowPointsV2Active(eventAt, policy)) return refuse();
  const eventDay = utcDayKey(eventAt);
  const activityKey = `${input.chainId}:${input.txHash.toLowerCase()}:${logIndex}`;

  const alreadyToday = await awardedCoreSwapPointsToday(wallet, eventDay);
  const computed: { award: number; base: number; reason: LedgerReason } = {
    ...coreSwapAward(input.verifiedUsd, alreadyToday, policy),
  };

  // Anti-wash: rapid reverse-pair round trip → REVIEW (0 until resolved).
  if (input.tokenIn && input.tokenOut && computed.award > 0) {
    const since = new Date(eventAt.getTime() - 10 * 60 * 1000).toISOString();
    const recent = await completeRewardRead((f,t) => supabaseAdmin
      .from("flow_points_ledger")
      .select("metadata, created_at")
      .eq("wallet_address", wallet)
      .eq('chain_id', 677).eq('day_key', eventDay).eq('provenance_state', 'VERIFIED').order('id').range(f,t));
    const prior = (recent ?? [])
      .map((r: any) => ({
        tokenIn: String(r.metadata?.tokenIn ?? ""),
        tokenOut: String(r.metadata?.tokenOut ?? ""),
        at: new Date(r.metadata?.occurredAt ?? r.created_at).getTime(),
      }))
      .filter((p) => p.tokenIn && p.tokenOut && p.at >= new Date(since).getTime() && p.at <= eventAt.getTime());
    if (
      isRapidReverseRoundTrip(prior, { tokenIn: input.tokenIn, tokenOut: input.tokenOut, at: eventAt.getTime() })
    ) {
      computed.award = 0;
      computed.reason = "ANTI_ABUSE_REVIEW";
    }
  }

  const { error } = await supabaseAdmin.from("flow_points_ledger").insert({
    user_id: input.userId,
    policy_version: policy.version,
    reason: computed.reason,
    points: computed.award,
    base_points: computed.base,
    verified_usd: input.verifiedUsd,
    chain_id: input.chainId,
    tx_hash: input.txHash.toLowerCase(),
    source_log_index: logIndex,
    verified_activity_id: activityId,
    activity_key: activityKey,
    wallet_address: wallet,
    program_id: 'CORE_SWAP',
    funding_state: computed.reason === 'ANTI_ABUSE_REVIEW' ? 'REVIEW' : 'UNFUNDED',
    day_key: eventDay,
    provenance_state: 'VERIFIED',
    metadata: {
      policyVersion: policy.version,
      validationStatus: computed.reason === 'ANTI_ABUSE_REVIEW' ? 'REVIEW' : 'PASS',
      originalEligiblePoints: computed.award,
      originalBasePoints: computed.base,
      originalVerifiedUsd: input.verifiedUsd,
      valuationEvidence: verified.valuationEvidence ?? null,
      validationChecks: { canonicalReceipt: true, boundWallet: true, policy: true, duplicateGuard: 'DATABASE_UNIQUE_ACTIVITY', dailyLimitGuard: 'DATABASE_SERIALIZED_WALLET_DAY', antiWash: computed.reason !== 'ANTI_ABUSE_REVIEW' },
      valuationSource: 'SERVER_BOT_DEX_PRICE_POLICY',
      valuationObservedAt: new Date().toISOString(),
      occurredAt: eventAt.toISOString(),
      evidenceSource: verified.activity.evidenceSource,
      dailyCoreSwapCap: policy.dailyCoreSwapCap,
      alreadyAwardedToday: alreadyToday,
      tokenIn: input.tokenIn?.toLowerCase() ?? null,
      tokenOut: input.tokenOut?.toLowerCase() ?? null,
    },
  } as never);

  if (error) {
    // 23505 = the canonical activity is already in the ledger: never pay twice.
    const { classifyPersistenceError } = await import("./rewardDiagnostics");
    const { recordRewardDiagnostic } = await import("./rewardDiagnostics.server");
    await recordRewardDiagnostic({
      stage: "core_swap_ledger", outcome: classifyPersistenceError(error) ?? "PERSISTENCE_REJECTED",
      chainId: input.chainId, txHash: input.txHash, detail: (error as any).message,
    });
    return { award: 0, base: computed.base, reason: computed.reason, recorded: false, policy };
  }
  {
    const { recordRewardDiagnostic } = await import("./rewardDiagnostics.server");
    await recordRewardDiagnostic({
      stage: "core_swap_ledger",
      outcome: computed.reason === "ANTI_ABUSE_REVIEW" ? "ANTI_ABUSE_REVIEW" : "CREDITED",
      chainId: input.chainId, txHash: input.txHash, detail: `${computed.reason} ${computed.award}`,
    });
  }
  return {
    award: computed.award,
    base: computed.base,
    reason: computed.reason,
    recorded: true,
    policy,
  };
}

/** Qualified activity state for a referred user, derived from the V2 ledger. */
export async function refereeQualifiedState(userId: string) {
  const data = await completeRewardRead((from, to) => supabaseAdmin
    .from("flow_points_ledger")
    .select("points, verified_usd, day_key")
    .eq("user_id", userId)
    .eq("chain_id", 677)
    .in("reason", [...CORE_SWAP_LEDGER_REASONS]).eq("provenance_state", "VERIFIED").order('id').range(from, to));
  const rows = (data ?? []).filter((r: any) => Number(r.points ?? 0) > 0);
  const days = new Set(rows.map((r: any) => String(r.day_key ?? "")));
  return {
    qualifiedSwapCount: rows.length,
    qualifiedVolumeUsd: rows.reduce((s: number, r: any) => s + Number(r.verified_usd ?? 0), 0),
    qualifiedActiveDays: days.size,
  };
}

/**
 * Grant any due referral milestones to the referrer of `refereeId`.
 * Returns the total points granted (0 when nothing is due or a cap applies).
 */
export async function grantReferralMilestones(input: {
  refereeId: string;
  referrerId: string;
  refereeWalletBound: boolean;
  referrerWallet?: string | null;
  refereeWallet?: string | null;
  at?: Date;
}): Promise<{ granted: number; milestones: ReferralMilestoneId[] }> {
  const policy = await resolveFlowPointsV2Policy();
  const at = input.at ?? new Date();
  const monthKey = utcMonthKey(at);

  if (
    !referralRelationshipEligible({
      referrerId: input.referrerId,
      refereeId: input.refereeId,
      refereeWalletBound: input.refereeWalletBound,
    })
  ) {
    return { granted: 0, milestones: [] };
  }
  if (
    isSelfReferral({
      referrerId: input.referrerId,
      refereeId: input.refereeId,
      referrerWallet: input.referrerWallet,
      refereeWallet: input.refereeWallet,
    })
  ) {
    return { granted: 0, milestones: [] };
  }

  const [{ data: existing }, { data: monthRows }, state] = await Promise.all([
    supabaseAdmin
      .from("referral_milestone_awards")
      .select("milestone")
      .eq("referrer_id", input.referrerId)
      .eq("referee_id", input.refereeId),
    supabaseAdmin
      .from("referral_milestone_awards")
      .select("referee_id")
      .eq("referrer_id", input.referrerId)
      .eq("month_key", monthKey),
    refereeQualifiedState(input.refereeId),
  ]);

  const granted = (existing ?? []).map((r: any) => String(r.milestone) as ReferralMilestoneId);
  const rewardedReferees = new Set((monthRows ?? []).map((r: any) => String(r.referee_id)));
  if (
    referralMonthlyCapReached(rewardedReferees.size, rewardedReferees.has(input.refereeId), policy)
  ) {
    // Attribution kept; one idempotent 0-point audit row per referee per month.
    if (referralMilestonesDue(state, granted, policy).length > 0) {
      const { error: capErr } = await supabaseAdmin.from("flow_points_ledger").insert({
        user_id: input.referrerId,
        policy_version: policy.version,
        reason: "REFERRAL_MONTHLY_CAP_REACHED",
        points: 0,
        base_points: 0,
        day_key: utcDayKey(at),
        activity_key: `refcap:${input.referrerId}:${input.refereeId}:${monthKey}`,
        metadata: { refereeId: input.refereeId, monthKey, policyVersion: policy.version },
      } as never);
      if (capErr) await logLedgerError("referral_cap_ledger", capErr);
    }
    return { granted: 0, milestones: [] };
  }

  const due = referralMilestonesDue(state, granted, policy);
  if (due.length === 0) return { granted: 0, milestones: [] };

  const awarded: ReferralMilestoneId[] = [];
  let points = 0;
  for (const milestone of due) {
    const { data, error } = await supabaseAdmin.rpc('award_referral_milestone_v366', {
      p_referrer: input.referrerId, p_referee: input.refereeId, p_milestone: milestone.id,
      p_month: monthKey, p_day: utcDayKey(at),
    });
    if (error) {
      // unique violation: milestone already paid; anything else is a real failure
      await logLedgerError("referral_milestone_award", error);
      continue;
    }
    const result = data as { granted?: number } | null;
    if (result?.granted === milestone.points) { points += milestone.points; awarded.push(milestone.id); }
  }

  return { granted: points, milestones: awarded };
}

/** True when new accruals are governed by V2 (i.e. now >= effectiveAt). */
export async function isFlowPointsV2Live(at: Date = new Date()): Promise<boolean> {
  const policy = await resolveFlowPointsV2Policy();
  return isFlowPointsV2Active(at, policy);
}

/** 0-point review/audit entry (pricing unavailable, finality pending, etc.). */
export async function recordReviewEntry(input: {
  userId: string;
  walletAddress: string;
  reason: Extract<LedgerReason, "PRICING_REVIEW" | "ANTI_ABUSE_REVIEW">;
  chainId: number;
  txHash: string;
  metadata?: Record<string, unknown>;
}) {
  const policy = await resolveFlowPointsV2Policy();
  const { error } = await supabaseAdmin.from("flow_points_ledger").insert({
    user_id: input.userId,
    policy_version: policy.version,
    reason: input.reason,
    points: 0,
    base_points: 0,
    chain_id: input.chainId,
    tx_hash: input.txHash.toLowerCase(),
    wallet_address: input.walletAddress.toLowerCase(),
    day_key: utcDayKey(),
    metadata: { ...(input.metadata ?? {}), policyVersion: policy.version },
  } as never);
  if (error) await logLedgerError("review_ledger", error, input.chainId, input.txHash);
  else {
    const { recordRewardDiagnostic } = await import("./rewardDiagnostics.server");
    const kind = String((input.metadata as any)?.kind ?? "");
    await recordRewardDiagnostic({
      stage: "review_ledger",
      outcome: input.reason === "PRICING_REVIEW" ? "VALUATION_UNAVAILABLE"
        : kind === "FINALITY_PENDING" ? "RETRY_SCHEDULED" : "ANTI_ABUSE_REVIEW",
      chainId: input.chainId, txHash: input.txHash,
    });
  }
}

async function logLedgerError(stage: string, error: any, chainId?: number, txHash?: string) {
  const { classifyPersistenceError } = await import("./rewardDiagnostics");
  const { recordRewardDiagnostic } = await import("./rewardDiagnostics.server");
  await recordRewardDiagnostic({
    stage, outcome: classifyPersistenceError(error) ?? "PERSISTENCE_REJECTED",
    chainId: chainId ?? null, txHash: txHash ?? null, detail: error?.message,
  });
}
