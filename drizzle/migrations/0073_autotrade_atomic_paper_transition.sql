CREATE OR REPLACE FUNCTION public.autotrade_paper_transition(
  _order_id uuid,
  _expected_version integer,
  _next_order jsonb,
  _event jsonb,
  _decision jsonb,
  _actor text,
  _holder uuid DEFAULT NULL,
  _fencing bigint DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  l public.autotrade_worker_lease%ROWTYPE;
  o public.autotrade_orders%ROWTYPE;
BEGIN
  IF _actor IS NULL OR length(_actor) = 0 OR _next_order IS NULL THEN
    RAISE EXCEPTION 'TRANSITION_ACTOR_REQUIRED';
  END IF;
  IF (_holder IS NULL) <> (_fencing IS NULL) THEN
    RAISE EXCEPTION 'FENCE_REQUIRED';
  END IF;
  IF _holder IS NOT NULL THEN
    SELECT * INTO l FROM public.autotrade_worker_lease WHERE name = 'autotrade-main' FOR UPDATE;
    IF l.holder IS DISTINCT FROM _holder OR l.fencing IS DISTINCT FROM _fencing OR l.lease_until < now() + interval '2 seconds' THEN
      RAISE EXCEPTION 'FENCE_LOST';
    END IF;
  END IF;
  SELECT * INTO o FROM public.autotrade_orders WHERE id = _order_id FOR UPDATE;
  IF o.id IS NULL OR o.mode <> 'paper' OR o.version <> _expected_version THEN
    RAISE EXCEPTION 'ORDER_VERSION';
  END IF;
  IF o.state IN ('COMPLETED', 'CANCELLED', 'EXPIRED') THEN
    RAISE EXCEPTION 'TERMINAL';
  END IF;
  IF (_next_order->>'id')::uuid <> _order_id
    OR (_next_order->>'version')::integer <> _expected_version + 1
    OR _next_order->'spec'->>'mode' <> 'paper'
    OR _next_order->>'state' IN ('BUY_SUBMITTED', 'SELL_SUBMITTED') THEN
    RAISE EXCEPTION 'NEXT_ORDER_INVALID';
  END IF;
  UPDATE public.autotrade_orders SET
    order_json = o.order_json || _next_order,
    state = _next_order->>'state',
    version = _expected_version + 1,
    last_decision = coalesce(_decision, last_decision),
    updated_at = now()
  WHERE id = _order_id AND version = _expected_version;
  INSERT INTO public.autotrade_events (order_id, version, actor_email, event)
  VALUES (_order_id, _expected_version + 1, _actor, coalesce(_event, '{}'::jsonb));
END
$function$;

REVOKE ALL ON FUNCTION public.autotrade_paper_transition(uuid, integer, jsonb, jsonb, jsonb, text, uuid, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.autotrade_paper_transition(uuid, integer, jsonb, jsonb, jsonb, text, uuid, bigint) TO service_role;