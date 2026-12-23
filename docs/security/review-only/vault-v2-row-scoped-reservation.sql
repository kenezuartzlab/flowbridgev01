-- APPLIED 2026-12-23 as drizzle/migrations/0078_vault_v2_row_scoped_reservation.sql (function body identical). Kept for review history.
-- Vault V2 reservation: row-scoped entitlement gate (2026-12-23).
--
-- Only change versus the live function: the per-award reconciliation check no longer requires the account-wide
-- classification to be MATCH / EXPLAINED_DIFFERENCE. It still requires, per award, that the server-side ledger
-- replay lists that exact award id as individually verified and that the bound wallet matches. Every other gate
-- (canonical sources, funding, identity, hash, caps, backing, V1/V2 fence, 100 wallets, locks) is byte-identical.
-- The audit event additionally records aggregate counts (no account or wallet identifiers).
-- No data is read or changed by installing this function.
CREATE OR REPLACE FUNCTION public.reserve_vault_v2_new_awards(p_batch text, p_ids uuid[], p_hash text, p_wallets text[], p_amounts text[], p_total numeric, p_evidence text, p_reconciliation jsonb, p_free numeric, p_observed timestamp with time zone, p_block bigint, p_block_hash text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE c reward_vault_v2_config; existing reward_vault_v2_batches; s record; wallets text[]; amounts text[]; total numeric; pending numeric; daily numeric;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtext('reward-destination-fence'));
 SELECT * INTO c FROM reward_vault_v2_config WHERE id FOR UPDATE;
 IF c IS NULL OR NOT c.financial_enabled OR NOT c.cutover_accepted OR NOT c.deployment_verified OR c.authorized_by IS NULL OR c.cutover_at IS NULL OR coalesce(c.code_hash,'') !~ '^0x[0-9a-f]{64}$' OR coalesce(c.contract_address,'') !~ '^0x[0-9a-f]{40}$' OR coalesce(c.publisher,'') !~ '^0x[0-9a-f]{40}$' OR c.batch_cap_wei<=0 OR c.daily_cap_wei<c.batch_cap_wei THEN RAISE EXCEPTION 'VAULT_V2_DISABLED_OR_UNAUTHORIZED'; END IF;
 SELECT * INTO existing FROM reward_vault_v2_batches WHERE batch_id=p_batch;
 IF FOUND THEN IF existing.source_ids=p_ids AND existing.snapshot_hash=p_hash AND existing.wallets=p_wallets AND existing.amounts_wei=p_amounts AND existing.total_wei=p_total THEN RETURN existing.batch_id; ELSE RAISE EXCEPTION 'immutable batch mismatch'; END IF; END IF;
 IF p_batch !~ '^0x[0-9a-f]{64}$' OR coalesce(cardinality(p_ids),0) NOT BETWEEN 1 AND 1000 OR cardinality(p_ids)<>(SELECT count(DISTINCT x) FROM unnest(p_ids) x) OR p_evidence IS DISTINCT FROM reward_payout_evidence_hash() OR p_hash IS DISTINCT FROM vault_v2_source_hash(p_ids) THEN RAISE EXCEPTION 'stale or malformed source snapshot'; END IF;
 IF p_observed IS NULL OR p_observed<now()-interval '30 seconds' OR p_observed>now()+interval '5 seconds' OR p_block IS NULL OR coalesce(p_block_hash,'') !~ '^0x[0-9a-f]{64}$' OR p_free IS NULL OR p_free<0 THEN RAISE EXCEPTION 'fresh canonical backing required'; END IF;
 PERFORM 1 FROM profiles WHERE id IN(SELECT user_id FROM flow_points_ledger WHERE id=ANY(p_ids)) ORDER BY id FOR SHARE;
 PERFORM 1 FROM reward_budgets ORDER BY program_id FOR SHARE;
 PERFORM 1 FROM auth.users WHERE id IN(SELECT user_id FROM flow_points_ledger WHERE id=ANY(p_ids)) ORDER BY id FOR SHARE;
 PERFORM 1 FROM reward_reservations WHERE ledger_id=ANY(p_ids) ORDER BY ledger_id FOR SHARE;
 PERFORM 1 FROM verified_activities WHERE activity_id IN(SELECT verified_activity_id FROM flow_points_ledger WHERE id=ANY(p_ids)) ORDER BY activity_id FOR SHARE;
 PERFORM 1 FROM flow_points_ledger WHERE id=ANY(p_ids) ORDER BY id FOR UPDATE;
 IF p_evidence IS DISTINCT FROM reward_payout_evidence_hash() OR p_hash IS DISTINCT FROM vault_v2_source_hash(p_ids) THEN RAISE EXCEPTION 'evidence changed while acquiring locks'; END IF;
 IF (SELECT count(*) FROM vault_v2_source_rows_scan(NULL,p_ids,1000))<>cardinality(p_ids) THEN RAISE EXCEPTION 'award funding provenance identity or destination invalid'; END IF;
 FOR s IN SELECT * FROM vault_v2_canonical_sources(p_ids,false) WHERE program_id NOT IN ('LEGACY_VERIFIED','OWNER_GOODWILL') LOOP
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_reconciliation) r WHERE r->>'userId'=s.user_id::text AND coalesce(r->>'classification','')<>'' AND r->'eligibleRowIds' ? s.id::text AND lower(r->>'wallet')=lower(s.wallet)) THEN RAISE EXCEPTION 'canonical account reconciliation missing'; END IF;
 END LOOP;
 SELECT array_agg(w ORDER BY w),array_agg(a::text ORDER BY w),sum(a) INTO wallets,amounts,total FROM (SELECT wallet w,sum(points)::numeric*1e18 a FROM vault_v2_canonical_sources(p_ids,false) GROUP BY wallet) x;
 IF wallets IS DISTINCT FROM p_wallets OR amounts IS DISTINCT FROM p_amounts OR total IS DISTINCT FROM p_total OR cardinality(wallets)>100 THEN RAISE EXCEPTION 'exact wallet allocation mismatch'; END IF;
 SELECT coalesce(sum(total_wei),0) INTO pending FROM reward_vault_v2_batches WHERE state<>'CREDITED';
 SELECT coalesce(sum(total_wei),0) INTO daily FROM reward_vault_v2_batches WHERE created_at>=date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
 IF total>c.batch_cap_wei OR total+daily>c.daily_cap_wei OR total+pending>p_free THEN RAISE EXCEPTION 'insufficient backing or authorized cap'; END IF;
 INSERT INTO reward_vault_v2_batches(batch_id,snapshot_hash,contract_address,publisher,source_ids,wallets,amounts_wei,total_wei) VALUES(p_batch,p_hash,c.contract_address,c.publisher,p_ids,wallets,amounts,total);
 INSERT INTO reward_economic_award_allocations(ledger_id,economic_award_id,user_id,wallet,program_id,points,destination,vault_batch_id) SELECT id,economic_award_id,user_id,wallet,program_id,points,'VAULT_V2',p_batch FROM vault_v2_canonical_sources(p_ids,false);
 INSERT INTO admin_audit_events(actor_role,object_type,object_id,action,new_value) VALUES('system','reward_vault_v2',p_batch,'NEW_AWARDS_RESERVED',jsonb_build_object('sourceHash',p_hash,'sourceCount',cardinality(p_ids),'totalWei',total::text,'block',p_block,'blockHash',p_block_hash,'rowScope',jsonb_build_object('gate','ROW_SCOPED_V1','accounts',(SELECT count(DISTINCT user_id) FROM reward_economic_award_allocations WHERE vault_batch_id=p_batch),'accountsWithHistoryDiscrepancy',(SELECT count(DISTINCT r->>'userId') FROM jsonb_array_elements(p_reconciliation) r WHERE r->>'classification' NOT IN ('MATCH','EXPLAINED_DIFFERENCE') AND EXISTS(SELECT 1 FROM reward_economic_award_allocations a WHERE a.vault_batch_id=p_batch AND a.user_id::text=r->>'userId')))));
 RETURN p_batch;
END $function$;
REVOKE ALL ON FUNCTION public.reserve_vault_v2_new_awards(text,uuid[],text,text[],text[],numeric,text,jsonb,numeric,timestamptz,bigint,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_vault_v2_new_awards(text,uuid[],text,text[],text[],numeric,text,jsonb,numeric,timestamptz,bigint,text) TO service_role;
