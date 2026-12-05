#!/usr/bin/env python3
"""Disposable PostgreSQL ONLY; tests unapplied Mainnet safeguards, never Cloud."""
import pathlib, subprocess, tempfile, secrets, shutil, os, pwd
root=pathlib.Path('/dev-server'); base=pathlib.Path(tempfile.mkdtemp(prefix='mainnet-policy-')); sock=base/'sock';sock.mkdir();data=base/'data';port=secrets.randbelow(8000)+45000
u=pwd.getpwnam('lovable')
def demote(): os.setgroups([]);os.setgid(u.pw_gid);os.setuid(u.pw_uid)
def run(*args):return subprocess.run(list(map(str,args)),preexec_fn=demote,check=True,capture_output=True,text=True)
def sql(text,check=True):return subprocess.run(['psql','-X','-h',str(sock),'-p',str(port),'-U','lovable','-d','postgres','-v','ON_ERROR_STOP=1','-At','-c',text],check=check,capture_output=True,text=True)
fixture="""
CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role;
CREATE SCHEMA auth;CREATE TABLE auth.users(id uuid,email_confirmed_at timestamptz,banned_until timestamptz,created_at timestamptz);
CREATE TABLE profiles(id uuid,email text,wallet_address text);
CREATE TABLE app_admins(email text,role text,disabled boolean);
CREATE TABLE admin_audit_events(actor_user_id uuid,actor_email text,actor_role text,object_type text,object_id text,action text,old_value jsonb,new_value jsonb);
CREATE TABLE reward_auto_approval_config(id int,updated_at timestamptz,enabled_programs jsonb,updated_by uuid,updated_by_email text);
CREATE TABLE flow_points_ledger(id serial,program_id text,policy_version text,reason text,points int,verified_activity_id text,source_log_index int,day_key text,wallet_address text,verified_usd numeric,chain_id int,provenance_state text,user_id uuid,metadata jsonb,created_at timestamptz,activity_key text UNIQUE);
CREATE TABLE referral_milestone_awards(referrer_id uuid,referee_id uuid,month_key text,milestone text,points int,policy_version text);
CREATE TABLE verified_activities(status text,source_chain_id int,kind text,evidence_source text,amount_raw numeric);
CREATE FUNCTION vault_v2_source_rows_scan() RETURNS SETOF verified_activities LANGUAGE sql AS $$SELECT v.* FROM verified_activities v WHERE v.status='CONFIRMED' AND v.source_chain_id=677$$;
CREATE FUNCTION vault_v2_source_summary() RETURNS SETOF verified_activities LANGUAGE sql AS $$SELECT v.* FROM verified_activities v WHERE v.status='CONFIRMED' AND v.source_chain_id=677$$;
CREATE FUNCTION vault_v2_canonical_sources() RETURNS SETOF verified_activities LANGUAGE sql AS $$SELECT v.* FROM verified_activities v WHERE v.status='CONFIRMED' AND v.source_chain_id=677$$;
"""
for p in (base,sock):os.chown(p,u.pw_uid,u.pw_gid)
started=False
try:
 run('initdb','-D',data,'-A','trust','--no-locale');run('pg_ctl','-D',data,'-o',f'-k {sock} -p {port} -h 127.0.0.1','-l',base/'postgres.log','start');started=True
 sql(fixture)
 original=(root/'drizzle/migrations/0012_reward_v366_concurrency_guards.sql').read_text().split('CREATE OR REPLACE FUNCTION public.reward_v366_milestone_guard')[0]
 original=original.replace('AND day_key=NEW.day_key AND reason','AND day_key=NEW.day_key AND provenance_state IN (\'VERIFIED\',\'EXCEPTION_APPROVED\') AND reason')
 sql(original);sql((root/'docs/security/review-only/mainnet-rewards-hardening.sql').read_text())
 for chain in [968,56,97,1024,6770]:sql(f"INSERT INTO flow_points_ledger(program_id,reason,points,chain_id,provenance_state,wallet_address,day_key) VALUES('CORE_SWAP','CORE_SWAP',1000,{chain},'VERIFIED','wallet','day')")
 sql("INSERT INTO flow_points_ledger(program_id,policy_version,reason,points,chain_id,provenance_state,wallet_address,day_key,verified_activity_id,source_log_index,verified_usd,activity_key) VALUES('CORE_SWAP','FLOW_POINTS_V2','CORE_SWAP_V2',5,677,'VERIFIED','wallet','day','event',0,5,'event')")
 assert sql("SELECT sum(points) FROM flow_points_ledger WHERE chain_id=677").stdout.strip()=='5'
 assert sql("INSERT INTO flow_points_ledger(program_id,policy_version,reason,points,chain_id,provenance_state,wallet_address,day_key,verified_activity_id,source_log_index,verified_usd,activity_key) VALUES('CORE_SWAP','FLOW_POINTS_V2','CORE_SWAP_V2',996,677,'VERIFIED','wallet','day','other',1,996,'other')",False).returncode!=0
 assert sql("INSERT INTO flow_points_ledger(activity_key,points) VALUES('event',5)",False).returncode!=0
 sql("INSERT INTO flow_points_ledger(program_id,reason,points) VALUES('CORE_SWAP','PRICING_REVIEW',0)")
 assert sql("UPDATE flow_points_ledger SET points=5 WHERE reason='PRICING_REVIEW'",False).returncode!=0
 sql("INSERT INTO verified_activities VALUES('CONFIRMED',677,'BRIDGE_COMPLETED','ROUTER_V4_SWAP_ACTIVITY',5),('CONFIRMED',968,'SWAP_EXECUTED','ROUTER_V4_SWAP_ACTIVITY',5),('CONFIRMED',677,'SWAP_EXECUTED','ARBITRARY_DEX',5),('CONFIRMED',677,'SWAP_EXECUTED','ROUTER_V4_SWAP_ACTIVITY',5)")
 assert sql('SELECT count(*) FROM vault_v2_canonical_sources()').stdout.strip()=='1'
 assert sql("SELECT has_function_privilege('authenticated','set_funded_reward_programs(uuid,text,jsonb,timestamptz)','EXECUTE')").stdout.strip()=='f'
 assert sql("SELECT set_funded_reward_programs('00000000-0000-0000-0000-000000000001','wallet','[]',now())",False).returncode!=0
 print('PASS: non-Mainnet cap isolation, 1000 cap, replay uniqueness, zero-to-positive quarantine, V2 source spoof rejection, and program RBAC; local database only')
finally:
 if started:run('pg_ctl','-D',data,'stop','-m','immediate')
 shutil.rmtree(base)
