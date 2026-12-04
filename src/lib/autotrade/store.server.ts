// Durable AutoTrade order store with optimistic versioning (service-role only).
import type { Order } from "./engine";
import { pairById } from "./config";

const big = (_k: string, v: unknown) => (typeof v === "bigint" ? { $big: v.toString() } : v);
export function serialize(o: Order) { return JSON.parse(JSON.stringify({ ...o, spec: { ...o.spec, pair: o.spec.pair.id } }, big)); }
export function deserialize(j: any): Order {
  const revive = (x: any): any => x && typeof x === "object" ? ("$big" in x ? BigInt(x.$big) : Array.isArray(x) ? x.map(revive) : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, revive(v)]))) : x;
  const o = revive(j); const pair = pairById(o.spec.pair); if (!pair) throw new Error("UNKNOWN_PAIR");
  return { ...o, spec: { ...o.spec, pair, orderType: o.spec.orderType ?? "AUTO", sandbox: o.spec.sandbox ?? "MARKET", amountBase: o.spec.amountBase ?? 0n } };
}

export async function db() { return (await import("@/integrations/supabase/client.server")).supabaseAdmin; }

/** Atomically write the versioned order and its event, preserving reviewed metadata. */
export async function commit(prev: Order, next: Order, actor: string, event: unknown, decision?: unknown) {
  const d = await db();
  if (next === prev) return prev;
  const { error } = await d.rpc("autotrade_paper_transition", {
    _order_id: prev.id,
    _expected_version: prev.version,
    _next_order: serialize(next),
    _event: JSON.parse(JSON.stringify(event, big)),
    _decision: decision ? JSON.parse(JSON.stringify(decision, big)) : null,
    _actor: actor,
  });
  if (error) throw new Error(error.message);
  return next;
}
