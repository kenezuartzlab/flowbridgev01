-- RELEASE COPY (owner-authorized 2026-12-14). Program-specific Vault V2 backing verification (CORE_SWAP).
-- Applied as one versioned migration. Differs from core-swap-vault-v2-backing.sql only in this header and in the confirmed, non-banned account requirement of vault_v2_backing_eligible_ids (parity with vault_v2_canonical_sources).
-- Adds: service-only backing records, propose -> independent approve -> chain-revalidated confirm,
-- a Vault V2 funding-confirmation wrapper, and a reservation fence. Existing functions are not redefined.
-- Never moves tokens, never signs, never changes program ceilings or the V1 distributor budget.

CREATE TABLE public.reward_program_backings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id text NOT NULL REFERENCES public.reward_budgets(program_id),
  destination text NOT NULL DEFAULT 'VAULT_V2' CHECK (destination = 'VAULT_V2'),
  chain_id integer NOT NULL DEFAULT 677 CHECK (chain_id = 677),
  ledger_ids uuid[] NOT NULL,
  authorized_points bigint NOT NULL CHECK (authorized_points > 0),
  row_count integer NOT NULL CHECK (row_count > 0),
  wallet_count integer NOT NULL CHECK (wallet_count > 0),
  contract_address text NOT NULL,
  code_hash text NOT NULL,
  backing_hash text NOT NULL,
  status text NOT NULL DEFAULT 'PROPOSED' CHECK (status IN ('PROPOSED','APPROVED','CONFIRMED','REJECTED','STALE')),
  prior_reserved_points bigint NOT NULL,
  program_ceiling_points bigint NOT NULL,
  prior_funding_verified boolean NOT NULL,
  proposed_by uuid NOT NULL,
  proposed_by_email text NOT NULL,
  proposed_chain jsonb NOT NULL,
  approved_by uuid,
  approved_by_email text,
  approved_at timestamptz,
  confirmed_by uuid,
  confirmed_by_email text,
  confirmed_at timestamptz,
  confirmed_chain jsonb,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.reward_program_backings TO service_role;
REVOKE ALL ON public.reward_program_backings FROM anon, authenticated;
ALTER TABLE public.reward_program_backings ENABLE ROW LEVEL SECURITY;
-- No policies: service-only. Ops reads go through the admin-gated server.
CREATE UNIQUE INDEX reward_program_backings_one_open ON public.reward_program_backings (program_id, destination) WHERE status IN ('PROPOSED','APPROVED');
CREATE INDEX reward_program_backings_program_status ON public.reward_program_backings (program_id, status);

CREATE FUNCTION public.guard_reward_program_backing() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'backing records are immutable'; END IF;
  IF OLD.status IN ('CONFIRMED','REJECTED','STALE') THEN RAISE EXCEPTION 'backing record is final'; END IF;
  IF (NEW.id, NEW.program_id, NEW.destination, NEW.chain_id, NEW.ledger_ids, NEW.authorized_points, NEW.row_count, NEW.wallet_count, NEW.contract_address, NEW.code_hash, NEW.backing_hash, NEW.prior_reserved_points, NEW.program_ceiling_points, NEW.prior_funding_verified, NEW.proposed_by, NEW.proposed_by_email, NEW.proposed_chain, NEW.created_at)
     IS DISTINCT FROM (OLD.id, OLD.program_id, OLD.destination, OLD.chain_id, OLD.ledger_ids, OLD.authorized_points, OLD.row_count, OLD.wallet_count, OLD.contract_address, OLD.code_hash, OLD.backing_hash, OLD.prior_reserved_points, OLD.program_ceiling_points, OLD.prior_funding_verified, OLD.proposed_by, OLD.proposed_by_email, OLD.proposed_chain, OLD.created_at)
  THEN RAISE EXCEPTION 'backing terms are immutable'; END IF;
  IF NOT ((OLD.status = 'PROPOSED' AND NEW.status IN ('APPROVED','REJECTED','STALE')) OR (OLD.status = 'APPROVED' AND NEW.status IN ('CONFIRMED','REJECTED','STALE'))) THEN RAISE EXCEPTION 'invalid backing transition'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_reward_program_backing BEFORE UPDATE OR DELETE ON public.reward_program_backings FOR EACH ROW EXECUTE FUNCTION public.guard_reward_program_backing();

