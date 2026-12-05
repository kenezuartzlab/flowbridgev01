/** ISOLATED REVIEW HARNESS. Never imported by application, never adjusts settlement. */
import { keccak256, stringToHex, type Hex } from 'viem';
import { merkleClaimLeafHash, verifyMerkleProof, type MerkleClaimLeaf } from '../../src/lib/rewards/merkleClaim';
export interface RecoveryLeaf extends MerkleClaimLeaf { proof: Hex[]; claimed: boolean | null }
export interface RecoveryReview {
  chainId: number; distributor: Hex; epoch: number; root: Hex; sourceHash: Hex;
  allocationWei: bigint; releasedWei: bigint; claimEnd: number; now: number;
  released: boolean; receipt: { status: 'success' | 'reverted' | 'unknown'; hash: Hex; canonical: boolean; chainId: number; distributor: Hex; epoch: number; releasedWei: bigint } | null;
  leaves: RecoveryLeaf[];
}
export function recoverySourceHash(leaves: RecoveryLeaf[]): Hex {
  return keccak256(stringToHex(JSON.stringify(leaves.map(({ epochId,index,account,amount,proof }) => ({ epochId,index,account: account.toLowerCase(),amount,proof })).sort((a,b) => a.index-b.index))));
}
export function reviewEpoch4Recovery(r: RecoveryReview) {
  const fail = (reason: string) => ({ executable: false as const, readyForFutureReview: false, reason, reissue: [] as RecoveryLeaf[], settledDeductionWei: 0n });
  if (r.chainId !== 677 || r.epoch !== 4 || r.now <= r.claimEnd) return fail('WRONG_CHAIN_EPOCH_OR_WINDOW');
  if (!r.receipt || r.receipt.status !== 'success' || !r.receipt.canonical || !r.released) return fail('RELEASE_UNVERIFIED_OR_UNKNOWN');
  const tx = r.receipt;
  if (tx.chainId !== 677 || tx.distributor.toLowerCase() !== r.distributor.toLowerCase() || tx.epoch !== 4 || tx.releasedWei !== r.releasedWei || !/^0x[0-9a-f]{64}$/i.test(tx.hash)) return fail('RELEASE_RECEIPT_MISMATCH');
  if (r.leaves.length !== 11 || new Set(r.leaves.map(l => l.index)).size !== 11 || new Set(r.leaves.map(l => l.account.toLowerCase())).size !== 11 || recoverySourceHash(r.leaves) !== r.sourceHash) return fail('IMMUTABLE_SOURCE_MISMATCH');
  if (r.allocationWei !== 1090n * 10n ** 18n || r.leaves.reduce((s,l) => s+BigInt(l.amount),0n) !== r.allocationWei) return fail('ALLOCATION_MISMATCH');
  if (r.leaves.some(l => l.epochId !== 4 || l.claimed == null || BigInt(l.amount)<=0n || !verifyMerkleProof({ leaf: merkleClaimLeafHash({chainId:677,distributor:r.distributor,leaf:l}),proof:l.proof,root:r.root }))) return fail('CLAIM_STATE_OR_PROOF_INVALID');
  const reissue = r.leaves.filter(l => l.claimed === false);
  const remaining = reissue.reduce((s,l) => s+BigInt(l.amount),0n);
  if (remaining !== r.releasedWei) return fail('RELEASE_REMAINDER_MISMATCH');
  return { executable: false as const, readyForFutureReview: true, reason: 'TWO_PERSON_APPROVAL_AND_MANUAL_PUBLICATION_STILL_REQUIRED', reissue, settledDeductionWei: remaining };
}
/** Models atomic uniqueness across both destinations; this is NOT durable storage. */
export class RecoveryFenceHarness {
  private committed = new Set<string>();
  acquire(review: RecoveryReview, target: 'V1' | 'V2', approvedBy: string, proposedBy: string): boolean {
    if (target !== 'V1' || !approvedBy || approvedBy === proposedBy || !reviewEpoch4Recovery(review).readyForFutureReview) return false;
    const key = `${review.chainId}:${review.distributor.toLowerCase()}:${review.epoch}`;
    if (this.committed.has(key)) return false;
    this.committed.add(key); return true;
  }
}