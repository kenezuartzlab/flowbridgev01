import { expect, it } from 'vitest';
import { type Hex } from 'viem';
import { hashPair, merkleClaimLeafHash } from '../../src/lib/rewards/merkleClaim';
import { RecoveryFenceHarness, recoverySourceHash, reviewEpoch4Recovery, type RecoveryLeaf, type RecoveryReview } from './epoch4RecoveryHarness';
function fixture(): RecoveryReview {
  const distributor: Hex = '0x0000000000000000000000000000000000000001';
  const leaves: RecoveryLeaf[] = Array.from({length:11},(_,index)=>({epochId:4,index,account:`0x${(index+2).toString(16).padStart(40,'0')}` as Hex,amount:((index===10?90n:100n)*10n**18n).toString(),proof:[],claimed:false}));
  const levels: Hex[][] = [leaves.map(leaf=>merkleClaimLeafHash({chainId:677,distributor,leaf}))];
  while ((levels.at(-1)?.length ?? 0)>1) { const prior=levels.at(-1) ?? []; const next: Hex[]=[]; for(let i=0;i<prior.length;i+=2){const a=prior[i];if(a)next.push(prior[i+1]?hashPair(a,prior[i+1] as Hex):a);}levels.push(next); }
  leaves.forEach((leaf,i)=>{let index=i;for(const level of levels.slice(0,-1)){const sibling=level[index^1];if(sibling)leaf.proof.push(sibling);index=Math.floor(index/2);}});
  const root=levels.at(-1)?.[0];if(!root)throw Error('missing root');
  return {chainId:677,distributor,epoch:4,root,sourceHash:recoverySourceHash(leaves),allocationWei:1090n*10n**18n,releasedWei:1090n*10n**18n,claimEnd:100,now:101,released:true,receipt:{status:'success',hash:`0x${'a'.repeat(64)}`,canonical:true,chainId:677,distributor,epoch:4,releasedWei:1090n*10n**18n},leaves};
}
it('11 immutable synthetic entitlements total 1090; review is never executable',()=>{const p=reviewEpoch4Recovery(fixture());expect(p.readyForFutureReview).toBe(true);expect(p.executable).toBe(false);expect(p.reissue).toHaveLength(11);expect(p.settledDeductionWei).toBe(1090n*10n**18n);});
it.each([968,56,97,1024])('wrong chain %s cannot reissue',chainId=>{expect(reviewEpoch4Recovery({...fixture(),chainId}).readyForFutureReview).toBe(false);});
it('unknown release and missing live claim evidence stay locked',()=>{const r=fixture();expect(reviewEpoch4Recovery({...r,receipt:null}).readyForFutureReview).toBe(false);if(r.receipt)r.receipt.status='unknown';expect(reviewEpoch4Recovery(r).readyForFutureReview).toBe(false);const p=fixture();const leaf=p.leaves[0];if(leaf)leaf.claimed=null;expect(reviewEpoch4Recovery(p).readyForFutureReview).toBe(false);});
it('changed amount, recipient, proof or root is rejected',()=>{for(const field of ['amount','account','proof','root']){const r=fixture(),l=r.leaves[0];if(!l)throw Error('leaf');if(field==='amount')l.amount='1';if(field==='account')l.account=r.distributor;if(field==='proof')l.proof=[];if(field==='root')r.root=`0x${'0'.repeat(64)}`;expect(reviewEpoch4Recovery(r).readyForFutureReview).toBe(false);}});
it('two competing allocation attempts cannot both commit or reroute through V2',()=>{const f=new RecoveryFenceHarness(),r=fixture();expect(f.acquire(r,'V1','a','a')).toBe(false);expect(f.acquire(r,'V2','b','a')).toBe(false);expect(f.acquire(r,'V1','b','a')).toBe(true);expect(f.acquire(r,'V1','c','a')).toBe(false);});