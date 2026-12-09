-- Verbatim read-only copies (pg_get_functiondef) of live funding functions on 2026-12-09, for disposable local tests only.
CREATE OR REPLACE FUNCTION public.confirm_reward_funding_snapshot(p_snapshot uuid, p_actor uuid, p_email text, p_role text, p_expected_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE s reward_funding_snapshots%ROWTYPE; r jsonb; labelled jsonb;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM public.app_admins WHERE email=lower(p_email) AND role='super_admin' AND NOT disabled) OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_actor AND lower(email)=lower(p_email)) THEN RAISE EXCEPTION 'Current super admin required'; END IF; IF p_role <> 'super_admin' THEN RAISE EXCEPTION 'super admin approval authority required'; END IF;
  SELECT * INTO s FROM reward_funding_snapshots WHERE id = p_snapshot FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'snapshot not found'; END IF;
  IF s.status = 'CONFIRMED' THEN RETURN jsonb_build_object('outcome','ALREADY_CONFIRMED','result',s.result); END IF;
  IF s.approved_by IS NULL OR s.approved_by=s.proposed_by OR lower(s.approved_by_email)=lower(s.proposed_by_email) OR NOT EXISTS(SELECT 1 FROM public.app_admins WHERE email=lower(s.approved_by_email) AND role='super_admin' AND NOT disabled) THEN RAISE EXCEPTION 'Independent current super admin approval required'; END IF; IF s.status <> 'APPROVED' THEN RAISE EXCEPTION 'snapshot is %', s.status; END IF;
  PERFORM 1 FROM public.flow_points_ledger WHERE id=ANY(s.ledger_ids) ORDER BY id FOR UPDATE; PERFORM 1 FROM public.profiles WHERE id IN (SELECT user_id FROM public.flow_points_ledger WHERE id=ANY(s.ledger_ids)) ORDER BY id FOR SHARE; IF EXISTS(SELECT 1 FROM public.flow_points_ledger WHERE id=ANY(s.ledger_ids) AND reason IN ('CORE_SWAP','CORE_SWAP_V2') AND provenance_state NOT IN ('VERIFIED','EXCEPTION_APPROVED')) THEN RAISE EXCEPTION 'Independent reward provenance required'; END IF; IF p_expected_hash IS DISTINCT FROM s.snapshot_hash THEN RAISE EXCEPTION 'snapshot hash mismatch'; END IF;
  IF reward_funding_hash(s.ledger_ids) <> s.snapshot_hash THEN
    UPDATE reward_funding_snapshots SET status='STALE', updated_at=now() WHERE id=s.id;
    INSERT INTO reward_ops_exceptions(kind, severity, dedupe_key, detail, corrective_action)
      VALUES ('STALE_FUNDING_SNAPSHOT','BLOCK','stale:'||s.id,'Reward records changed after the funding snapshot was created.','Create a new funding snapshot and approve it again.')
      ON CONFLICT (dedupe_key) DO NOTHING;
    RETURN jsonb_build_object('outcome','STALE');
  END IF;
  SELECT jsonb_agg(id) INTO labelled FROM flow_points_ledger WHERE id = ANY(s.ledger_ids) AND program_id IS NULL;
  r := reserve_reward_budget(s.ledger_ids, s.program_id, p_email, 'V36.10 funding snapshot '||s.id||' hash '||s.snapshot_hash);
  IF r->>'outcome' <> 'CONFIRMED' THEN RAISE EXCEPTION 'reservation failed: %', r; END IF;
  r := r || jsonb_build_object('programLabelAssignedFromNull', coalesce(labelled,'[]'::jsonb));
  UPDATE reward_funding_snapshots SET status='CONFIRMED', confirmed_by=p_actor, confirmed_by_email=p_email, confirmed_at=now(), result=r, updated_at=now() WHERE id=s.id;
  INSERT INTO admin_audit_events(actor_user_id, actor_email, actor_role, object_type, object_id, action, old_value, new_value, reason)
  VALUES (p_actor, p_email, p_role, 'reward_funding', s.id::text, 'CONFIRMED', jsonb_build_object('hash',s.snapshot_hash,'evidence',s.evidence), r, s.note);
  RETURN jsonb_build_object('outcome','CONFIRMED','result',r);
END $function$;

