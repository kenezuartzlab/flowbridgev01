/** RPC chain and returned transaction identities are evidence, not caller hints. */
export function mainnetReceiptIdentity(chain: unknown, requested: string, receipt: { transactionHash?: string; blockHash?: string; blockNumber?: string }, tx: { hash?: string; blockHash?: string; blockNumber?: string }): boolean {
  return chain === '0x2a5' && /^0x[0-9a-f]{64}$/i.test(requested)
    && receipt.transactionHash?.toLowerCase() === requested.toLowerCase()
    && tx.hash?.toLowerCase() === requested.toLowerCase()
    && !!receipt.blockHash && receipt.blockHash.toLowerCase() === tx.blockHash?.toLowerCase()
    && !!receipt.blockNumber && receipt.blockNumber === tx.blockNumber;
}