-- Exactly the awards the Vault V2 canonical scan will later accept, but still unfunded and unallocated.
CREATE FUNCTION public.vault_v2_backing_eligible_ids(p_program text, p_ids uuid[]) RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT l.id FROM flow_points_ledger l
   JOIN reward_award_destinations d ON d.ledger_id = l.id AND d.destination = 'VAULT_V2'
   JOIN profiles p ON p.id = l.user_id AND lower(p.wallet_address) = lower(l.wallet_address)
   JOIN auth.users u ON u.id = p.id AND u.email_confirmed_at IS NOT NULL AND (u.banned_until IS NULL OR u.banned_until < now())
   JOIN reward_vault_v2_config c ON c.id AND c.cutover_accepted AND l.created_at > c.cutover_at
  WHERE l.id = ANY(p_ids) AND p_program = 'CORE_SWAP' AND l.reason IN ('CORE_SWAP','CORE_SWAP_V2')
    AND (l.program_id IS NULL OR l.program_id = p_program) AND l.policy_version = 'FLOW_POINTS_V2'
    AND l.chain_id = 677 AND l.provenance_state = 'VERIFIED' AND l.funding_state = 'UNFUNDED' AND l.reservation_id IS NULL
    AND l.points > 0 AND l.points <= 1000 AND l.verified_usd >= 5 AND l.points <= floor(l.verified_usd)
    AND lower(l.wallet_address) ~ '^0x[0-9a-f]{40}$' AND lower(l.wallet_address) <> '0x0000000000000000000000000000000000000000'
    AND EXISTS (SELECT 1 FROM verified_activities v WHERE v.activity_id = l.verified_activity_id AND v.status = 'CONFIRMED' AND v.source_chain_id = 677 AND lower(v.source_tx_hash) = lower(l.tx_hash) AND v.source_log_index = l.source_log_index AND lower(v.user_wallet) = lower(l.wallet_address))
    AND NOT EXISTS (SELECT 1 FROM reward_economic_award_allocations a WHERE a.ledger_id = l.id OR a.economic_award_id = d.economic_award_id)
$$;

-- Funded Vault V2 awards whose credit is not yet receipt-confirmed: they already encumber the vault's free FLOW.
CREATE FUNCTION public.vault_v2_uncredited_points() RETURNS bigint LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce(sum(l.points), 0)::bigint FROM flow_points_ledger l
   JOIN reward_award_destinations d ON d.ledger_id = l.id AND d.destination = 'VAULT_V2'
  WHERE l.funding_state = 'FUNDED' AND l.points > 0
    AND NOT EXISTS (SELECT 1 FROM reward_economic_award_allocations a JOIN reward_vault_v2_batches b ON b.batch_id = a.vault_batch_id AND b.state = 'CREDITED' WHERE a.ledger_id = l.id)
$$;

-- Awards pinned by a confirmed backing that are still unfunded: backing already promised to them.
CREATE FUNCTION public.vault_v2_pinned_unfunded_points(p_exclude uuid DEFAULT NULL) RETURNS bigint LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce(sum(l.points), 0)::bigint FROM reward_program_backings k JOIN flow_points_ledger l ON l.id = ANY(k.ledger_ids)
  WHERE k.status = 'CONFIRMED' AND (p_exclude IS NULL OR k.id <> p_exclude) AND l.funding_state = 'UNFUNDED'
$$;

CREATE FUNCTION public.vault_v2_backing_hash(p_program text, p_points bigint, p_contract text, p_code_hash text, p_ids uuid[]) RETURNS text LANGUAGE sql STABLE SET search_path TO 'public' AS $$
  SELECT encode(sha256(convert_to(jsonb_build_array('VAULT_V2', 677, p_program, p_points, lower(p_contract), lower(p_code_hash), (SELECT jsonb_agg(x ORDER BY x) FROM unnest(p_ids) x), reward_funding_hash(p_ids))::text, 'UTF8')), 'hex')
$$;

