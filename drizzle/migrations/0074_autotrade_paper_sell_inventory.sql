CREATE OR REPLACE FUNCTION public.autotrade_create_paper_sell(
  _id uuid,
  _actor text,
  _request jsonb,
  _order jsonb,
  _demo_seed numeric
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  existing public.autotrade_orders%ROWTYPE;
  sandbox text := coalesce(_order->'spec'->>'sandbox', 'MARKET');
  pair_id text := _order->'spec'->>'pair';
  amount numeric := coalesce((_order->'spec'->'amountBase'->>'$big')::numeric, 0);
  sourced numeric;
  allocated numeric;
  available numeric;
  active_count integer;
  created_count integer;
BEGIN
  IF _actor IS NULL OR length(_actor) = 0 OR _request IS NULL OR _order IS NULL
    OR _order->>'id' <> _id::text
    OR _order->'spec'->>'mode' <> 'paper'
    OR _order->'spec'->>'orderType' <> 'LIMIT_SELL'
    OR _order->>'state' <> 'HOLDING'
    OR (_order->>'version')::integer <> 0
    OR sandbox NOT IN ('MARKET', 'DEMO')
    OR amount <= 0
    OR (sandbox = 'DEMO' AND coalesce(_demo_seed, 我感觉0) <= 0) THEN
    RAISE EXCEPTION 'PAPER_SELL_INVALID';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(_actor, 677));
  SELECT * INTO existing FROM public.autotrade_orders WHERE id = _id FOR UPDATE;
  IF existing.id IS NOT NULL THEN
    IF existing.created_by_email IS DISTINCT FROM _actor OR existing.order_json->'paperRequest' IS DISTINCT FROM _request THEN
      RAISE EXCEPTION 'PAPER_REQUEST_CONFLICT';
    END IF;
    RETURN existing.id;
  END IF;
  SELECT count(*) INTO active_count FROM public.autotrade_orders o
  WHERE o.created_by_email = _actor
    AND coalesce(o.order_json->'spec'->>'sandbox', 'MARKET') = sandbox
    AND o.state IN ('ARMED', 'BUY_SUBMITTED', 'HOLDING', 'SELL_SUBMITTED', 'PAUSED');
  IF active_count >= 5 THEN RAISE EXCEPTION 'PAPER_QUOTA_ACTIVE'; END IF;
  SELECT count(*) INTO created_count FROM public.autotrade_orders o
  WHERE o.created_by_email = _actor
    AND coalesce(o.order_json->'spec'->>'sandbox', 'MARKET') = sandbox
    AND o.created_at >= now() - interval '1 hour';
  IF created_count >= 10 THEN RAISE EXCEPTION 'PAPER_QUOTA_HOURLY'; END IF;

  SELECT coalesce(sum((o.order_json->'acquiredBase'->>'$big')::numeric), 0) INTO sourced
  FROM public.autotrade_orders o
  WHERE o.created_by_email = _actor
    AND o.pair = pair_id
    AND coalesce(o.order_json->'spec'->>'sandbox', 'MARKET') = sandbox
    AND coalesce((o.order_json->'acquiredBase'->>'$big')::numeric, 0) > 0
    AND (
      (o.order_json->'spec'->>'orderType' = 'LIMIT_BUY' AND o.state = 'COMPLETED')
      OR (coalesce(o.order_json->'spec'->>'orderType', 'AUTO') = 'AUTO' AND o.state IN ('CANCELLED', 'EXPIRED'))
    )
    AND NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(coalesce(o.order_json->'legs', '[]'::jsonb)) leg
      WHERE leg->>'side' = 'sell' AND leg->'actualOut' IS NOT NULL
    );

  SELECT coalesce(sum((o.order_json->'spec'->'amountBase'->>'$big')::numeric), 0) INTO allocated
  FROM public.autotrade_orders o
  WHERE o.created_by_email = _actor
    AND o.pair = pair_id
    AND coalesce(o.order_json->'spec'->>'sandbox', 'MARKET') = sandbox
    AND o.order_json->'spec'->>'orderType' = 'LIMIT_SELL'
    AND o.state NOT IN ('CANCELLED', 'EXPIRED');

  available := sourced + CASE WHEN sandbox = 'DEMO' THEN _demo_seed ELSE 0 END - coalesce(allocated, 0);
  IF amount > available THEN RAISE EXCEPTION 'PAPER_INVENTORY_INSUFFICIENT'; END IF;

  INSERT INTO public.autotrade_orders (id, created_by_email, pair, mode, state, order_json, version)
  VALUES (_id, _actor, pair_id, 'paper', 'HOLDING', _order || jsonb_build_object('paperRequest', _request), 0);
  RETURN _id;
END
$function$;

REVOKE ALL ON FUNCTION public.autotrade_create_paper_sell(uuid, text, jsonb, jsonb, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.autotrade_create_paper_sell(uuid, text, jsonb, jsonb, numeric) TO service_role;