CREATE OR REPLACE FUNCTION public.create_reward_funding_snapshot(p_program text, p_ids uuid[], p_actor uuid, p_email text, p_evidence jsonb, p_note text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE n int; tot bigint; accts int; sid uuid;
BEGIN
  IF p_ids IS NULL OR array_length(p_ids,1) IS NULL THEN RAISE EXCEPTION 'ledger rows required'; END IF;
  SELECT count(*), sum(points), count(DISTINCT user_id) INTO n, tot, accts FROM flow_points_ledger
   WHERE id = ANY(p_ids) AND funding_state='UNFUNDED' AND reservation_id IS NULL AND points > 0
     AND (program_id IS NULL OR program_id = p_program);
  IF n <> array_length(p_ids,1) THEN RAISE EXCEPTION 'some rows are not fundable'; END IF;
  INSERT INTO reward_funding_snapshots(program_id, ledger_ids, total_points, row_count, account_count, snapshot_hash, evidence, proposed_by, proposed_by_email, note)
  VALUES (p_program, p_ids, tot, n, accts, reward_funding_hash(p_ids), coalesce(p_evidence,'{}'::jsonb), p_actor, p_email, p_note)
  RETURNING id INTO sid;
  INSERT INTO admin_audit_events(actor_user_id, actor_email, actor_role, object_type, object_id, action, new_value, reason)
  VALUES (p_actor, p_email, 'operator', 'reward_funding', sid::text, 'PROPOSED', jsonb_build_object('program',p_program,'points',tot,'rows',n,'accounts',accts), p_note);
  RETURN sid;
END $function$;

CREATE OR REPLACE FUNCTION public.reserve_reward_budget(p_ledger_ids uuid[], p_program text, p_actor_email text, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  b public.reward_budgets%ROWTYPE;
  l public.flow_points_ledger%ROWTYPE;
  need bigint := 0;
  lid uuid;
  rid uuid;
BEGIN
  IF p_ledger_ids IS NULL OR array_length(p_ledger_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'ledger rows required';
  END IF;
  IF coalesce(length(trim(p_reason)), 0) = 0 OR coalesce(length(trim(p_actor_email)), 0) = 0 THEN
    RAISE EXCEPTION 'actor and reason required';
  END IF;

  SELECT * INTO b FROM public.reward_budgets WHERE program_id = p_program FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown program'; END IF;
  IF b.status <> 'ACTIVE' THEN RAISE EXCEPTION 'program not active'; END IF;

  FOREACH lid IN ARRAY p_ledger_ids LOOP
    SELECT * INTO l FROM public.flow_points_ledger WHERE id = lid;
    IF NOT FOUND THEN RAISE EXCEPTION 'ledger row not found'; END IF;
    IF l.funding_state <> 'UNFUNDED' THEN RAISE EXCEPTION 'ledger row is not unfunded'; END IF;
    IF l.reservation_id IS NOT NULL THEN RAISE EXCEPTION 'ledger row already reserved'; END IF;
    IF l.program_id IS NOT NULL AND l.program_id <> p_program THEN
      RAISE EXCEPTION 'ledger row belongs to another program';
    END IF;
    IF l.points <= 0 THEN RAISE EXCEPTION 'ledger row has no points'; END IF;
    IF lower(coalesce(l.wallet_address, '')) !~ '^0x[0-9a-f]{40}$' THEN
      RAISE EXCEPTION 'ledger row has no bound wallet';
    END IF;
    need := need + l.points;
  END LOOP;

  IF b.total_points - b.reserved_points < need THEN
    RETURN jsonb_build_object('outcome', 'EXHAUSTED',
      'remaining', b.total_points - b.reserved_points, 'required', need);
  END IF;

  FOREACH lid IN ARRAY p_ledger_ids LOOP
    SELECT * INTO l FROM public.flow_points_ledger WHERE id = lid;
    INSERT INTO public.reward_reservations (program_id, ledger_id, user_id, wallet_address, points)
      VALUES (p_program, lid, l.user_id, l.wallet_address, l.points)
      RETURNING reservation_id INTO rid;
    UPDATE public.flow_points_ledger
      SET funding_state = 'FUNDED', program_id = p_program, reservation_id = rid
      WHERE id = lid AND funding_state = 'UNFUNDED' AND reservation_id IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'ledger row state changed'; END IF;
  END LOOP;

  UPDATE public.reward_budgets
    SET reserved_points = reserved_points + need, updated_at = now()
    WHERE program_id = p_program;
  INSERT INTO public.reward_budget_events (program_id, delta_points, actor_email, reason)
    VALUES (p_program, need, p_actor_email, p_reason);

  RETURN jsonb_build_object('outcome', 'CONFIRMED', 'reserved', need,
    'ledgerRows', array_length(p_ledger_ids, 1));
END;
$function$;

CREATE OR REPLACE FUNCTION public.reward_funding_hash(p_ids uuid[])
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$ SELECT encode(sha256(convert_to(coalesce(string_agg(jsonb_build_array(l.id,l.user_id,l.points,l.base_points,l.reason,l.policy_version,l.chain_id,l.tx_hash,l.source_log_index,l.verified_activity_id,l.verified_usd,l.wallet_address,l.day_key,l.program_id,l.funding_state,l.reservation_id,l.provenance_state,p.wallet_address)::text,',' ORDER BY l.id),''),'UTF8')),'hex') FROM public.flow_points_ledger l LEFT JOIN public.profiles p ON p.id=l.user_id WHERE l.id=ANY(p_ids) $function$;

CREATE OR REPLACE FUNCTION public.vault_v2_canonical_sources(p_ids uuid[], p_allocated boolean)
 RETURNS TABLE(id uuid, user_id uuid, economic_award_id text, wallet text, points integer, program_id text, destination text, created_at timestamp with time zone, policy_version text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ SELECT * FROM (
 SELECT l.id,l.user_id,d.economic_award_id,lower(l.wallet_address),l.points,l.program_id,d.destination,l.created_at,l.policy_version FROM flow_points_ledger l JOIN reward_award_destinations d ON d.ledger_id=l.id AND d.destination='VAULT_V2' JOIN profiles p ON p.id=l.user_id AND lower(p.wallet_address)=lower(l.wallet_address) JOIN auth.users u ON u.id=p.id AND u.email_confirmed_at IS NOT NULL AND (u.banned_until IS NULL OR u.banned_until<now()) JOIN reward_reservations r ON r.reservation_id=l.reservation_id AND r.ledger_id=l.id AND r.user_id=l.user_id AND r.points=l.points AND r.program_id=l.program_id AND lower(r.wallet_address)=lower(l.wallet_address) JOIN reward_budgets b ON b.program_id=l.program_id AND b.status='ACTIVE' AND b.funding_verified AND b.reserved_points<=b.total_points JOIN reward_vault_v2_config c ON c.id AND c.cutover_accepted AND l.created_at>c.cutover_at
 WHERE (p_ids IS NULL OR l.id=ANY(p_ids)) AND l.points>0 AND l.funding_state='FUNDED' AND lower(l.wallet_address) ~ '^0x[0-9a-f]{40}$' AND lower(l.wallet_address)<>'0x0000000000000000000000000000000000000000' 
 AND ((l.program_id='CORE_SWAP' AND l.policy_version='FLOW_POINTS_V2' AND l.chain_id=677 AND l.provenance_state='VERIFIED' AND l.verified_usd>=5 AND l.points<=floor(l.verified_usd) AND l.points<=1000 AND EXISTS(SELECT 1 FROM verified_activities v WHERE v.activity_id=l.verified_activity_id AND v.status='CONFIRMED' AND v.source_chain_id=677 AND lower(v.source_tx_hash)=lower(l.tx_hash) AND v.source_log_index=l.source_log_index AND lower(v.user_wallet)=lower(l.wallet_address))) OR (l.program_id='SIGNUP_BONUS' AND l.policy_version='FUNDED_SIGNUP_BONUS_V1' AND l.points=100 AND (l.chain_id IS NULL OR l.chain_id=677) AND l.reason IN ('SIGNUP_BONUS_REFEREE','REFERRAL_SIGNUP_BONUS') AND EXISTS(SELECT 1 FROM flow_points_ledger q JOIN profiles qp ON qp.id=q.user_id JOIN auth.users qu ON qu.id=q.user_id AND qu.email_confirmed_at IS NOT NULL AND (qu.banned_until IS NULL OR qu.banned_until<now()) WHERE q.reason='SIGNUP_BONUS_REFEREE' AND q.policy_version='FUNDED_SIGNUP_BONUS_V1' AND q.points=100 AND qp.created_at>='2026-10-04T01:00:00Z' AND lower(qp.wallet_address)=lower(q.wallet_address) AND q.user_id=CASE WHEN l.reason='SIGNUP_BONUS_REFEREE' THEN l.user_id ELSE (l.metadata->>'refereeId')::uuid END AND l.activity_key=CASE WHEN l.reason='SIGNUP_BONUS_REFEREE' THEN 'signup:'||q.user_id::text ELSE 'signup-ref:'||q.user_id::text END AND (SELECT count(*) FROM flow_points_ledger z WHERE z.reason='SIGNUP_BONUS_REFEREE' AND lower(z.wallet_address)=lower(q.wallet_address))=1)))

 UNION ALL SELECT i.ledger_id,i.user_id,i.economic_id,i.wallet,i.points,i.source,'VAULT_V2',s.confirmed_at,s.policy FROM legacy_carryover_items i JOIN legacy_carryover_snapshots s ON s.id=i.snapshot_id AND s.status='CONFIRMED' JOIN legacy_carryover_budgets b ON b.snapshot_id=s.id AND b.verified_points=s.verified_points AND b.goodwill_points=s.goodwill_points JOIN reward_award_destinations d ON d.ledger_id=i.ledger_id AND d.economic_award_id=i.economic_id AND d.destination='VAULT_V2' JOIN profiles p ON p.id=i.user_id AND lower(p.wallet_address)=i.wallet JOIN auth.users u ON u.id=p.id AND u.email_confirmed_at IS NOT NULL AND (u.banned_until IS NULL OR u.banned_until<now()) JOIN flow_points_ledger l ON l.id=i.ledger_id AND l.user_id=i.user_id AND l.points>=i.points WHERE (p_ids IS NULL OR i.ledger_id=ANY(p_ids)) AND (SELECT count(*) FROM profiles q WHERE lower(q.wallet_address)=i.wallet)=1
 ) z WHERE p_allocated OR NOT EXISTS(SELECT 1 FROM reward_economic_award_allocations a WHERE a.ledger_id=z.id OR a.economic_award_id=z.economic_award_id) $function$;
