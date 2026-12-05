import { VAULT_V2_CONFIG, VAULT_V2_RELEASE } from './vaultV2';
import { type Address, type Hex } from 'viem';
import { readVaultV2 } from './vaultV2Read';

/** View-only. Never calls a reservation RPC, transfers Points or signs. */
export async function vaultV2OpsStatus() {
  const { supabaseAdmin:db } = await import('@/integrations/supabase/client.server');
  const [config,batches,allocations,budgets,attempts] = await Promise.all([
    db.from('reward_vault_v2_config').select('*').maybeSingle(),
    db.from('reward_vault_v2_batches').select('*').order('created_at',{ascending:false}).limit(20),
    db.from('reward_economic_award_allocations').select('destination,points'),
    db.from('reward_budgets').select('program_id,funding_verified,status,total_points,reserved_points'),
    db.from('reward_vault_v2_signing_attempts').select('*').order('created_at',{ascending:false}).limit(50),
  ]);
  if(config.error||batches.error||allocations.error||budgets.error||attempts.error) throw new Error('Vault status unavailable');
  const cfg=config.data;
  const live=cfg?.contract_address && cfg.code_hash && cfg.publisher ? await readVaultV2(undefined,{enabled:false,chainId:677,address:cfg.contract_address as Address,codeHash:cfg.code_hash as Hex,publisher:cfg.publisher as Address,cutoverVerified:cfg.cutover_accepted}).catch(()=>null) : null;
  // Complete count/sum over every canonical source (no first-page truncation).
  const [sources,candidates]=await Promise.all([db.rpc('vault_v2_source_summary'),db.from('reward_vault_v2_hash_candidates').select('operation_id,tx_hash,source,status,created_at').order('created_at',{ascending:false}).limit(50)]);
  if(sources.error||candidates.error) throw new Error('Canonical source review unavailable');
  const summary=Array.isArray(sources.data)?sources.data[0]:sources.data;
  const blockers=[...(!live?['MAINNET_DEPLOYMENT_NOT_VERIFIED']:[]),...(!cfg?.cutover_accepted?['OWNER_FUTURE_CUTOVER_AUTHORIZATION_REQUIRED']:[]),...(!live || live.free<=0n?['VAULT_PREFUNDING_REQUIRED']:[]),...(!live || live.batchCap<=0n?['ADMIN_AUTHORIZED_LIMITS_REQUIRED']:[])];
  const enabled=Boolean(cfg?.financial_enabled&&cfg.deployment_verified&&cfg.cutover_accepted&&cfg.authorized_by&&live&&!live.paused&&live.batchCap>0n&&live.dailyCap>=live.batchCap);
  const [pipeline,publisherOpsRole]=await Promise.all([loadVaultPipeline(db,cfg?.cutover_at??null,budgets.data??[]).catch(()=>null),publisherAccountRole(db,cfg?.publisher??null).catch(()=>null)]);
  const carryover=await (await import('./legacyCarryover.server')).reviewLegacyCarryover(db);
  return {release:VAULT_V2_RELEASE,enabled,attempts:attempts.data??[],hashCandidates:candidates.data??[],configuration:config.data??{enabled:false,chain_id:677,contract_address:null,code_hash:null,cutover_at:null},live:live?Object.fromEntries(Object.entries(live).map(([k,v])=>[k,typeof v==='bigint'?v.toString():v])):null,
    carryover,batches:batches.data??[],programs:budgets.data??[],allocatedPoints:(allocations.data??[]).reduce((sum,r)=>sum+r.points,0),
    blockers,review:{scope:'NEW_POST_CUTOVER_AWARDS_ONLY',legacy:'All earlier awards and existing Merkle obligations remain V1; no historical mapping.',sourceCount:Number(summary?.source_count??0),sourcePoints:Number(summary?.source_points??0),cutoverAt:cfg?.cutover_at??null,destinationFence:'IMMUTABLE_EARNING_TIME',sourceProof:'CANONICAL_LEDGER_RESERVATION_BINDING_POLICY_AND_RECONCILIATION',activationSequence:['Owner deploys and prefunds; verifies governance and limits.','Super Admin authorizes a future new-award cutover.','Publisher signs one immutable creditBatch; credits appear after canonical receipt verification.']},
    pipeline,publisherOpsRole,creditAction:null,sourceConfig:VAULT_V2_CONFIG};
}
type Db = Awaited<typeof import('@/integrations/supabase/client.server')>['supabaseAdmin'];
const PAGE=1000, MAX_PAGES=50;
/** SELECT-only. Truncation or any read failure throws so the caller reports UNKNOWN, never zero. */
async function pageAll<T>(fetch:(from:number,to:number)=>PromiseLike<{data:T[]|null;error:unknown}>):Promise<T[]>{
  const out:T[]=[];
  for(let p=0;p<MAX_PAGES;p++){const r=await fetch(p*PAGE,p*PAGE+PAGE-1);if(r.error||!r.data)throw new Error('PIPELINE_UNAVAILABLE');out.push(...r.data);if(r.data.length<PAGE)return out;}
  throw new Error('PIPELINE_TRUNCATED');
}
async function loadVaultPipeline(db:Db,cutoverAt:string|null,programs:{program_id:string;funding_verified:boolean;status:string}[]){
  if(!cutoverAt)return null;
  const {summarizePipeline}=await import('@/lib/ops/vaultV2NextAction');
  const dest=await pageAll<{ledger_id:string}>((a,b)=>db.from('reward_award_destinations').select('ledger_id').eq('destination','VAULT_V2').order('ledger_id').range(a,b));
  const alloc=new Set((await pageAll<{ledger_id:string|null}>((a,b)=>db.from('reward_economic_award_allocations').select('ledger_id').order('ledger_id').range(a,b))).map(r=>r.ledger_id));
  const rows=[];const ids=dest.map(d=>d.ledger_id);
  for(let i=0;i<ids.length;i+=200){
    const r=await db.from('flow_points_ledger').select('id,program_id,chain_id,funding_state,provenance_state,points,created_at').in('id',ids.slice(i,i+200)).gt('created_at',cutoverAt);
    if(r.error||!r.data)throw new Error('PIPELINE_UNAVAILABLE');
    rows.push(...r.data.map(x=>({program_id:String(x.program_id),chain_id:x.chain_id as number|null,funding_state:String(x.funding_state),provenance_state:String(x.provenance_state),points:Number(x.points),allocated:alloc.has(x.id)})));
  }
  return summarizePipeline(rows,programs);
}
/** Role label only (no email/identity) of the Ops account whose bound wallet equals the live publisher. */
async function publisherAccountRole(db:Db,publisher:string|null){
  if(!publisher)return null;
  const prof=await db.from('profiles').select('id').ilike('wallet_address',publisher).limit(2);
  if(prof.error||prof.data?.length!==1)return null;
  const u=await db.auth.admin.getUserById(prof.data[0].id);const email=u.data.user?.email;if(!email)return null;
  const a=await db.from('app_admins').select('role,disabled').ilike('email',email).maybeSingle();
  return a.data&&!a.data.disabled?String(a.data.role):null;
}
