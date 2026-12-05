/** Row-level revalidation of recorded receipt identity. Never promotes provenance. */
export interface CanonicalLedgerIdentity { chain_id: number | null; tx_hash: string | null; source_log_index: number | null; verified_activity_id: string | null; wallet_address: string | null }
export interface CanonicalStoredActivity { activity_id: string; source_chain_id: number; source_tx_hash: string; source_log_index: number; user_wallet: string; kind: string; status: string; evidence_source: string | null; amount_raw: string }
export function canonicalLedgerEvidence(l: CanonicalLedgerIdentity, v: CanonicalStoredActivity | undefined): boolean {
  return l.chain_id === 677 && !!v && v.source_chain_id === 677 && v.kind === 'SWAP_EXECUTED' && v.status === 'CONFIRMED' && ['ROUTER_V3_RECEIPT','ROUTER_V4_SWAP_ACTIVITY'].includes(v.evidence_source ?? '')
    && /^\d+$/.test(v.amount_raw) && BigInt(v.amount_raw)>0n && l.verified_activity_id === v.activity_id
    && !!l.tx_hash && l.tx_hash.toLowerCase() === v.source_tx_hash.toLowerCase()
    && l.source_log_index != null && l.source_log_index >= 0 && l.source_log_index === v.source_log_index
    && !!l.wallet_address && l.wallet_address.toLowerCase() === v.user_wallet.toLowerCase();
}