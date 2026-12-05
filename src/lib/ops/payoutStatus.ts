/** Presentation only. These states never authorize funding, renewal or signing. */
export function payoutStatus(input: {
  /** Software release acceptance. It is not a payout gate; null = tracked separately. */
  securityAccepted: boolean | null; evidenceBlocked: boolean; qualifiedFlow: number;
  scheduleNeedsRenewal: boolean; readyForReview: boolean; confirmed: boolean;
}) {
  const eligible = !input.evidenceBlocked && input.qualifiedFlow > 0;
  return {
    security: input.securityAccepted == null ? 'TRACKED SEPARATELY — NOT A PAYOUT GATE' : input.securityAccepted ? 'SECURITY READY' : 'SECURITY BLOCKED',
    evidence: input.evidenceBlocked ? 'REWARD EVIDENCE UNDER REVIEW' : 'REWARD EVIDENCE VERIFIED',
    batch: eligible ? 'BATCH ELIGIBLE' : 'BATCH INELIGIBLE',
    schedule: input.scheduleNeedsRenewal ? 'SCHEDULE NEEDS RENEWAL' : 'SCHEDULE VALID',
    publication: input.confirmed ? 'CONFIRMED ON-CHAIN' : eligible && input.readyForReview
      ? 'AWAITING AUTHORIZED SIGNATURE' : 'PUBLICATION BLOCKED',
    // Release acceptance is independent of reward payouts and never changes the payout next step.
    nextAction: input.evidenceBlocked || !eligible ? 'Re-check' : input.scheduleNeedsRenewal ? 'Review renewal proposal' : 'Review',
  };
}
