import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { paperCreateBody, orderFromPaperRequest, equivalentBudget } from "@/lib/autotrade/paperForm";
import { authorizeAutoTradeAction, opsPermissions, paperQuotaDecision } from "@/lib/autotrade/paperPermissions";

const ctl = z.object({ action: z.enum(["pause", "resume", "cancel", "tick"]), id: z.string().uuid() });
const pairSchema = z.enum(["CA/BOT", "CA/USDT", "BOT/USDT", "FLOW/USDT"]);
const decimal = z.string().trim().max(64).regex(/^\d+(\.\d+)?$/);

export const Route = createFileRoute("/api/admin/autotrade")({
  server: { handlers: {
    GET: async ({ request }) => {
      const { requireAdmin } = await import("@/lib/admin/adminGate.server");
      const { jsonResponse } = await import("@/lib/api-auth.server");
      const gate = await requireAdmin(request); if (!gate.ok) return gate.response;
      const { db } = await import("@/lib/autotrade/store.server");
      const cfg = await import("@/lib/autotrade/config");
      const permissions = opsPermissions(gate.admin.role);
      const d = await db();
      let ordersQuery = d.from("autotrade_orders").select("id,pair,mode,state,order_json,last_decision,created_by_email,created_at,updated_at");
      if (!permissions.controlAllPaper) ordersQuery = ordersQuery.eq("created_by_email", gate.admin.email);
      const [ordersResult, ownResult] = await Promise.all([
        ordersQuery.order("created_at", { ascending: false }).limit(100),
        d.from("autotrade_orders").select("order_json").eq("created_by_email", gate.admin.email).eq("mode", "paper").order("created_at", { ascending: false }).limit(250),
      ]);
      if (ordersResult.error || ownResult.error) return jsonResponse({ error: "Paper orders could not be loaded. Retry; do not submit a replacement order." }, 503);
      const rows = ordersResult.data ?? [];
      const S = await import("@/lib/autotrade/store.server");
      const ids = rows.map((row) => row.id);
      const eventsResult = ids.length
        ? await d.from("autotrade_events").select("order_id,version,event,created_at").in("order_id", ids).order("created_at", { ascending: true }).limit(1000)
        : { data: [], error: null };
      if (eventsResult.error) return jsonResponse({ error: "Order history could not be loaded. Retry without creating another order." }, 503);
      const { summarizeOrder } = await import("@/lib/autotrade/orderPresentation");
      const { paperInventory } = await import("@/lib/autotrade/paperInventory");
      const now = Date.now();
      const ownOrders = (ownResult.data ?? []).map((row) => S.deserialize(row.order_json));
      const orders = rows.map((row) => summarizeOrder(S.deserialize(row.order_json), {
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        decision: row.last_decision,
        events: (eventsResult.data ?? []).filter((event) => event.order_id === row.id),
        now,
      }));
      const inventory = cfg.AUTOTRADE_PAIRS.flatMap((pair) => [
        paperInventory(ownOrders, pair.id, "MARKET"),
        paperInventory(ownOrders, pair.id, "DEMO"),
      ]);

      const R = await import("@/lib/autotrade/registry");
      const { createPublicClient, http, parseAbi } = await import("viem");
      const pc = createPublicClient({ transport: http("https://rpc.botchain.ai", { timeout: 6_000 }) });
      const a = parseAbi(["function owner() view returns (address)", "function paused() view returns (bool)", "function routerCount() view returns (uint256)", "function routers(uint256) view returns (address,uint8,address,bool,string,string)", "function globalFeeBps() view returns (uint256)"]);
      const registryPromise = (async () => {
        const [owner, paused, count, globalFeeBps] = await Promise.all([
          pc.readContract({ address: cfg.ROUTER_V4, abi: a, functionName: "owner" }),
          pc.readContract({ address: cfg.ROUTER_V4, abi: a, functionName: "paused" }),
          pc.readContract({ address: cfg.ROUTER_V4, abi: a, functionName: "routerCount" }),
          pc.readContract({ address: cfg.ROUTER_V4, abi: a, functionName: "globalFeeBps" }),
        ]);
        const routers = await Promise.all(Array.from({ length: Math.min(Number(count), 6) }, (_, i) => pc.readContract({ address: cfg.ROUTER_V4, abi: a, functionName: "routers", args: [BigInt(i)] }).then((r) => ({ id: i, router: r[0], type: r[1] === 0 ? "V2" : "V3", wrappedNative: r[2], active: r[3], name: r[4] }))));
        return { owner, paused, globalFeeBps: Number(globalFeeBps), routers };
      })().catch(() => null);
      const [{ data: lease }, { data: metrics }, { data: control }, registry] = await Promise.all([
        d.from("autotrade_worker_lease").select("heartbeat_at,lease_until,last_block,fencing,last_error").eq("name", "autotrade-main").maybeSingle(),
        d.from("autotrade_worker_metrics").select("latency_ms,consensus,decided_at").order("decided_at", { ascending: false }).limit(200),
        d.from("autotrade_control").select("emergency_paused,updated_at").eq("id", true).maybeSingle(),
        registryPromise,
      ]);
      const { percentile } = await import("@/lib/autotrade/worker");
      const latencies = (metrics ?? []).map((m) => m.latency_ms ?? 0);
      const heartbeatMs = lease?.heartbeat_at ? Date.parse(lease.heartbeat_at) : 0;
      const online = heartbeatMs > 0 && now - heartbeatMs >= 0 && now - heartbeatMs < 90_000 && !lease?.last_error;
      const worker = {
        lease, samples: latencies.length, p50: percentile(latencies, 50), p95: percentile(latencies, 95),
        lastConsensus: metrics?.[0]?.consensus ?? null, lastAt: metrics?.[0]?.decided_at ?? null,
        online,
        status: online ? "ONLINE" : "OFFLINE",
        nextCheckAt: online ? new Date(heartbeatMs + 60_000).toISOString() : null,
        message: online ? "Autonomous monitoring has a recent worker heartbeat." : "Monitoring offline. Check now performs one manual execution attempt; this page never claims autonomous fills.",
      };
      const { operationalReadiness } = await import("@/lib/autotrade/operationalReadiness");
      const { infrastructurePresence } = await import("@/lib/autotrade/infrastructure.server");
      const { count: intentCount, error: intentError } = await d.from("autotrade_managed_intents").select("effect_key", { count: "exact", head: true });
      const readiness = operationalReadiness({ ...infrastructurePresence(), intents: intentError ? null : intentCount ?? null, heartbeatAt: lease?.heartbeat_at ?? null, now });
      return jsonResponse({
        viewer: { role: gate.admin.role, permissions }, readiness, registry, candidates: R.VENUE_CANDIDATES,
        registryWrites: R.REGISTRY_WRITES_ENABLED, worker, control, live: cfg.AUTOTRADE_LIVE_ENABLED,
        public: cfg.AUTOTRADE_PUBLIC_ENABLED, pairs: cfg.AUTOTRADE_PAIRS.map((p) => p.id),
        excluded: cfg.EXCLUDED_VENUES, orders, inventory,
      });
    },
    POST: async ({ request }) => {
      const { requireAdmin } = await import("@/lib/admin/adminGate.server");
      const { jsonResponse } = await import("@/lib/api-auth.server");
      const gate = await requireAdmin(request); if (!gate.ok) return gate.response;
      const body = await request.json().catch(() => ({}));
      const allowed = authorizeAutoTradeAction(gate.admin.role, body?.action);
      if (!allowed.ok) return jsonResponse({ error: allowed.error }, allowed.status);
      try {
        const E = await import("@/lib/autotrade/engine");
        const C = await import("@/lib/autotrade/config");
        if (body.action === "paper_reference") {
          const { pair } = z.object({ pair: pairSchema }).parse(body);
          const { readPaperReference } = await import("@/lib/autotrade/reference.server");
          try { return jsonResponse({ reference: await readPaperReference(pair) }); }
          catch { return jsonResponse({ error: "Current reference unavailable. Retry; no price or order was inferred." }, 503); }
        }
        if (body.action === "paper_quote") {
          const input = z.object({ pair: pairSchema, side: z.enum(["buy", "sell"]), amount: decimal }).parse(body);
          const { readPaperQuote } = await import("@/lib/autotrade/reference.server");
          try { return jsonResponse({ estimate: await readPaperQuote(input.pair, input.side, input.amount) }); }
          catch { return jsonResponse({ error: "Exact executable quote unavailable. Retry; no estimate or fill was inferred." }, 503); }
        }
        if (body.action === "validate_infrastructure") {
          const { validateConfiguredInfrastructure } = await import("@/lib/autotrade/infrastructureValidation.server");
          return jsonResponse({ infrastructure: await validateConfiguredInfrastructure() });
        }
        if (body.action === "prepare_canary") {
          const parameters = z.object({
            maxBuyPrice: z.string().max(64).default(""), minSellPrice: z.string().max(64).default(""),
            slippageBps: z.number().int().min(1).max(C.GUARDS.maxSlippageBps).default(50),
            expiresInMinutes: z.number().int().min(1).max(7 * 24 * 60).default(60),
          }).parse(body);
          const { readCanaryPreparation } = await import("@/lib/autotrade/preparation.server");
          try { return jsonResponse({ preparation: await readCanaryPreparation(parameters) }); }
          catch { return jsonResponse({ error: "Canary estimate unavailable; no order was created. Retry with fresh verified chain data." }, 503); }
        }
        const S = await import("@/lib/autotrade/store.server");
        const d = await S.db();
        if (body.action === "create") {
          const b = paperCreateBody.parse(body);
          const id = b.requestId ?? crypto.randomUUID();
          const previous = async () => {
            const { data: row, error } = await d.from("autotrade_orders").select("id,created_by_email,order_json").eq("id", id).maybeSingle();
            if (error) return jsonResponse({ error: "Could not check whether this paper request was saved. Retry the same request, not a new order." }, 503);
            if (!row) return null;
            const savedRequest = row.order_json && typeof row.order_json === "object" && !Array.isArray(row.order_json) ? row.order_json["paperRequest"] : null;
            if (row.created_by_email !== gate.admin.email || JSON.stringify(savedRequest) !== JSON.stringify(b)) return jsonResponse({ error: "This request ID belongs to different parameters. Refresh orders and review your saved request." }, 409);
            return jsonResponse({ ok: true, id: row.id, replayed: true });
          };
          if (b.requestId) { const existing = await previous(); if (existing) return existing; }
          const { readPaperQuota } = await import("@/lib/autotrade/paperQuota.server");
          const quota = await readPaperQuota(gate.admin.email, Date.now());
          if (!quota) return jsonResponse({ error: "Could not check your paper order limit. Nothing was saved; retry shortly." }, 503);
          const quotaDecision = paperQuotaDecision(quota.createdLastHour, quota.active);
          if (!quotaDecision.ok) return jsonResponse({ error: quotaDecision.error }, 429);
          let budget = b.budget ?? "0";
          if (b.budgetUnit === "USDT_EQUIVALENT" && b.orderType !== "LIMIT_SELL") {
            if (b.pair !== "CA/BOT" || !b.reviewedBudget) return jsonResponse({ error: "Review a fresh USDT-to-BOT conversion before saving." }, 400);
            const { readPaperReference } = await import("@/lib/autotrade/reference.server");
            try {
              const reference = await readPaperReference(b.pair);
              if (!reference.usdtPerBot || reference.expiresAt <= Date.now()) throw new Error("STALE_REFERENCE");
              budget = equivalentBudget(b.budget ?? "", reference.usdtPerBot);
            } catch { return jsonResponse({ error: "Fresh conversion unavailable. No order saved; refresh the reference and review again." }, 503); }
            if (budget !== b.reviewedBudget) return jsonResponse({ error: "BOT conversion changed. No order saved; refresh the reference and review the new budget." }, 409);
          }
          const now = Date.now();
          const order = orderFromPaperRequest(b, id, now, budget);
          const stored = { ...S.serialize(order), paperRequest: b };
          if (b.orderType === "LIMIT_SELL") {
            const { demoSeedUnits } = await import("@/lib/autotrade/demo");
            const { data: savedId, error } = await d.rpc("autotrade_create_paper_sell", {
              _id: id, _actor: gate.admin.email, _request: b, _order: stored,
              // PostgREST numeric accepts a decimal string; preserve all 18 base decimals.
              _demo_seed: demoSeedUnits(order.spec.pair).toString() as unknown as number,
            });
            if (error) {
              const code = error.message.split(":")[0] ?? "";
              if (code.includes("PAPER_QUOTA")) return jsonResponse({ error: "Paper order limit reached for this sandbox. Nothing was saved." }, 429);
              if (code.includes("PAPER_INVENTORY_INSUFFICIENT")) return jsonResponse({ error: "Available paper inventory changed. Refresh orders and enter a lower sell amount; nothing was saved." }, 409);
              if (code.includes("PAPER_REQUEST_CONFLICT")) return jsonResponse({ error: "This request ID belongs to different parameters. Refresh orders." }, 409);
              return jsonResponse({ error: "Could not confirm paper sell storage. Refresh orders before retrying the same request." }, 503);
            }
            await d.from("admin_audit_events").insert({ actor_user_id: gate.admin.userId, actor_email: gate.admin.email, actor_role: gate.admin.role, object_type: "autotrade_order", object_id: savedId, action: "create_paper", old_value: null, new_value: stored });
            return jsonResponse({ ok: true, id: savedId });
          }
          const { error } = await d.from("autotrade_orders").insert({ id: order.id, created_by_email: gate.admin.email, pair: order.spec.pair.id, mode: "paper", state: order.state, order_json: stored, version: 0 });
          if (error) {
            if (error.code === "23505" && b.requestId) { const existing = await previous(); if (existing) return existing; }
            return jsonResponse({ error: "Could not confirm paper order storage. Refresh orders or retry this same request; do not create a second order." }, 503);
          }
          await d.from("admin_audit_events").insert({ actor_user_id: gate.admin.userId, actor_email: gate.admin.email, actor_role: gate.admin.role, object_type: "autotrade_order", object_id: order.id, action: "create_paper", old_value: null, new_value: stored });
          return jsonResponse({ ok: true, id: order.id });
        }
        if (body.action === "emergency") {
          const paused = z.object({ paused: z.boolean() }).parse(body).paused;
          await d.from("autotrade_control").update({ emergency_paused: paused, updated_by: gate.admin.email, updated_at: new Date().toISOString() }).eq("id", true);
          await d.from("admin_audit_events").insert({ actor_user_id: gate.admin.userId, actor_email: gate.admin.email, actor_role: gate.admin.role, object_type: "autotrade_control", object_id: "singleton", action: paused ? "emergency_pause" : "emergency_resume", old_value: null, new_value: { paused } });
          return jsonResponse({ ok: true, paused });
        }
        if (body.action === "registry_preview") {
          const k = z.object({ key: z.enum(["caswap-v2", "bdex-v2"]) }).parse(body).key;
          const R = await import("@/lib/autotrade/registry");
          return jsonResponse({ preview: R.registerPreview(k, "0x524Db06954de917025180057BCBeB36eC96A98c5") });
        }
        const c = ctl.parse(body);
        const { data: row } = await d.from("autotrade_orders").select("order_json,created_by_email,mode").eq("id", c.id).maybeSingle();
        if (!row) return jsonResponse({ error: "Not found" }, 404);
        if (allowed.ownOrderOnly && (row.created_by_email !== gate.admin.email || row.mode !== "paper")) return jsonResponse({ error: "Not found" }, 404);
        const prev = S.deserialize(row.order_json);
        if (c.action !== "tick" && Date.now() >= prev.spec.expiresAt && !["COMPLETED", "CANCELLED", "EXPIRED"].includes(prev.state)) {
          return jsonResponse({ error: "This order has expired. Use Sync expiry to save its terminal state; it cannot be resumed." }, 409);
        }
        if (c.action === "tick") {
          if (prev.spec.mode !== "paper") return jsonResponse({ error: "LIVE_DISABLED" }, 403);
          const holder = crypto.randomUUID();
          const { data: fencing, error: leaseError } = await d.rpc("autotrade_acquire_lease", { _name: "autotrade-main", _holder: holder, _ttl_seconds: 30 });
          if (leaseError) throw new Error("LEASE_UNAVAILABLE");
          if (fencing === null || fencing === undefined) return jsonResponse({ error: "Worker is active; retry shortly." }, 409);
          try {
            const { data: control, error: controlError } = await d.from("autotrade_control").select("emergency_paused").eq("id", true).maybeSingle();
            if (controlError || !control || control.emergency_paused) return jsonResponse({ error: "Worker is paused or unavailable." }, 409);
            const now = Date.now();
            const side = prev.state === "HOLDING" ? "sell" : "buy";
            const amt = side === "buy" ? prev.spec.budgetQuote : prev.acquiredBase;
            let q = null;
            if ((prev.state === "ARMED" || prev.state === "HOLDING") && now < prev.spec.expiresAt) {
              if (prev.spec.sandbox === "DEMO") {
                const { demoQuote } = await import("@/lib/autotrade/demo");
                q = demoQuote(prev, now);
              } else {
                const { quoteLeg } = await import("@/lib/autotrade/quotes.server");
                q = await quoteLeg(prev.spec.pair, side, E.splitRouterFee(amt, C.ROUTER_V4_FEE_BPS_BDEX_V3).swapAmount).catch(() => null);
              }
            }
            const { MockPaperTransport, processTransportedPaperOrder } = await import("@/lib/autotrade/paperExecutor");
            const { SupabasePaperExecutionStore } = await import("@/lib/autotrade/paperStore.server");
            const result = await processTransportedPaperOrder({
              order: prev, quote: q, now, store: new SupabasePaperExecutionStore(d), transport: new MockPaperTransport(),
              lease: { holder, fencing: Number(fencing), leaseUntilMs: now + 30_000 },
            });
            const dec = JSON.parse(JSON.stringify({
              ...result.decision, quote: q ? { amountIn: q.amountIn, amountOut: q.amountOut, block: q.block, fetchedAt: q.fetchedAt } : null,
              route: q?.route, quoteOnlyAlternatives: q?.quoteOnlyAlternatives, at: new Date(now).toISOString(), by: "manual",
            }, (_k, v) => typeof v === "bigint" ? v.toString() : v));
            const { data: saved, error: decisionError } = await d.from("autotrade_orders").update({ last_decision: dec, updated_at: new Date(now).toISOString() }).eq("id", prev.id).eq("version", result.order.version).select("id");
            if (decisionError || !saved?.length) throw new Error("DECISION_UNAVAILABLE");
            return jsonResponse({ decision: dec, state: result.order.state });
          } finally {
            await d.rpc("autotrade_release_lease", { _name: "autotrade-main", _holder: holder, _fencing: fencing });
          }
        }
        const next = E.apply(prev, { type: c.action });
        await S.commit(prev, next, gate.admin.email, { type: c.action });
        return jsonResponse({ ok: true, state: next.state });
      } catch (e: any) {
        const raw = e instanceof z.ZodError ? `${e.issues[0]?.path.join(" ") ?? "Order"}: ${e.issues[0]?.message ?? "check the value"}` : e?.message ?? "Request failed. Refresh orders before retrying.";
        const status = /TERMINAL|ORDER_VERSION|CONCURRENT|DECISION_UNAVAILABLE/.test(raw) ? 409 : 400;
        return jsonResponse({ error: status === 409 ? "Order changed or is terminal. Refresh orders before another action." : raw }, status);
      }
    },
  } },
});