-- The server supplies one fresh read of the live vault; the database pins it to the registered identity.
CREATE FUNCTION public.vault_v2_backing_chain_check(p_chain jsonb, p_required_points numeric) RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE c reward_vault_v2_config%ROWTYPE; at timestamptz;
BEGIN
  SELECT * INTO c FROM reward_vault_v2_config WHERE id = true;
  IF NOT FOUND OR NOT (c.financial_enabled AND c.deployment_verified AND c.cutover_accepted) OR c.cutover_at IS NULL OR c.chain_id <> 677 OR c.contract_address IS NULL OR c.code_hash IS NULL THEN RAISE EXCEPTION 'Vault V2 is not verified and enabled'; END IF;
  IF p_chain IS NULL OR jsonb_typeof(p_chain) <> 'object' THEN RAISE EXCEPTION 'live Vault V2 read required'; END IF;
  IF (p_chain->>'chainId') IS DISTINCT FROM '677' THEN RAISE EXCEPTION 'BOT Mainnet 677 required'; END IF;
  IF lower(p_chain->>'contract') IS DISTINCT FROM lower(c.contract_address) OR lower(p_chain->>'codeHash') IS DISTINCT FROM lower(c.code_hash) THEN RAISE EXCEPTION 'Vault V2 code identity mismatch'; END IF;
  IF (p_chain->>'paused') IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Vault V2 is paused or unreadable'; END IF;
  IF coalesce(p_chain->>'blockHash', '') !~ '^0x[0-9a-f]{64}$' OR coalesce(p_chain->>'blockNumber', '') !~ '^[1-9][0-9]{0,18}$' THEN RAISE EXCEPTION 'canonical block evidence required'; END IF;
  IF coalesce(p_chain->>'freeWei', '') !~ '^[0-9]{1,60}$' OR coalesce(p_chain->>'liabilitiesWei', '') !~ '^[0-9]{1,60}$' THEN RAISE EXCEPTION 'Vault V2 backing unreadable'; END IF;
  IF coalesce(p_chain->>'readAt', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+Z$' THEN RAISE EXCEPTION 'live read time required'; END IF;
  at := (p_chain->>'readAt')::timestamptz;
  IF at < now() - interval '3 minutes' OR at > now() + interval '30 seconds' THEN RAISE EXCEPTION 'live Vault V2 read is stale'; END IF;
  IF (p_chain->>'freeWei')::numeric < p_required_points * 1000000000000000000 THEN RAISE EXCEPTION 'insufficient unencumbered Vault V2 backing: % FLOW required', p_required_points; END IF;
END $$;

CREATE FUNCTION public.propose_program_backing(p_program text, p_ids uuid[], p_actor uuid, p_email text, p_chain jsonb, p_note text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE b reward_budgets%ROWTYPE; c reward_vault_v2_config%ROWTYPE; n int; tot bigint; wallets int; pinned bigint; h text; bid uuid; arole text;
BEGIN
  SELECT role INTO arole FROM app_admins WHERE email = lower(p_email) AND NOT disabled;
  IF arole IS NULL OR NOT EXISTS (SELECT 1 FROM profiles WHERE id = p_actor AND lower(email) = lower(p_email)) THEN RAISE EXCEPTION 'Current admin required'; END IF;
  IF p_program IS DISTINCT FROM 'CORE_SWAP' THEN RAISE EXCEPTION 'program does not use Vault V2 backing verification'; END IF;
  IF p_ids IS NULL OR cardinality(p_ids) = 0 OR cardinality(p_ids) > 2000 OR cardinality(p_ids) <> (SELECT count(DISTINCT x) FROM unnest(p_ids) x) THEN RAISE EXCEPTION 'exact distinct award set required (1-2000)'; END IF;
  SELECT * INTO b FROM reward_budgets WHERE program_id = p_program FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown program'; END IF;
  IF b.status <> 'ACTIVE' THEN RAISE EXCEPTION 'program not active'; END IF;
  PERFORM 1 FROM flow_points_ledger WHERE id = ANY(p_ids) ORDER BY id FOR UPDATE;
  SELECT count(*), coalesce(sum(l.points), 0), count(DISTINCT lower(l.wallet_address)) INTO n, tot, wallets FROM flow_points_ledger l WHERE l.id IN (SELECT vault_v2_backing_eligible_ids(p_program, p_ids));
  IF n <> cardinality(p_ids) THEN RAISE EXCEPTION 'some awards are not verified unfunded Mainnet Vault V2 awards'; END IF;
  IF EXISTS (SELECT 1 FROM reward_program_backings k WHERE k.status IN ('PROPOSED','APPROVED','CONFIRMED') AND k.ledger_ids && p_ids) THEN RAISE EXCEPTION 'awards already covered by another backing record'; END IF;
  pinned := vault_v2_pinned_unfunded_points();
  IF tot > b.total_points - b.reserved_points - pinned THEN RAISE EXCEPTION 'exceeds program ceiling'; END IF;
  PERFORM vault_v2_backing_chain_check(p_chain, vault_v2_uncredited_points() + pinned + tot);
  SELECT * INTO c FROM reward_vault_v2_config WHERE id = true;
  h := vault_v2_backing_hash(p_program, tot, c.contract_address, c.code_hash, p_ids);
  INSERT INTO reward_program_backings (program_id, ledger_ids, authorized_points, row_count, wallet_count, contract_address, code_hash, backing_hash, prior_reserved_points, program_ceiling_points, prior_funding_verified, proposed_by, proposed_by_email, proposed_chain, note)
  VALUES (p_program, p_ids, tot, n, wallets, lower(c.contract_address), lower(c.code_hash), h, b.reserved_points, b.total_points, b.funding_verified, p_actor, lower(p_email), p_chain, p_note)
  RETURNING id INTO bid;
  INSERT INTO admin_audit_events (actor_user_id, actor_email, actor_role, object_type, object_id, action, new_value, reason)
  VALUES (p_actor, lower(p_email), arole, 'reward_backing', bid::text, 'PROPOSED', jsonb_build_object('program', p_program, 'destination', 'VAULT_V2', 'points', tot, 'rows', n, 'wallets', wallets, 'hash', h, 'block', p_chain->>'blockNumber'), p_note);
  RETURN jsonb_build_object('outcome', 'PROPOSED', 'id', bid, 'hash', h, 'points', tot, 'rows', n, 'wallets', wallets);
END $$;

CREATE FUNCTION public.decide_program_backing(p_id uuid, p_actor uuid, p_email text, p_decision text, p_expected_hash text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE k reward_program_backings%ROWTYPE;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM app_admins WHERE email = lower(p_email) AND role = 'super_admin' AND NOT disabled) OR NOT EXISTS (SELECT 1 FROM profiles WHERE id = p_actor AND lower(email) = lower(p_email)) THEN RAISE EXCEPTION 'Current super admin required'; END IF;
  IF p_decision NOT IN ('APPROVED','REJECTED') THEN RAISE EXCEPTION 'invalid decision'; END IF;
  SELECT * INTO k FROM reward_program_backings WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'backing record not found'; END IF;
  IF k.status <> 'PROPOSED' THEN RAISE EXCEPTION 'backing record is %', k.status; END IF;
  IF k.proposed_by = p_actor OR lower(k.proposed_by_email) = lower(p_email) THEN RAISE EXCEPTION 'The proposer cannot decide their own backing proposal'; END IF;
  IF p_expected_hash IS DISTINCT FROM k.backing_hash THEN RAISE EXCEPTION 'backing hash mismatch'; END IF;
  UPDATE reward_program_backings SET status = p_decision, approved_by = p_actor, approved_by_email = lower(p_email), approved_at = now(), updated_at = now() WHERE id = p_id;
  INSERT INTO admin_audit_events (actor_user_id, actor_email, actor_role, object_type, object_id, action, new_value)
  VALUES (p_actor, lower(p_email), 'super_admin', 'reward_backing', p_id::text, p_decision, jsonb_build_object('hash', k.backing_hash, 'points', k.authorized_points));
  RETURN jsonb_build_object('outcome', p_decision);
END $$;

CREATE FUNCTION public.confirm_program_backing(p_id uuid, p_actor uuid, p_email text, p_expected_hash text, p_chain jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE k reward_program_backings%ROWTYPE; b reward_budgets%ROWTYPE; n int; pinned bigint; stale text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM app_admins WHERE email = lower(p_email) AND role = 'super_admin' AND NOT disabled) OR NOT EXISTS (SELECT 1 FROM profiles WHERE id = p_actor AND lower(email) = lower(p_email)) THEN RAISE EXCEPTION 'Current super admin required'; END IF;
  SELECT program_id INTO stale FROM reward_program_backings WHERE id = p_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'backing record not found'; END IF;
  SELECT * INTO b FROM reward_budgets WHERE program_id = stale FOR UPDATE;
  SELECT * INTO k FROM reward_program_backings WHERE id = p_id FOR UPDATE;
  IF k.status = 'CONFIRMED' THEN RETURN jsonb_build_object('outcome', 'ALREADY_CONFIRMED'); END IF;
  IF k.status <> 'APPROVED' THEN RAISE EXCEPTION 'backing record is %', k.status; END IF;
  IF k.approved_by IS NULL OR k.approved_by = k.proposed_by OR lower(k.approved_by_email) = lower(k.proposed_by_email) OR NOT EXISTS (SELECT 1 FROM app_admins WHERE email = lower(k.approved_by_email) AND role = 'super_admin' AND NOT disabled) THEN RAISE EXCEPTION 'Independent current super admin approval required'; END IF;
  IF p_expected_hash IS DISTINCT FROM k.backing_hash THEN RAISE EXCEPTION 'backing hash mismatch'; END IF;
  IF b.status <> 'ACTIVE' THEN RAISE EXCEPTION 'program not active'; END IF;
  PERFORM 1 FROM flow_points_ledger WHERE id = ANY(k.ledger_ids) ORDER BY id FOR UPDATE;
  SELECT count(*) INTO n FROM vault_v2_backing_eligible_ids(k.program_id, k.ledger_ids);
  stale := CASE
    WHEN n <> k.row_count THEN 'An award in this backing is no longer a verified unfunded Mainnet Vault V2 award.'
    WHEN vault_v2_backing_hash(k.program_id, k.authorized_points, k.contract_address, k.code_hash, k.ledger_ids) <> k.backing_hash THEN 'Reward records changed after the backing was proposed.'
    WHEN lower(p_chain->>'contract') IS DISTINCT FROM k.contract_address OR lower(p_chain->>'codeHash') IS DISTINCT FROM k.code_hash THEN 'The registered Vault V2 identity changed after the backing was proposed.'
    ELSE NULL END;
  IF stale IS NOT NULL THEN
    UPDATE reward_program_backings SET status = 'STALE', updated_at = now() WHERE id = p_id;
    INSERT INTO reward_ops_exceptions (kind, severity, dedupe_key, detail, corrective_action) VALUES ('STALE_PROGRAM_BACKING', 'BLOCK', 'stale-backing:' || p_id, stale, 'Propose a new backing verification and approve it again.') ON CONFLICT (dedupe_key) DO NOTHING;
    RETURN jsonb_build_object('outcome', 'STALE', 'reason', stale);
  END IF;
  pinned := vault_v2_pinned_unfunded_points(p_id);
  IF k.authorized_points > b.total_points - b.reserved_points - pinned THEN RAISE EXCEPTION 'exceeds program ceiling'; END IF;
  PERFORM vault_v2_backing_chain_check(p_chain, vault_v2_uncredited_points() + pinned + k.authorized_points);
  UPDATE reward_program_backings SET status = 'CONFIRMED', confirmed_by = p_actor, confirmed_by_email = lower(p_email), confirmed_at = now(), confirmed_chain = p_chain, updated_at = now() WHERE id = p_id;
  UPDATE reward_budgets SET funding_verified = true, updated_at = now() WHERE program_id = k.program_id AND NOT funding_verified;
  INSERT INTO admin_audit_events (actor_user_id, actor_email, actor_role, object_type, object_id, action, old_value, new_value, reason)
  VALUES (p_actor, lower(p_email), 'super_admin', 'reward_backing', p_id::text, 'CONFIRMED',
    jsonb_build_object('fundingVerified', b.funding_verified, 'reservedPoints', b.reserved_points, 'ceilingPoints', b.total_points),
    jsonb_build_object('program', k.program_id, 'destination', 'VAULT_V2', 'points', k.authorized_points, 'hash', k.backing_hash, 'block', p_chain->>'blockNumber', 'blockHash', p_chain->>'blockHash', 'freeWei', p_chain->>'freeWei', 'liabilitiesWei', p_chain->>'liabilitiesWei', 'pinnedUnfundedPoints', pinned), k.note);
  RETURN jsonb_build_object('outcome', 'CONFIRMED', 'points', k.authorized_points, 'rows', k.row_count);
END $$;

-- Vault V2 lane of the existing funding snapshot confirmation: same two-person snapshot, plus live vault revalidation.
CREATE FUNCTION public.confirm_vault_v2_funding_snapshot(p_snapshot uuid, p_actor uuid, p_email text, p_role text, p_expected_hash text, p_chain jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE s reward_funding_snapshots%ROWTYPE; r jsonb;
BEGIN
  SELECT * INTO s FROM reward_funding_snapshots WHERE id = p_snapshot;
  IF NOT FOUND THEN RAISE EXCEPTION 'snapshot not found'; END IF;
  PERFORM 1 FROM reward_budgets WHERE program_id = s.program_id FOR UPDATE;
  SELECT * INTO s FROM reward_funding_snapshots WHERE id = p_snapshot FOR UPDATE;
  IF s.status = 'CONFIRMED' THEN RETURN jsonb_build_object('outcome', 'ALREADY_CONFIRMED', 'result', s.result); END IF;
  IF (SELECT count(*) FROM reward_award_destinations d WHERE d.ledger_id = ANY(s.ledger_ids) AND d.destination = 'VAULT_V2') <> cardinality(s.ledger_ids) THEN RAISE EXCEPTION 'snapshot mixes Vault V2 and legacy awards'; END IF;
  IF EXISTS (SELECT 1 FROM unnest(s.ledger_ids) x WHERE NOT EXISTS (SELECT 1 FROM reward_program_backings k WHERE k.status = 'CONFIRMED' AND k.program_id = s.program_id AND x = ANY(k.ledger_ids))) THEN RAISE EXCEPTION 'award is not covered by a confirmed Vault V2 program backing'; END IF;
  IF s.status = 'APPROVED' THEN
    -- Pinned-unfunded already includes this snapshot's awards.
    PERFORM vault_v2_backing_chain_check(p_chain, vault_v2_uncredited_points() + vault_v2_pinned_unfunded_points());
  END IF;
  PERFORM set_config('flowbridge.vault_v2_backing', s.program_id, true);
  r := confirm_reward_funding_snapshot(p_snapshot, p_actor, p_email, p_role, p_expected_hash);
  PERFORM set_config('flowbridge.vault_v2_backing', '', true);
  IF r->>'outcome' = 'CONFIRMED' THEN
    INSERT INTO admin_audit_events (actor_user_id, actor_email, actor_role, object_type, object_id, action, new_value)
    VALUES (p_actor, lower(p_email), p_role, 'reward_funding', p_snapshot::text, 'VAULT_V2_BACKING_REVALIDATED', jsonb_build_object('block', p_chain->>'blockNumber', 'blockHash', p_chain->>'blockHash', 'freeWei', p_chain->>'freeWei', 'liabilitiesWei', p_chain->>'liabilitiesWei'));
  END IF;
  RETURN r;
END $$;

-- Fence: a Vault V2-destined CORE_SWAP award can only be reserved through the wrapper above,
-- and only when a confirmed backing pins that exact award. Earn-time funded programs are unaffected.
CREATE FUNCTION public.guard_vault_v2_reservation() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.program_id = 'CORE_SWAP' AND EXISTS (SELECT 1 FROM reward_award_destinations d WHERE d.ledger_id = NEW.ledger_id AND d.destination = 'VAULT_V2') THEN
    IF coalesce(current_setting('flowbridge.vault_v2_backing', true), '') <> NEW.program_id
       OR NOT EXISTS (SELECT 1 FROM reward_program_backings k WHERE k.status = 'CONFIRMED' AND k.program_id = NEW.program_id AND NEW.ledger_id = ANY(k.ledger_ids))
    THEN RAISE EXCEPTION 'Vault V2 award requires confirmed Vault V2 program backing'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_vault_v2_reservation BEFORE INSERT ON public.reward_reservations FOR EACH ROW EXECUTE FUNCTION public.guard_vault_v2_reservation();

REVOKE ALL ON FUNCTION public.guard_reward_program_backing(), public.guard_vault_v2_reservation(), public.vault_v2_backing_eligible_ids(text, uuid[]), public.vault_v2_uncredited_points(), public.vault_v2_pinned_unfunded_points(uuid), public.vault_v2_backing_hash(text, bigint, text, text, uuid[]), public.vault_v2_backing_chain_check(jsonb, numeric), public.propose_program_backing(text, uuid[], uuid, text, jsonb, text), public.decide_program_backing(uuid, uuid, text, text, text), public.confirm_program_backing(uuid, uuid, text, text, jsonb), public.confirm_vault_v2_funding_snapshot(uuid, uuid, text, text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vault_v2_uncredited_points(), public.vault_v2_pinned_unfunded_points(uuid), public.propose_program_backing(text, uuid[], uuid, text, jsonb, text), public.decide_program_backing(uuid, uuid, text, text, text), public.confirm_program_backing(uuid, uuid, text, text, jsonb), public.confirm_vault_v2_funding_snapshot(uuid, uuid, text, text, text, jsonb) TO service_role;
