// Account-scoped paper inventory. Market and demo balances never mix.
import { formatUnits } from "viem";
import { demoSeedUnits } from "./demo";
import { orderTypeOf, sandboxOf, type Order } from "./engine";
import { AUTOTRADE_PAIRS } from "./config";

function hasConfirmedSell(o: Order): boolean {
  return o.legs.some((leg) => leg.side === "sell" && leg.actualOut !== null);
}
function isInventorySource(o: Order): boolean {
  const type = orderTypeOf(o);
  if (o.acquiredBase <= 0n || hasConfirmedSell(o)) return false;
  if (type === "LIMIT_BUY") return o.state === "COMPLETED";
  if (type === "AUTO") return o.state === "CANCELLED" || o.state === "EXPIRED";
  return false;
}

export function paperInventory(orders: Order[], pairId: string, sandbox: "MARKET" | "DEMO") {
  const pair = AUTOTRADE_PAIRS.find((p) => p.id === pairId);
  if (!pair) throw new Error("UNKNOWN_PAIR");
  const scoped = orders.filter((o) => o.spec.pair.id === pairId && sandboxOf(o) === sandbox);
  const sourced = scoped.filter(isInventorySource).reduce((sum, o) => sum + o.acquiredBase, 0n);
  const sells = scoped.filter((o) => orderTypeOf(o) === "LIMIT_SELL");
  const allocated = sells.filter((o) => o.state !== "CANCELLED" && o.state !== "EXPIRED").reduce((sum, o) => sum + (o.spec.amountBase ?? 0n), 0n);
  const seed = sandbox === "DEMO" ? demoSeedUnits(pair) : 0n;
  const available = sourced + seed - allocated;
  const format = (value: bigint) => formatUnits(value, pair.base.decimals);
  return {
    pair: pairId,
    sandbox,
    seed: format(seed),
    sourced: format(sourced),
    allocated: format(allocated),
    available: format(available > 0n ? available : 0n),
    base: pair.base.symbol,
  };
}
