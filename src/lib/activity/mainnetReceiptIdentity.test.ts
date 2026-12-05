import { expect, it } from 'vitest';
import { mainnetReceiptIdentity } from './mainnetReceiptIdentity';
const hash = `0x${'a'.repeat(64)}`, block = `0x${'b'.repeat(64)}`;
const receipt = { transactionHash: hash, blockHash: block, blockNumber: '0x10' };
const tx = { hash, blockHash: block, blockNumber: '0x10' };
it('requires actual RPC 677 and exact receipt/transaction/block identities', () => { expect(mainnetReceiptIdentity('0x2a5', hash, receipt, tx)).toBe(true); });
it.each(['0x3c8','0x38','0x61','0x400',null])('forged caller chain 677 cannot override RPC %s', chain => { expect(mainnetReceiptIdentity(chain, hash, receipt, tx)).toBe(false); });
it('rejects wrong transaction, missing block and reorganized transaction', () => {
  expect(mainnetReceiptIdentity('0x2a5', hash, { ...receipt, transactionHash: block }, tx)).toBe(false);
  expect(mainnetReceiptIdentity('0x2a5', hash, receipt, { ...tx, blockHash: hash })).toBe(false);
  expect(mainnetReceiptIdentity('0x2a5', hash, receipt, { hash })).toBe(false);
});