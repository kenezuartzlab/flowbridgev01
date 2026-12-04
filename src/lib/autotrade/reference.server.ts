import { formatUnits } from "viem";
import { exactUnits, type PaperQuoteEstimate } from "./paperForm";
import { pairById } from "./config";
import { splitRouterFee } from "./engine";
import { ROUTER_V4_FEE_BPS_BDEX_V3 } from "./config";
import { quoteLeg } from "./quotes.server";
import type { PaperReference } from "./paperForm";

/** Indicative net sell reference, not a target, order or independence attestation. */
export async function readPaperReference(pairId: string): Promise<PaperReference> {
  const pair = pairById(pairId), bot = pairById("BOT/USDT");
  if (!pair || !bot) throw new Error("Select a supported pair.");
  const unit = 10n ** BigInt(pair.base.decimals);
  const [quote, rate] = await Promise.all([
    quoteLeg(pair, "sell", splitRouterFee(unit, ROUTER_V4_FEE_BPS_BDEX_V3).swapAmount),
    pair.quote.symbol === "BOT" ? quoteLeg(bot, "sell", splitRouterFee(10n ** 18n, ROUTER_V4_FEE_BPS_BDEX_V3).swapAmount) : Promise.resolve(null),
  ]);
  if (quote.amountOut <= 0n || (rate && rate.amountOut <= 0n)) throw new Error("Reference unavailable.");
  const fetchedAt = Math.min(quote.fetchedAt, rate?.fetchedAt ?? quote.fetchedAt);
  return { pair: pair.id, price: formatUnits(quote.amountOut, pair.quote.decimals),
    inverse: formatUnits(10n ** BigInt(pair.quote.decimals + 18) / quote.amountOut, 18),
    usdtPerBot: rate ? formatUnits(rate.amountOut, 6) : null, fetchedAt, expiresAt: fetchedAt + 15_000, block: quote.block };
}

/** Exact-input registered-route estimate for the reviewed amount; never a target or fill. */
export async function readPaperQuote(pairId: string, side: "buy" | "sell", amount: string): Promise<PaperQuoteEstimate> {
  const pair = pairById(pairId);
  if (!pair) throw new Error("Select a supported pair.");
  const input = side === "buy" ? pair.quote : pair.base;
  const output = side === "buy" ? pair.base : pair.quote;
  const total = exactUnits(amount, input.decimals, "Amount");
  if (total <= 0n) throw new Error("Amount must be greater than zero.");
  const quote = await quoteLeg(pair, side, splitRouterFee(total, ROUTER_V4_FEE_BPS_BDEX_V3).swapAmount);
  if (quote.amountOut <= 0n) throw new Error("Quote unavailable.");
  const priceUnits = side === "buy"
    ? quote.amountIn * 10n ** BigInt(pair.base.decimals + 18) / (quote.amountOut * 10n ** BigInt(pair.quote.decimals))
    : quote.amountOut * 10n ** BigInt(pair.base.decimals + 18) / (quote.amountIn * 10n ** BigInt(pair.quote.decimals));
  if (priceUnits <= 0n) throw new Error("Quote price unavailable.");
  return {
    pair: pair.id,
    side,
    amountIn: formatUnits(total, input.decimals),
    amountOut: formatUnits(quote.amountOut, output.decimals),
    price: formatUnits(priceUnits, 18),
    inverse: formatUnits(10n ** 36n / priceUnits, 18),
    inputSymbol: input.symbol,
    outputSymbol: output.symbol,
    route: quote.route?.venue ?? pair.venue,
    block: quote.block,
    fetchedAt: quote.fetchedAt,
    expiresAt: quote.fetchedAt + 15_000,
  };
}