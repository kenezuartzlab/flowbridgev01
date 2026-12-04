import { describe, expect, it } from "vitest";
import { apply, newOrder, parsePrice, splitRouterFee, type Order } from "./engine";
import { pairById } from "./config";
import { demoOutput, demoQuote, demoSeedUnits } from "./demo";
import { paperInventory } from "./paperInventory";
import { availableOrderActions, humanOrderStatus, summarizeOrder } from "./orderPresentation";
import { MockPaperTransport, processTransportedPaperOrder, type PaperExecutionStore } from "./paperExecutor";

const NOW = Date.now();
function order(type: "AUTO" | "LIMIT_BUY" | "LIMIT_SELL" = "AUTO", sandbox: "MARKET" | "DEMO" = "MARKET", id = crypto.randomUUID()): Order {
  const pair = pairById("CA/BOT")!;
  return newOrder(id, {
    pair, mode: "paper", orderType: type, sandbox,
    budgetQuote: type === "LIMIT_SELL" ? 0n : 5n * 10n ** 18n,
    amountBase: type === "LIMIT_SELL" ? 2n * 10n ** 18n : 0n,
    maxBuyPrice: parsePrice("0.35"), minSellPrice: parsePrice(type === "LIMIT_BUY" ? "0.35" : "0.40"),
    stopPrice: null, slippageBps: 50, maxGasWeiPerLeg: 10n ** 16n,
    maxLossQuote: type === "LIMIT_SELL" ? 0n : 5n * 10n ** 18n,
    expiresAt: NOW + 60_000, repeat: false,
  }, NOW);
}
function bought(type: "AUTO" | "LIMIT_BUY" = "AUTO", sandbox: "MARKET" | "DEMO" = "MARKET"): Order {
  let o = order(type, sandbox);
  o = apply(o, { type: "submitted", leg: { side: "buy", idempotencyKey: `${o.id}:buy`, amountIn: o.spec.budgetQuote, minOut: 10n ** 18n, txHash: null, nonce: null, actualOut: null }, txHash: `paper:${o.id}`, nonce: 0 });
  return apply(o, { type: "confirmed", txHash: `paper:${o.id}`, actualOut: 14n * 10n ** 18n, confirmations: 6 });
}
class ExpiryStore implements PaperExecutionStore {
  next: Order | null = null;
  events: unknown[] = [];
  async reserve(): Promise<never> { throw new Error("NO_EFFECT_EXPECTED"); }
  async advance(): Promise<void> { throw new Error("NO_EFFECT_EXPECTED"); }
  async effects() { return []; }
  async transition(args: { next: Order; event: unknown }) { this.next = args.next; this.events.push(args.event); }
}

describe("usable paper order types and inventory", () => {
  it("completes Limit Buy into available market inventory without a sell target", () => {
    const o = bought("LIMIT_BUY");
    expect(o.state).toBe("COMPLETED");
    expect(humanOrderStatus(o, NOW)).toBe("Bought · inventory available");
    expect(paperInventory([o], "CA/BOT", "MARKET").available).toBe("14");
    expect(availableOrderActions(o, NOW)).toEqual([]);
  });
  it("retains cancelled Auto inventory, reserves a Limit Sell, then releases it on cancellation", () => {
    const source = apply(bought(), { type: "cancel" });
    expect(source.state).toBe("CANCELLED");
    expect(source.acquiredBase).toBe(14n * 10n ** 18n);
    const sell = order("LIMIT_SELL");
    expect(sell.state).toBe("HOLDING");
    expect(paperInventory([source, sell], "CA/BOT", "MARKET").available).toBe("12");
    const cancelled = apply(sell, { type: "cancel" });
    expect(cancelled.acquiredBase).toBe(0n);
    expect(paperInventory([source, cancelled], "CA/BOT", "MARKET").available).toBe("14");
  });
  it("keeps seeded demo inventory separate from market paper inventory", () => {
    const demoSell = order("LIMIT_SELL", "DEMO");
    expect(demoSeedUnits(pairById("CA/BOT")!)).toBe(100n * 10n ** 18n);
    expect(paperInventory([demoSell], "CA/BOT", "DEMO").available).toBe("98");
    expect(paperInventory([demoSell], "CA/BOT", "MARKET").available).toBe("0");
  });
  it("uses scripted prices independent of the entered target and includes deterministic fees", () => {
    const a = order("AUTO", "DEMO");
    const b = order("AUTO", "DEMO");
    b.spec.maxBuyPrice = parsePrice("0.01");
    const qa = demoQuote(a, NOW)!;
    const qb = demoQuote(b, NOW)!;
    expect(qa.amountOut).toBe(qb.amountOut);
    expect(qa.amountOut).toBe(demoOutput("CA/BOT", "buy", a.spec.budgetQuote));
    expect(qa.route?.externalDirectionalFeeBps).toBe(30);
    expect(qa.route?.rejections).toEqual([]);
  });
});

describe("transported expiry and terminal presentation", () => {
  it("persists EXPIRED without a quote and records an atomic transition", async () => {
    const o = order();
    const store = new ExpiryStore();
    const result = await processTransportedPaperOrder({
      order: o, quote: null, now: o.spec.expiresAt + 1, store,
      transport: new MockPaperTransport(), lease: { holder: crypto.randomUUID(), fencing: 1, leaseUntilMs: NOW + 60_000 },
    });
    expect(result.order.state).toBe("EXPIRED");
    expect(result.decision).toEqual({ kind: "wait", reason: "EXPIRED" });
    expect(store.next?.version).toBe(o.version + 1);
    expect(store.events).toEqual([{ type: "expire" }]);
    expect(availableOrderActions(result.order, NOW)).toEqual([]);
  });
  it("expires holding exposure without hiding it or forcing a sale", async () => {
    const o = bought();
    const store = new ExpiryStore();
    const result = await processTransportedPaperOrder({
      order: o, quote: null, now: o.spec.expiresAt + 1, store,
      transport: new MockPaperTransport(), lease: { holder: crypto.randomUUID(), fencing: 1, leaseUntilMs: NOW + 60_000 },
    });
    expect(result.order.state).toBe("EXPIRED");
    expect(result.order.acquiredBase).toBe(14n * 10n ** 18n);
    expect(result.order.legs.filter(leg => leg.side === "sell")).toEqual([]);
    expect(humanOrderStatus(result.order, NOW)).toBe("Expired · holdings retained");
    expect(paperInventory([result.order], "CA/BOT", "MARKET").available).toBe("14");
  });
  it("shows stale armed orders as expiry sync, never resumable", () => {
    const o = order();
    const summary = summarizeOrder(o, { createdAt: new Date(NOW).toISOString(), updatedAt: new Date(NOW).toISOString(), now: o.spec.expiresAt + 1 });
    expect(summary.status).toBe("Expired · sync needed");
    expect(summary.actions).toEqual(["tick"]);
    expect(summary.group).toBe("open");
  });
  it("splits router input exactly for deterministic demo output", () => {
    const o = order("AUTO", "DEMO");
    expect(splitRouterFee(o.spec.budgetQuote, 1).fee).toBeGreaterThan(0n);
    expect(demoQuote(o, NOW)?.amountIn).toBe(splitRouterFee(o.spec.budgetQuote, 1).swapAmount);
  });
});
