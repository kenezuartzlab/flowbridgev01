DO $migration$
DECLARE
  definition text;
BEGIN
  definition := pg_get_functiondef('public.autotrade_paper_advance_effect(uuid,integer,text,jsonb,jsonb,jsonb,jsonb,boolean,uuid,bigint)'::regprocedure);
  definition := replace(definition, 'order_json = _next_order,', 'order_json = o.order_json || _next_order,');
  IF definition NOT LIKE '%order_json = o.order_json || _next_order,%' THEN
    RAISE EXCEPTION 'EXPECTED_ADVANCE_DEFINITION_NOT_FOUND';
  END IF;
  EXECUTE definition;
END
$migration$;