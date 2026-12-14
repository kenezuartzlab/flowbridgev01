#!/usr/bin/env python3
"""Disposable local PostgreSQL ONLY. End-to-end + adversarial test of the UNAPPLIED
CORE_SWAP -> Vault V2 backing workflow against verbatim copies of the live funding functions. Never touches Cloud.
Run: nix shell nixpkgs#postgresql_17 -c python3 scripts/rewards/core-swap-backing-local.py"""
import pathlib, subprocess, tempfile, secrets, shutil, os, pwd, json, datetime, threading
root=pathlib.Path(__file__).resolve().parents[2]; base=pathlib.Path(tempfile.mkdtemp(prefix='backing-')); sock=base/'sock';sock.mkdir();data=base/'data';port=secrets.randbelow(8000)+45000
u=pwd.getpwnam('lovable')
def demote():
    if os.getuid()==0: os.setgroups([]);os.setgid(u.pw_gid);os.setuid(u.pw_uid)
def run(*a):
    r=subprocess.run(list(map(str,a)),preexec_fn=demote,capture_output=True,text=True)
    if r.returncode: raise SystemExit(f"{a[0]} failed: {r.stderr[-600:]}")
    return r
def sql(text,check=True,role=None):
    pre=f"SET ROLE {role};" if role else ''
    return subprocess.run(['psql','-X','-h',str(sock),'-p',str(port),'-U','lovable','-d','postgres','-v','ON_ERROR_STOP=1','-At','-c',pre+text],check=check,capture_output=True,text=True)
def val(text): return sql(text).stdout.strip().split('\n')[-1]
def fails(text,needle,role=None):
    r=sql(text,False,role); assert r.returncode!=0 and needle.lower() in r.stderr.lower(), f'expected failure "{needle}" got rc={r.returncode} {r.stderr[:300]} {r.stdout[:200]}'
