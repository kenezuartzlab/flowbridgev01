/**
 * Row-scoped Vault V2 entitlement gate (pure).
 *
 * The canonical SQL source (vault_v2_canonical_sources) already proves, per award: BOT Mainnet 677, VERIFIED
 * provenance, confirmed on-chain activity, FUNDED reservation, verified program backing, current wallet binding,
 * VAULT_V2 destination and no prior allocation. This gate adds the independent ledger replay: the award itself
 * must be in the account's individually verified row set and the currently bound wallet must match.
 *
 * The account-wide classification compares a stored profile aggregate with the ledger. It describes unrelated
 * history (testnet rows, provenance-held rows, legacy aggregates) and is kept for reviewers and audit counts only:
 * it never admits a row that is not individually verified, and it no longer vetoes one that is.
 */
export type VaultRowReconciliation = { userId: string; classification: string; eligibleRowIds: string[]; wallet: string | null };
export type VaultRowGate = 'ELIGIBLE' | 'RECONCILIATION_MISSING' | 'ROW_NOT_INDIVIDUALLY_VERIFIED' | 'WALLET_BINDING_MISMATCH';

const CLEAN_ACCOUNT_HISTORY = new Set(['MATCH', 'EXPLAINED_DIFFERENCE']);
export const accountHistoryClean = (classification: string) => CLEAN_ACCOUNT_HISTORY.has(classification);

export function vaultRowGate(account: VaultRowReconciliation | undefined, row: { id: string; wallet: string }): VaultRowGate {
  if (!account) return 'RECONCILIATION_MISSING';
  if (!account.eligibleRowIds.includes(row.id)) return 'ROW_NOT_INDIVIDUALLY_VERIFIED';
  if (!account.wallet || account.wallet.toLowerCase() !== row.wallet.toLowerCase()) return 'WALLET_BINDING_MISMATCH';
  return 'ELIGIBLE';
}

/** Counts only: no account, wallet or award identifiers. */
export type VaultRowScopeAudit = {
  scannedRows: number; eligibleRows: number; eligiblePoints: number;
  /** Eligible rows whose account still carries an unrelated stored-balance discrepancy. */
  eligibleRowsWithAccountHistoryDiscrepancy: number;
  accountsWithHistoryDiscrepancy: number;
  heldRowNotIndividuallyVerified: number; heldWalletBindingMismatch: number; heldReconciliationMissing: number;
};

export function createVaultRowScopeAudit() {
  const flagged = new Set<string>();
  const audit: VaultRowScopeAudit = { scannedRows: 0, eligibleRows: 0, eligiblePoints: 0, eligibleRowsWithAccountHistoryDiscrepancy: 0, accountsWithHistoryDiscrepancy: 0, heldRowNotIndividuallyVerified: 0, heldWalletBindingMismatch: 0, heldReconciliationMissing: 0 };
  return {
    audit,
    record(gate: VaultRowGate, account: VaultRowReconciliation | undefined, points: number) {
      audit.scannedRows++;
      if (account && !accountHistoryClean(account.classification) && !flagged.has(account.userId)) { flagged.add(account.userId); audit.accountsWithHistoryDiscrepancy = flagged.size; }
      if (gate === 'ELIGIBLE') {
        audit.eligibleRows++; audit.eligiblePoints += points;
        if (account && !accountHistoryClean(account.classification)) audit.eligibleRowsWithAccountHistoryDiscrepancy++;
      } else if (gate === 'ROW_NOT_INDIVIDUALLY_VERIFIED') audit.heldRowNotIndividuallyVerified++;
      else if (gate === 'WALLET_BINDING_MISMATCH') audit.heldWalletBindingMismatch++;
      else audit.heldReconciliationMissing++;
    },
  };
}
