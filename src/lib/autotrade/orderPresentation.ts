import { formatUnits } from "viem";
import { orderTypeOf, sandboxOf, splitRouterFee, type Order, type OrderState, type Rational } from "./engine";
import { ROUTER_V4_FEE_BPS_BDEX_V3 } from "./config";

export type OrderGroup = "open" | "completed" | "history";
export type OrderAction = "tick" | "pause" | "resume" | "cancel";
const terminal = (state: OrderState) => state === "COMPLETED" || state === "CANCELLED" || state === "EXPIRED";
const decimal = (value: bigint, decimals: number) => formatUnits(value, decimals);
const rational = (value: Rational | null | undefined) => value ? formatUnits(value.num * 10n ** 18n / value.den, 18) : null;
const time = (value: unknown) => typeof value === "string" ? value : null;
export function displayAmount(value: string | null一键: string, maxDecimals = 8): string {
  if (!value) return "0";
  const [integer, fraction = ""] = value.replace(/^-/, "").split(".");
  const sign = value.startsWith("-") ? "-" : "";
  if (fraction.length > maxDecimals) return `${sign}${integer}.${fraction.slice(0, maxDecimals)}…`;
  const trimmed = fraction.replace(/0+$/, "");
  return `${sign}${integer}${trimmed ? `.${trimmed}` : ""}`;
}

function price(decision: any, order: Order): string | null {
  const quote = decision?.quote;
  if (!quote) return null;
  try {
    const side = decision.leg?.side ?? (order.state === "ARMED" ? "buy" : "sell");
    const amountIn = BigInt(quote.amountIn);
    const amountOut = BigInt(quote.amountOut);
    if (amountIn <= 0n || amountOut <= 0n) return null;
    const pair = order.spec.pair;
    const units = side === "buy"
      ? amountIn * 10n ** BigInt(pair.base.decimals + 18) / (amountOut * 10n ** BigInt(pair.quote.decimals))
      : amountOut * 10n ** BigInt(pair.base.decimals + 18) / (amountIn * 10n ** BigInt(pair.quote.decimals));
    return formatUnits(units, 18);
  } catch { return null; }
}

export function availableOrderActions(order: Order, now: number): OrderAction[] {
  if (terminal(order.state)) return [];
  if (now >= order.spec.expiresAt) return ["tick"];
  if (order.state === "ARMED" || order.state === "HOLDING") return ["tick", "pause", "cancel"];
  if (order.state === "BUY_SUBMITTED" || order.state === "SELL_SUBMITTED") return ["tick"];
  if (order.state === "PAUSED" || order.state === "FAILED") return ["resume", "cancel"];
  return [];
}

export function humanOrderStatus(order: Order, now: number): string {
  const type = orderTypeOf(order);
  if (!terminal(order.state) && now >= order.spec.expiresAt) return "Expired · sync needed";
  if (order.state === "ARMED") return "Waiting to buy";
  if (order.state === "BUY_SUBMITTED") return "Buying · confirming paper receipt";
  if (order.state === "HOLDING") return type === "LIMIT_SELL" ? "Waiting to sell" : "Bought · waiting to sell";
  if (order.state === "SELL_SUBMITTED") return "Selling · confirming paper receipt";
  if (order.state === "COMPLETED") return type === "LIMIT_BUY" ? "Bought · inventory available" : "Completed";
  if (order.state === "PAUSED") return "Paused";
  if (order.state === "FAILED") return "Needs attention";
  const retained = type === "AUTO" && order.acquiredBase > 0n;
  return `${order.state === "EXPIRED" ? "Expired" : "Cancelled"}${retained ? " · holdings retained" : ""}`;
}

export function summarizeOrder(order: Order, meta: {
  createdAt: string; updatedAt: string; decision?: any; events?: { event: any; created_at: string }[]; now: number;
}) {
  const type = orderTypeOf(order);
  const pair = order.spec.pair;
  const group: OrderGroup = order.state === "COMPLETED" ? "completed" : terminal(order.state) ? "history" : "open";
  const legs = order.legs.map((leg) => {
    const input = leg.side === "buy" ? pair.quote : pair.base;
    const output = leg.side === "buy" ? pair.base : pair.quote;
    return {
      side: leg.side,
      amountIn: decimal(leg.amountIn, input.decimals),
      inputSymbol: input.symbol,
      minOut: decimal(leg.minOut, output.decimals),
      actualOut: leg.actualOut === null ? null : decimal(leg.actualOut, output.decimals),
      outputSymbol: output.symbol,
      routerFee: decimal(splitRouterFee(leg.amountIn, ROUTER_V4_FEE_BPS_BDEX_V3).fee, input.decimals),
      feeSymbol: input.symbol,
      txHash: leg.txHash,
      confirmed: leg.actualOut !== null,
    };
  });
  const pnl = type === "AUTO" && order.state === "COMPLETED" ? order.proceedsQuote - order.spec.budgetQuote : null;
  const timeline = [
    { label: "Paper order created", at: meta.createdAt },
    ...(meta.events ?? []).map((row) => ({
      label: typeof row.event?.type === "string" ? row.event.type.replaceAll("_", " ") : "Order update",
      at: row.created_at,
    })),
  ];
  if (!(meta.events?.length) && meta.decision?.at) timeline.push({ label: "Last manual or worker check", at: meta.decision.at });
  return {
    id: order.id,
    pair: pair.id,
    base: pair.base.symbol,
    quote: pair.quote.symbol,
    mode: "paper" as const,
    sandbox: sandboxOf(order),
    orderType: type,
    state: order.state,
    status: humanOrderStatus(order, meta.now),
    group,
    actions: availableOrderActions(order, meta.now),
    expiredPendingSync: !terminal(order.state) && meta.now >= order.spec.expiresAt,
    retainedExposure: type === "AUTO" && order.acquiredBase > 0n && terminal(order.state),
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
    expiresAt: new Date(order.spec.expiresAt).toISOString(),
    lastCheckedAt: time(meta.decision?.at),
    lastReason: time(meta.decision?.reason),
    checkedBy: time(meta.decision?.by) ?? (meta.decision ? "manual" : null),
    route: time(meta.decision?.route?.venue),
    routeBlock: typeof meta.decision?.route?.block === "number" ? meta.decision.route.block : null,
    currentPrice: price(meta.decision, order),
    currentSide: time(meta.decision?.leg?.side) ?? (order.state === "ARMED" ? "buy" : order.state === "HOLDING" ? "sell" : null),
    budget: decimal(order.spec.budgetQuote, pair.quote.decimals),
    amountBase: decimal(order.spec.amountBase ?? 0n, pair.base.decimals),
    maxBuyPrice: type === "LIMIT_SELL" ? null : rational(order.spec.maxBuyPrice),
    minSellPrice: type === "LIMIT_BUY" ? null : rational(order.spec.minSellPrice),
    stopPrice: rational(order.spec.stopPrice),
    acquiredBase: decimal(order.acquiredBase, pair.base.decimals),
    proceedsQuote: decimal(order.proceedsQuote, pair.quote.decimals),
    pnlQuote: pnl === null ? null : decimal(pnl, pair.quote.decimals),
    legs,
    timeline,
  };
}
export type AutoTradeOrderSummary = ReturnType<typeof summarizeOrder>;
