import { expect, it } from 'vitest';
import { canonicalLedgerEvidence, type CanonicalStoredActivity } from './canonicalLedgerEvidence';
const l={chain_id:677,tx_hash:'tx',source_log_index:8,verified_activity_id:'activity',wallet_address:'wallet'};
const v:CanonicalStoredActivity={activity_id:'activity',source_chain_id:677,source_tx_hash:'tx',source_log_index:8,user_wallet:'wallet',kind:'SWAP_EXECUTED',status:'CONFIRMED',evidence_source:'ROUTER_V4_SWAP_ACTIVITY',amount_raw:'5'};
it('matches Mainnet activity and exact log identity',()=>{expect(canonicalLedgerEvidence(l,v)).toBe(true);});
it.each([968,56,97,1024])('forged ledger 677 with actual activity chain %s is rejected',source_chain_id=>{expect(canonicalLedgerEvidence(l,{...v,source_chain_id})).toBe(false);});
it('rejects bridge, arbitrary DEX, zero amount, failed receipt, log or wallet mismatch',()=>{for(const invalid of [{kind:'BRIDGE_COMPLETED'},{evidence_source:'ARBITRARY_DEX'},{amount_raw:'0'},{status:'FAILED'},{source_log_index:9},{user_wallet:'other'}])expect(canonicalLedgerEvidence(l,{...v,...invalid})).toBe(false);});