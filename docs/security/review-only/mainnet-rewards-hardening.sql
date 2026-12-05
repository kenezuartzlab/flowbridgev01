-- REVIEW ONLY. Not applied to Lovable Cloud. No historical rows are changed.
-- Apply through the reviewed migration workflow only after separate approval.
DO $$ DECLARE d text; BEGIN
 SELECT pg_get_functiondef('public.reward_v366_insert_guard()'::regprocedure) INTO d;
 IF position('AND day_key=NEW.day_key AND provenance_state' in d)=0 THEN RAISE EXCEPTION 'Unexpected daily cap definition'; END IF;
 d:=replace(d,'AND day_key=NEW.day_key AND provenance_state','AND chain_id=677 AND day_key=NEW.day_key AND provenance_state');
 EXECUTE d;
END $$;
CREATE OR REPLACE FUNCTION public.reject_unreviewed_reward_promotion() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF OLD.points<=0 AND NEW.points>0 AND (OLD.program_id='CORE_SWAP' OR NEW.program_id='CORE_SWAP' OR OLD.reason IN ('CORE_SWAP','CORE_SWAP_V2','PRICING_REVIEW','ANTI_ABUSE_REVIEW') OR NEW.reason IN ('CORE_SWAP','CORE_SWAP_V2')) THEN
  RAISE EXCEPTION 'Zero-point reviews cannot become economic awards by UPDATE; canonical audited accrual required';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.reject_unreviewed_reward_promotion() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reject_unreviewed_reward_promotion() TO service_role;
CREATE TRIGGER reject_unreviewed_reward_promotion BEFORE UPDATE ON public.flow_points_ledger FOR EACH ROW EXECUTE FUNCTION public.reject_unreviewed_reward_promotion();
-- Revalidate the same canonical activity predicate at every V2 source boundary.
DO $$ DECLARE fn text; d text; BEGIN
 FOREACH fn IN ARRAY ARRAY['vault_v2_source_rows_scan','vault_v2_source_summary','vault_v2_canonical_sources'] LOOP
  SELECT pg_get_functiondef(p.oid) INTO d FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=fn;
  IF d IS NULL OR position('v.status=''CONFIRMED'' AND v.source_chain_id=677' in d)=0 THEN RAISE EXCEPTION 'Unexpected V2 source definition %',fn; END IF;
  d:=replace(d,'v.status=''CONFIRMED'' AND v.source_chain_id=677','v.status=''CONFIRMED'' AND v.kind=''SWAP_EXECUTED'' AND v.evidence_source IN (''ROUTER_V3_RECEIPT'',''ROUTER_V4_SWAP_ACTIVITY'') AND v.amount_raw::numeric>0 AND v.source_chain_id=677');
  EXECUTE d;
 END LOOP;
END $$;
CREATE FUNCTION public.set_funded_reward_programs(p_actor uuid,p_wallet text,p_programs jsonb,p_expected_updated_at timestamptz) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c reward_auto_approval_config; actor_email text;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtext('reward_auto_approval'));
 SELECT p.email INTO actor_email FROM profiles p JOIN app_admins a ON lower(a.email)=lower(p.email) JOIN auth.users u ON u.id=p.id AND u.email_confirmed_at IS NOT NULL AND (u.banned_until IS NULL OR u.banned_until<now()) WHERE p.id=p_actor AND lower(p.wallet_address)=lower(p_wallet) AND a.role='super_admin' AND NOT coalesce(a.disabled,false);
 IF actor_email IS NULL THEN RAISE EXCEPTION 'verified bound super admin required'; END IF;
 SELECT * INTO c FROM reward_auto_approval_config WHERE id=1 FOR UPDATE;
 IF c.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'stale configuration review'; END IF;
 IF jsonb_typeof(p_programs) IS DISTINCT FROM 'array' OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(p_programs) x WHERE x NOT IN ('CORE_SWAP','SIGNUP_BONUS','REFERRAL_MILESTONE')) OR (SELECT count(*) FROM jsonb_array_elements_text(p_programs))<>(SELECT count(DISTINCT x) FROM jsonb_array_elements_text(p_programs) x) THEN RAISE EXCEPTION 'invalid program selection'; END IF;
 UPDATE reward_auto_approval_config SET enabled_programs=p_programs,updated_by=p_actor,updated_by_email=actor_email,updated_at=now() WHERE id=1;
 INSERT INTO admin_audit_events(actor_user_id,actor_email,actor_role,object_type,object_id,action,old_value,new_value) VALUES(p_actor,actor_email,'super_admin','reward_automation','auto-approval','ELIGIBLE_PROGRAMS_EXPLICITLY_APPROVED',to_jsonb(c),jsonb_build_object('enabledPrograms',p_programs,'fundingChanged',false,'signingAuthorized',false));
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.set_funded_reward_programs(uuid,text,jsonb,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.set_funded_reward_programs(uuid,text,jsonb,timestamptz) TO service_role;