passed=[]
def ok(name): passed.append(name)
VAULT='0x91f70c91b4273d0129abc3f14373fbb10ca59006'; CODE='0xdc9d2b315367b7a56fb3b9f4115ff81f8e954797caadad8d61e77399a16a75b1'
def chain(free=1006902,**over):
    c={'chainId':677,'contract':VAULT,'codeHash':CODE,'paused':False,'freeWei':str(free*10**18),'liabilitiesWei':str(1103*10**18),'blockNumber':'32700000','blockHash':'0x'+'ab'*32,'readAt':datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')}
    c.update(over); return "'"+json.dumps(c)+"'::jsonb"
OP="'00000000-0000-0000-0000-0000000000a1'"; SA="'00000000-0000-0000-0000-0000000000a2'"; SA2="'00000000-0000-0000-0000-0000000000a3'"
fixture=f"""
CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role;GRANT USAGE ON SCHEMA public TO anon,authenticated,service_role;
CREATE SCHEMA auth;CREATE TABLE auth.users(id uuid PRIMARY KEY,email_confirmed_at timestamptz,banned_until timestamptz);
CREATE TABLE profiles(id uuid PRIMARY KEY,email text,wallet_address text,created_at timestamptz DEFAULT now());
CREATE TABLE app_admins(email text PRIMARY KEY,role text,disabled boolean DEFAULT false);
CREATE TABLE admin_audit_events(event_id uuid DEFAULT gen_random_uuid(),actor_user_id uuid,actor_email text,actor_role text,object_type text,object_id text,action text,old_value jsonb,new_value jsonb,reason text,created_at timestamptz DEFAULT now());
CREATE TABLE reward_budgets(program_id text PRIMARY KEY,total_points bigint,reserved_points bigint,status text,funding_verified boolean,updated_at timestamptz DEFAULT now());
CREATE TABLE reward_budget_events(event_id uuid DEFAULT gen_random_uuid(),program_id text,delta_points bigint,actor_email text,reason text,created_at timestamptz DEFAULT now());
CREATE TABLE flow_points_ledger(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,policy_version text,reason text,points int,base_points int,verified_usd numeric,chain_id int,tx_hash text,source_log_index int,activity_key text,wallet_address text,day_key text,metadata jsonb,created_at timestamptz DEFAULT now(),verified_activity_id text,program_id text,reservation_id uuid,funding_state text DEFAULT 'UNFUNDED',referrer_id uuid,provenance_state text);
CREATE TABLE reward_reservations(reservation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),program_id text,ledger_id uuid UNIQUE,user_id uuid,wallet_address text,points int,created_at timestamptz DEFAULT now());
CREATE TABLE reward_funding_snapshots(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),program_id text,ledger_ids uuid[],total_points bigint,row_count int,account_count int,snapshot_hash text,evidence jsonb,status text DEFAULT 'PROPOSED',proposed_by uuid,proposed_by_email text,approved_by uuid,approved_by_email text,approved_at timestamptz,confirmed_by uuid,confirmed_by_email text,confirmed_at timestamptz,result jsonb,note text,created_at timestamptz DEFAULT now(),updated_at timestamptz DEFAULT now());
CREATE TABLE reward_ops_exceptions(id uuid DEFAULT gen_random_uuid(),kind text,severity text,dedupe_key text UNIQUE,detail text,corrective_action text,status text DEFAULT 'OPEN');
CREATE TABLE reward_award_destinations(ledger_id uuid PRIMARY KEY,economic_award_id text UNIQUE,destination text,cutover_at timestamptz,created_at timestamptz DEFAULT now());
CREATE TABLE reward_vault_v2_config(id boolean PRIMARY KEY,enabled boolean,chain_id int,contract_address text,code_hash text,cutover_at timestamptz,financial_enabled boolean,cutover_accepted boolean,deployment_verified boolean,verified_queue_enabled boolean);
CREATE TABLE reward_vault_v2_batches(batch_id text PRIMARY KEY,state text);
CREATE TABLE reward_economic_award_allocations(ledger_id uuid,economic_award_id text,user_id uuid,wallet text,program_id text,points int,destination text,vault_batch_id text);
CREATE TABLE verified_activities(activity_id text PRIMARY KEY,user_wallet text,kind text,source_chain_id bigint,source_tx_hash text,source_log_index int,status text);
CREATE TABLE legacy_carryover_snapshots(id uuid,policy text,verified_points bigint,goodwill_points bigint,status text,confirmed_at timestamptz);
CREATE TABLE legacy_carryover_budgets(snapshot_id uuid,verified_points bigint,goodwill_points bigint);
CREATE TABLE legacy_carryover_items(snapshot_id uuid,ledger_id uuid,economic_id text,user_id uuid,wallet text,points int,source text);
INSERT INTO reward_budgets VALUES('CORE_SWAP',1000000,1057,'ACTIVE',false),('SIGNUP_BONUS',1000000,2800,'ACTIVE',true);
INSERT INTO reward_vault_v2_config VALUES(true,true,677,'{VAULT}','{CODE}','2026-11-03T04:19:42Z',true,true,true,true);
INSERT INTO app_admins VALUES('op@x.io','internal_operator',false),('sa@x.io','super_admin',false),('sa2@x.io','super_admin',false);
INSERT INTO profiles(id,email,wallet_address) VALUES({OP},'op@x.io','0x00000000000000000000000000000000000000a1'),({SA},'sa@x.io','0x00000000000000000000000000000000000000a2'),({SA2},'sa2@x.io','0x00000000000000000000000000000000000000a3');
"""
# 5 wallets x 20 awards: 100 awards / 9,015 PTS (95 x 90 + 5 x 93), like the live post-cutover candidate set.
def award(i,user,wallet,points,chain_id=677,prov='VERIFIED',dest=True,created='2026-11-20T00:00:00Z',usd=None,tag='c'):
    lid=f"'10000000-0000-0000-0000-{tag}{i:011d}'".replace('c','c') ; tx='0x'+f'{abs(hash((tag,i)))%16**64:064x}'
    s=f"INSERT INTO flow_points_ledger(id,user_id,policy_version,reason,points,base_points,verified_usd,chain_id,tx_hash,source_log_index,activity_key,wallet_address,day_key,created_at,verified_activity_id,program_id,provenance_state) VALUES({lid},{user},'FLOW_POINTS_V2','CORE_SWAP_V2',{points},{points},{usd if usd is not None else points+0.5},{chain_id},'{tx}',{i},'{tag}{i}','{wallet}','d','{created}','{tag}act{i}','CORE_SWAP','{prov}');"
    s+=f"INSERT INTO verified_activities VALUES('{tag}act{i}','{wallet}','SWAP_EXECUTED',{chain_id},'{tx}',{i},'CONFIRMED');"
    if dest: s+=f"INSERT INTO reward_award_destinations(ledger_id,economic_award_id,destination,cutover_at) VALUES({lid},'{chain_id}:swap:{tx}:{i}','VAULT_V2','2026-11-03T04:19:42Z');"
    return lid,s
for p in (base,sock):os.chown(p,u.pw_uid,u.pw_gid) if os.getuid()==0 else None
started=False
try:
    run('initdb','-D',data,'-A','trust','--no-locale','-U','lovable');run('pg_ctl','-D',data,'-o',f'-k {sock} -p {port} -h 127.0.0.1','-l',base/'postgres.log','-w','start');started=True
    sql(fixture)
    sql((root/'scripts/rewards/fixtures/live-funding-functions-20261209.sql').read_text())
    sql((root/os.environ.get('BACKING_SQL','docs/security/review-only/core-swap-vault-v2-backing.release-20261215.sql')).read_text())
    users=[];seed=''
    for w in range(5):
        uid=f"'20000000-0000-0000-0000-00000000000{w}'";wal=f'0x{w+1:040x}';users.append((uid,wal))
        seed+=f"INSERT INTO auth.users VALUES({uid},now(),NULL);INSERT INTO profiles(id,email,wallet_address) VALUES({uid},'u{w}@x.io','{wal}');"
    ids=[]
    for i in range(100):
        uid,wal=users[i%5];lid,s=award(i,uid,wal,93 if i<5 else 90);ids.append(lid);seed+=s
    extra={}
    for name,kw in {'testnet':dict(chain_id=968),'bnb':dict(chain_id=56),'pending':dict(prov='PENDING'),'legacy':dict(dest=False,created='2026-10-20T00:00:00Z'),'overpoints':dict(usd=4)}.items():
        lid,s=award(len(extra),users[0][0],users[0][1],50,tag='e',**kw) if False else award(900+len(extra),users[0][0],users[0][1],50,**kw);extra[name]=lid;seed+=s
    lid,s=award(950,users[0][0],'0x00000000000000000000000000000000000000ff',50);extra['walletmismatch']=lid;seed+=s
    for n,(uid,wal,conf,ban) in enumerate([("'20000000-0000-0000-0000-000000000091'",'0x'+'91'*20,'NULL','NULL'),("'20000000-0000-0000-0000-000000000092'",'0x'+'92'*20,'now()',"now()+interval '1 day'")]):
        seed+=f"INSERT INTO auth.users VALUES({uid},{conf},{ban});INSERT INTO profiles(id,email,wallet_address) VALUES({uid},'h{n}@x.io','{wal}');"
        lid,s=award(980+n,uid,wal,50);extra['unconfirmed account' if n==0 else 'banned account']=lid;seed+=s
    sql(seed)
    arr=lambda xs:'ARRAY['+','.join(xs)+']::uuid[]'
    assert val("SELECT count(*)||':'||sum(points) FROM flow_points_ledger WHERE id=ANY("+arr(ids)+")")=='100:9015'
    # --- 0. Before anything: nothing canonical, plain funding of a V2 award is fenced.
    assert val('SELECT count(*) FROM vault_v2_canonical_sources(NULL,false)')=='0'; ok('zero canonical sources / zero batch when nothing is funded')
    snap0=val(f"SELECT create_reward_funding_snapshot('CORE_SWAP',{arr(ids[:2])},{OP},'op@x.io','{{}}',NULL)")
    sql(f"UPDATE reward_funding_snapshots SET status='APPROVED',approved_by={SA},approved_by_email='sa@x.io' WHERE id='{snap0}'")
    fails(f"SELECT confirm_reward_funding_snapshot('{snap0}',{SA},'sa@x.io','super_admin',(SELECT snapshot_hash FROM reward_funding_snapshots WHERE id='{snap0}'))",'requires confirmed Vault V2 program backing'); ok('no program approval: legacy confirmation cannot fund a Vault V2 award')
    fails(f"SELECT confirm_vault_v2_funding_snapshot('{snap0}',{SA},'sa@x.io','super_admin',(SELECT snapshot_hash FROM reward_funding_snapshots WHERE id='{snap0}'),{chain()})",'not covered by a confirmed Vault V2 program backing'); ok('no program approval: Vault V2 funding wrapper rejects unbacked awards')
    sql(f"UPDATE reward_funding_snapshots SET status='REJECTED' WHERE id='{snap0}'")
    assert val("SELECT count(*) FROM flow_points_ledger WHERE funding_state='FUNDED'")=='0'
    # --- 1. Propose: adversarial inputs.
    P=lambda xs,c=None,actor=OP,email='op@x.io':f"SELECT propose_program_backing('CORE_SWAP',{arr(xs)},{actor},'{email}',{c or chain()},'test')"
    for name,needle in [('testnet','not verified unfunded Mainnet'),('bnb','not verified unfunded Mainnet'),('pending','not verified unfunded Mainnet'),('legacy','not verified unfunded Mainnet'),('overpoints','not verified unfunded Mainnet'),('walletmismatch','not verified unfunded Mainnet'),('unconfirmed account','not verified unfunded Mainnet'),('banned account','not verified unfunded Mainnet')]:
        fails(P(ids[:1]+[extra[name]]),needle); ok(f'propose rejects {name} award')
    fails(P(ids[:1]+ids[:1]),'exact distinct'); ok('propose rejects duplicate ids')
    fails(P(ids,chain(codeHash='0x'+'00'*32)),'code identity mismatch'); ok('propose rejects tampered code hash')
    fails(P(ids,chain(contract='0x'+'11'*20)),'code identity mismatch'); ok('propose rejects wrong contract')
    fails(P(ids,chain(chainId=968)),'BOT Mainnet 677'); ok('propose rejects testnet chain evidence')
    fails(P(ids,chain(paused=True)),'paused'); ok('propose rejects paused vault')
    fails(P(ids,chain(free=9014)),'insufficient unencumbered'); ok('propose rejects low vault backing')
    fails(P(ids,chain(readAt='2026-01-01T00:00:00.000Z')),'stale'); ok('propose rejects stale chain read')
    fails(P(ids,actor="'00000000-0000-0000-0000-0000000000ff'",email='nobody@x.io'),'Current admin required'); ok('propose rejects non-admin')
    fails(f"SELECT propose_program_backing('SIGNUP_BONUS',{arr(ids)},{OP},'op@x.io',{chain()},NULL)",'does not use Vault V2 backing'); ok('propose rejects other programs')
    for role in ('anon','authenticated'):
        fails(P(ids),'permission denied',role)
    ok('anon/authenticated cannot execute backing RPCs'); 
    assert val("SELECT has_function_privilege('authenticated','confirm_program_backing(uuid,uuid,text,text,jsonb)','EXECUTE')::text||has_function_privilege('anon','confirm_vault_v2_funding_snapshot(uuid,uuid,text,text,text,jsonb)','EXECUTE')::text||has_table_privilege('authenticated','reward_program_backings','SELECT')::text")=='falsefalsefalse'
    # --- 2. Propose (operator), no circular precondition: program is still funding_verified=false.
    r=json.loads(val(P(ids))); bid=r['id']; h=r['hash']; assert (r['points'],r['rows'],r['wallets'])==(9015,100,5); ok('operator proposes 100 awards / 9,015 PTS / 5 wallets while program is unverified')
    fails(P(ids[:3]),'already covered'); ok('overlapping proposal rejected')
    assert val("SELECT funding_verified::text||':'||reserved_points FROM reward_budgets WHERE program_id='CORE_SWAP'")=='false:1057'
    D=lambda actor,email,dec='APPROVED',hh=None:f"SELECT decide_program_backing('{bid}',{actor},'{email}','{dec}','{hh or h}')"
    fails(D(OP,'op@x.io'),'super admin required'); ok('operator cannot approve')
    sql("INSERT INTO app_admins VALUES('tmp@x.io','super_admin',false)")
    sql(f"UPDATE app_admins SET role='super_admin' WHERE email='op@x.io'"); fails(D(OP,'op@x.io'),'proposer cannot decide'); sql("UPDATE app_admins SET role='internal_operator' WHERE email='op@x.io'"); ok('same proposer/approver rejected even as super admin')
    fails(D(SA,'sa@x.io',hh='00'),'hash mismatch'); ok('approval with wrong hash rejected')
    C=lambda actor=SA,email='sa@x.io',c=None,hh=None:f"SELECT confirm_program_backing('{bid}',{actor},'{email}','{hh or h}',{c or chain()})"
    fails(C(),'backing record is PROPOSED'); ok('confirm before approval rejected')
    sql(D(SA,'sa@x.io'))
    fails(D(SA2,'sa2@x.io'),'backing record is APPROVED'); ok('approval replay rejected')
    fails(C(OP,'op@x.io'),'super admin required'); ok('operator cannot confirm')
    fails(C(hh='ff'),'hash mismatch'); ok('confirm with wrong hash rejected')
    fails(C(c=chain(free=9014)),'insufficient unencumbered'); ok('confirm revalidates low vault backing')
    fails(C(c=chain(paused=True)),'paused'); ok('confirm revalidates pause')
    fails(C(c=chain(readAt='2026-01-01T00:00:00.000Z')),'stale'); ok('confirm rejects stale chain read')
    fails(f"UPDATE reward_program_backings SET authorized_points=1 WHERE id='{bid}'",'immutable'); fails(f"DELETE FROM reward_program_backings WHERE id='{bid}'",'immutable'); ok('backing terms immutable; no delete')
    assert val("SELECT status FROM reward_program_backings")=='APPROVED' and val("SELECT funding_verified::text FROM reward_budgets WHERE program_id='CORE_SWAP'")=='false'; ok('failed confirmations roll back fully')
    # ceiling
    sql("UPDATE reward_budgets SET total_points=10000 WHERE program_id='CORE_SWAP'"); fails(C(),'exceeds program ceiling'); sql("UPDATE reward_budgets SET total_points=1000000 WHERE program_id='CORE_SWAP'"); ok('confirm respects the unchanged program ceiling')
    # --- 3. Concurrent confirm race: exactly one CONFIRMED.
    outs=[]
    def go(a,e): outs.append(sql(C(a,e),False).stdout.strip().split('\n')[-1])
    ts=[threading.Thread(target=go,args=x) for x in [(SA,'sa@x.io'),(SA2,'sa2@x.io'),(SA,'sa@x.io')]]
    [t.start() for t in ts];[t.join() for t in ts]
    kinds=sorted(json.loads(o)['outcome'] for o in outs); assert kinds==['ALREADY_CONFIRMED','ALREADY_CONFIRMED','CONFIRMED'],kinds; ok('confirm race: one CONFIRMED, others ALREADY_CONFIRMED')
    assert val("SELECT funding_verified::text||':'||reserved_points||':'||total_points FROM reward_budgets WHERE program_id='CORE_SWAP'")=='true:1057:1000000'; ok('backing confirmed: verified flag set, reservations and 1,000,000 ceiling untouched')
    assert val("SELECT count(*) FROM admin_audit_events WHERE object_type='reward_backing' AND action='CONFIRMED' AND new_value->>'block'='32700000'")=='1'; ok('one audited confirmation with chain block')
    assert val('SELECT count(*) FROM vault_v2_canonical_sources(NULL,false)')=='0'; ok('verification alone credits nothing: still zero canonical sources')
    assert val('SELECT vault_v2_pinned_unfunded_points()')=='9015'
    # --- 4. Fund with the existing snapshot flow; V1<->V2 separation.
    mixed=val(f"SELECT create_reward_funding_snapshot('CORE_SWAP',{arr(ids[:2]+[extra['legacy']])},{OP},'op@x.io','{{}}',NULL)")
    sql(f"UPDATE reward_funding_snapshots SET status='APPROVED',approved_by={SA},approved_by_email='sa@x.io' WHERE id='{mixed}'")
    MH=f"(SELECT snapshot_hash FROM reward_funding_snapshots WHERE id='{mixed}')"
    fails(f"SELECT confirm_vault_v2_funding_snapshot('{mixed}',{SA},'sa@x.io','super_admin',{MH},{chain()})",'mixes Vault V2 and legacy'); fails(f"SELECT confirm_reward_funding_snapshot('{mixed}',{SA},'sa@x.io','super_admin',{MH})",'requires confirmed Vault V2 program backing'); ok('mixed V1/V2 snapshot rejected on both paths')
    sql(f"UPDATE reward_funding_snapshots SET status='REJECTED' WHERE id='{mixed}'")
    snap=val(f"SELECT create_reward_funding_snapshot('CORE_SWAP',{arr(ids)},{OP},'op@x.io','{{\"lane\":\"VAULT_V2\"}}',NULL)")
    SH=f"(SELECT snapshot_hash FROM reward_funding_snapshots WHERE id='{snap}')"
    F=lambda c=None,a=SA,e='sa@x.io',role='super_admin':f"SELECT confirm_vault_v2_funding_snapshot('{snap}',{a},'{e}','{role}',{SH},{c or chain()})"
    fails(F(),'Independent current super admin approval required'); ok('funding needs independent approval')
    sql(f"UPDATE reward_funding_snapshots SET status='APPROVED',approved_by={SA},approved_by_email='sa@x.io',approved_at=now() WHERE id='{snap}'")
    fails(F(c=chain(free=9014)),'insufficient unencumbered'); fails(F(c=chain(codeHash='0x'+'00'*32)),'code identity mismatch'); ok('funding confirm revalidates live vault backing and code identity')
    fails(f"SELECT confirm_reward_funding_snapshot('{snap}',{SA},'sa@x.io','super_admin',{SH})",'requires confirmed Vault V2 program backing'); ok('legacy path cannot fund backed V2 awards without live revalidation')
    fails(F(a=OP,e='op@x.io',role='internal_operator'),'super admin'); ok('operator cannot confirm funding')
    outs=[]
    def go2(): outs.append(sql(F(),False).stdout.strip().split('\n')[-1])
    ts=[threading.Thread(target=go2) for _ in range(3)];[t.start() for t in ts];[t.join() for t in ts]
    kinds=sorted(json.loads(o)['outcome'] for o in outs); assert kinds==['ALREADY_CONFIRMED','ALREADY_CONFIRMED','CONFIRMED'],kinds; ok('funding race: reserved exactly once')
    assert val("SELECT reserved_points FROM reward_budgets WHERE program_id='CORE_SWAP'")==str(1057+9015)
    assert val("SELECT count(*)||':'||count(DISTINCT ledger_id)||':'||sum(points) FROM reward_reservations")=='100:100:9015'; ok('1 earning = 1 reservation: 100 rows / 9,015 PTS')
    assert val("SELECT count(*)||':'||sum(points) FROM vault_v2_canonical_sources(NULL,false)")=='100:9015'; ok('funded awards now appear in the Vault V2 canonical scan: 100 / 9,015')
    assert val("SELECT count(*) FROM flow_points_ledger WHERE funding_state='FUNDED' AND id=ANY("+arr(list(extra.values()))+")")=='0'; ok('testnet/BNB/pending/legacy/mismatch awards never funded')
    assert val('SELECT vault_v2_uncredited_points()||\':\'||vault_v2_pinned_unfunded_points()')=='9015:0'
    # replay: re-propose backing / re-fund same awards
    fails(P(ids[:5]),'not verified unfunded Mainnet'); ok('funded awards cannot be re-proposed for backing')
    fails(f"SELECT create_reward_funding_snapshot('CORE_SWAP',{arr(ids[:5])},{OP},'op@x.io','{{}}',NULL)",'not fundable'); ok('funded awards cannot be funded twice')
    # --- 5. Credit (simulated local receipt) then nothing is re-creditable.
    sql("INSERT INTO reward_vault_v2_batches VALUES('0x"+'cd'*32+"','CREDITED');INSERT INTO reward_economic_award_allocations(ledger_id,economic_award_id,user_id,wallet,program_id,points,destination,vault_batch_id) SELECT l.id,d.economic_award_id,l.user_id,lower(l.wallet_address),'CORE_SWAP',l.points,'VAULT_V2','0x"+'cd'*32+"' FROM flow_points_ledger l JOIN reward_award_destinations d ON d.ledger_id=l.id WHERE l.funding_state='FUNDED'")
    assert val('SELECT count(*) FROM vault_v2_canonical_sources(NULL,false)')=='0' and val('SELECT vault_v2_uncredited_points()')=='0'; ok('credited awards leave the scan; zero batch again')
    # --- 6. Stale detection: award changes after proposal.
    lid2,s=award(960,users[1][0],users[1][1],40);sql(s)
    r2=json.loads(val(P([lid2])));sql(f"SELECT decide_program_backing('{r2['id']}',{SA},'sa@x.io','APPROVED','{r2['hash']}')")
    sql(f"UPDATE flow_points_ledger SET provenance_state='PENDING' WHERE id={lid2}")
    assert json.loads(val(f"SELECT confirm_program_backing('{r2['id']}',{SA},'sa@x.io','{r2['hash']}',{chain()})"))['outcome']=='STALE' and val(f"SELECT status FROM reward_program_backings WHERE id='{r2['id']}'")=='STALE'; ok('award changed after proposal -> STALE, nothing verified')
    fails(f"SELECT confirm_program_backing('{r2['id']}',{SA},'sa@x.io','{r2['hash']}',{chain()})",'backing record is STALE'); ok('stale backing cannot be replayed')
    # --- 7. Earn-time funded signup programs are not fenced.
    sid="'30000000-0000-0000-0000-000000000001'"
    sql(f"INSERT INTO flow_points_ledger(id,user_id,policy_version,reason,points,chain_id,wallet_address,program_id,provenance_state,activity_key) VALUES({sid},{users[0][0]},'FUNDED_SIGNUP_BONUS_V1','SIGNUP_BONUS_REFEREE',100,NULL,'{users[0][1]}','SIGNUP_BONUS','VERIFIED','signup:x');INSERT INTO reward_award_destinations(ledger_id,economic_award_id,destination,cutover_at) VALUES({sid},'signup:x','VAULT_V2',now());")
    assert json.loads(val(f"SELECT reserve_reward_budget(ARRAY[{sid}]::uuid[],'SIGNUP_BONUS','sys','signup')"))['outcome']=='CONFIRMED'; ok('signup bonus earn-time reservation unaffected by the fence')
    # legacy (pre-cutover) CORE_SWAP award still uses the unchanged legacy path
    ls=val(f"SELECT create_reward_funding_snapshot('CORE_SWAP',{arr([extra['legacy']])},{OP},'op@x.io','{{}}',NULL)")
    sql(f"UPDATE reward_funding_snapshots SET status='APPROVED',approved_by={SA},approved_by_email='sa@x.io' WHERE id='{ls}'")
    fails(f"SELECT confirm_vault_v2_funding_snapshot('{ls}',{SA},'sa@x.io','super_admin',(SELECT snapshot_hash FROM reward_funding_snapshots WHERE id='{ls}'),{chain()})",'mixes Vault V2 and legacy'); ok('legacy V1 award cannot be diverted into the Vault V2 lane')
    assert json.loads(val(f"SELECT confirm_reward_funding_snapshot('{ls}',{SA},'sa@x.io','super_admin',(SELECT snapshot_hash FROM reward_funding_snapshots WHERE id='{ls}'))"))['outcome']=='CONFIRMED'; ok('legacy V1 funding path unchanged')
    assert val("SELECT count(*) FROM vault_v2_canonical_sources(NULL,false)")=='0'; ok('legacy funded award never becomes a Vault V2 source')
    print(f'PASS {len(passed)}/{len(passed)} local database checks (disposable PostgreSQL only):');[print(' -',p) for p in passed]
finally:
    if started:run('pg_ctl','-D',data,'stop','-m','immediate')
    shutil.rmtree(base,ignore_errors=True)
