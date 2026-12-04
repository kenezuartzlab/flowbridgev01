// Explicit deterministic demo sandbox. These fictional prices never come from,
// or substitute for, a market quote. No network, signer, chain or real funds.
import { MAINNET_CONTRACTS as M } from "@/lib/contracts";
import { formatUnits, parseUnits } from "viem";
import type { ComparedRoute } from "@/lib/swap/routeComparison";
import { ROUTER_V4, ROUTER_V4_FEE_BPS_BDEX_V3, pairById, type AutoTradePair } from "./config";
import { parsePrice, splitRouterFee, type Order, type Quote } from "./engine";
import { legTokens } from "./path";

export const DEMO_VENUE_FEE_BPS = 30;
export const DEMO_SEED_BASE = "100";
const DEMO_PRICES = {
  "CA/BOT": { buy: "0.35", sell: "0.40" },
  "CA/USDT": { buy: "8", sell: "9" },
  "BOT/USDT": { buy: "0.40", sell: "0.45" },
  "FLOW/USDT": { buy: "0.020", sell: "0.022" },
} as const;

export function demoSeedUnits(pair: AutoTradePair): bigint {
  return parseUnits(DEMO_SEED_BASE, pair.base.decimals);
}

export function demoPrice(pairId: string, side: "buy" | "sell"): string {
  const prices = DEMO_PRICES[pairId as keyof typeof DEMO_PRICES];
  if (!prices) throw new Error("UNKNOWN_DEMO_PAIR");
  return prices[side];
}

function output(pair: AutoTradePair, side: "buy" | "sell", amountIn: bigint, price: string): bigint {
  const p = parsePrice(price);
  const gross = side === "buy"
    ? amountIn * 10n ** BigInt(pair.base.decimals) * p.den / (10n ** BigInt(pair.quote.decimals) * p.num)
    : amountIn * p.num * 10n ** BigInt(pair.quote.decimals) / (p.den * 10n ** BigInt(pair.base.decimals));
  return gross * BigInt(10_000 - DEMO_VENUE_FEE_BPS) / 10_000n;
}

export function demoOutput(pairId: string, side: "buy" | "sell", totalIn: bigint): bigint {
  const pair = pairById(pairId);
  if (!pair || totalIn <= 0n) throw new Error("INVALID_DEMO_AMOUNT");
  return output(pair, side, splitRouterFee(totalIn, ROUTER_V4_FEE_BPS_BDEX_V3).swapAmount, demoPrice(pairId, side));
}

export function demoEstimate(pairId: string, side: "buy" | "sell", totalIn: bigint) {
  const pair = pairById(pairId);
  if (!pair) throw new Error("UNKNOWN_DEMO_PAIR");
  const amountOut = demoOutput(pairId, side, totalIn);
  return {
    amountOut: formatUnits(amountOut, side === "buy" ? pair.base.decimals : pair.quote.decimals),
    price: demoPrice(pairId, side),
    venueFeeBps: DEMO_VENUE_FEE_BPS,
    routerFeeBps: ROUTER_V4_FEE_BPS_BDEX_V3,
  };
}

export function demoQuote(order: Order, now: number): Quote | null {
  if (order.spec.sandbox !== "DEMO" || (order.state !== "ARMED" && order.state !== "HOLDING")) return null;
  const side = order.state === "ARMED" ? "buy" : "sell";
  const pair = order.spec.pair;
  const total = side === "buy" ? order.spec.budgetQuote : order.acquiredBase;
  const amountIn = splitRouterFee(total, ROUTER_V4_FEE_BPS_BDEX_V3).swapAmount;
  const amountOut = output(pair, side, amountIn, demoPrice(pair.id, side));
  const block = 677000 + order.version + (side === "sell" ? 1 : 0);
  const route: ComparedRoute = {
    key: `deterministic-demo:${pair.id}:${side}:${amountIn}:${amountOut}`,
    venue: "Deterministic Demo · no chain",
    executionClass: "REGISTERED_EXECUTABLE",
    routerId: pair.routerId,
    router: M.bdexV3Router.toLowerCase(),
    factory: M.bdexV3Factory.toLowerCase(),
    pool: `scripted-demo-${pair.id}-${side}`,
    wrappedNative: M.wbot.toLowerCase(),
    caller: ROUTER_V4.toLowerCase(),
    path: legTokens(pair, side).map((a) => a.toLowerCase()),
    amountIn,
    amountOut,
    gasUnits: 100n,
    gasPriceWei: 1n,
    gasCostInOutput: null,
    priceImpactBps: 0,
    externalDirectionalFeeBps: DEMO_VENUE_FEE_BPS,
    feeMutable: false,
    registered: true,
    identityVerified: true,
    wrapperVerified: true,
    feeVerified: true,
    liquidityVerified: true,
    approvalVerified: true,
    block,
    rejections: [],
  };
  return {
    amountIn,
    amountOut,
    block,
    headBlock: block,
    fetchedAt: now,
    crossCheckOut: amountOut,
    priceImpactBps: 0,
    gasUnits: 100n,
gasPriceWei: 1n,
    route,
    quoteOnlyAlternatives: [],
  };
}
