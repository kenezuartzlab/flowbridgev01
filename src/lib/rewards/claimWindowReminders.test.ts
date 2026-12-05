import { expect, it } from 'vitest';
import { claimWindowReminders } from './claimWindowReminders';
import type { RoundView } from './mainnetClaimRounds';
const account = '0x1111111111111111111111111111111111111111';
const round = (seconds: number): RoundView => ({ epochId: 5,index:0,account,amount:'1',status:'CLAIMABLE',message:'',claimStart:0,claimEnd:seconds,publicationTxHash:null,preparation:{claimable:true,chainId:677,distributor:account,epochId:5,index:0,account,amount:'1',proof:[],claimEnd:seconds} });
it('requires explicit opt-in',()=>{expect(claimWindowReminders([round(1000)],1,false)).toEqual([]);});
it('derives distinct 7-day and 48-hour reminder thresholds',()=>{
  expect(claimWindowReminders([round(7*86400)],0,true)[0]?.threshold).toBe('7d');
  expect(claimWindowReminders([round(48*3600)],0,true)[0]?.threshold).toBe('48h');
  expect(claimWindowReminders([round(8*86400)],0,true)).toEqual([]);
});
it.each(['READ_FAILED','EXPIRED','CLAIMED','ROOT_MISMATCH','PAUSED'] as const)('%s never produces a claim reminder',status=>{expect(claimWindowReminders([{...round(100),status}],1,true)).toEqual([]);});