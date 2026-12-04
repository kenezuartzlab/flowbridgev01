import { useState } from "react";
import { Activity, Ban, CheckCircle2, Clock3, Pause, Play, ReceiptText, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { displayAmount, type AutoTradeOrderSummary, type OrderAction } from "@/lib/autotrade/orderPresentation";

const typeLabel = { AUTO: "Auto Buy & Sell", LIMIT_BUY: "Limit Buy", LIMIT_SELL: "Limit Sell" } as const;
const dateTime = (value: string | null) => value ? new Date(value).toLocaleString() : "Never";
const actionLabel = (action: OrderAction, order: AutoTradeOrderSummary) => {
  if (action === "tick") return order.expiredPendingSync ? "Sync expiry" : order.state.includes("SUBMITTED") ? "Check receipt" : "Check now";
  if (action === "pause") return "Pause";
  if (action === "resume") return "Resume";
  return "Cancel";
};

export function AutoTradeOrderCard({ order, pending, error, onAction }: {
  order: AutoTradeOrderSummary;
  pending: OrderAction | null;
  error: string | null;
  onAction: (action: OrderAction) => void;
}) {
  const [showTechnical, setShowTechnical] = useState(false);
  const demo = order.sandbox === "DEMO";
  return <article className="min-w-0 rounded-xl border border-hairline bg-card p-4 shadow-sm" aria-label={`${typeLabel[order.orderType]} ${order.pair}, ${order.status}`}>
    <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="font-semibold">{order.pair}</h4>
          <span className="rounded-full bg-secondary px-2 py-0.5 text-xs text-secondary-fg">{typeLabel[order.orderType]}</span>
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${demo ? "bg-accent text-accent-fg" : "bg-primary/10 text-primary"}`}>{demo ? "DEMO SANDBOX" : "PAPER"}</span>
        </div>
        <p className="mt-1 text-xs text-muted">#{order.id.slice(0, 8)} · created {dateTime(order.createdAt)}</p>
      </div>
      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${order.state === "FAILED" ? "bg-destructive/10 text-destructive" : "bg-secondary text-secondary-fg"}`}>{order.status}</span>
    </div>

    <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-3 text-sm">
      {order.orderType !== "LIMIT_SELL" && <div><dt className="text-xs text-muted">Amount</dt><dd className="font-medium">{displayAmount(order.budget)} {order.quote}</dd></div>}
      {order.orderType === "LIMIT_SELL" && <div><dt className="text-xs text-muted">Sell amount</dt><dd className="font-medium">{displayAmount(order.amountBase)} {order.base}</dd></div>}
      {order.maxBuyPrice && <div><dt className="text-xs text-muted">Buy target</dt><dd>≤ {displayAmount(order.maxBuyPrice)} {order.quote}/{order.base}</dd></div>}
      {order.minSellPrice && <div><dt className="text-xs text-muted">Sell target</dt><dd>≥ {displayAmount(order.minSellPrice)} {order.quote}/{order.base}</dd></div>}
      <div><dt className="text-xs text-muted">Current executable price</dt><dd>{order.currentPrice ? `${order.currentPrice} ${order.quote}/${order.base}` : "No fresh quote recorded"}</dd></div>
      <div><dt className="text-xs text-muted">Last checked</dt><dd>{dateTime(order.lastCheckedAt)}</dd></div>
      <div><dt className="text-xs text-muted">Expiry</dt><dd>{dateTime(order.expiresAt)}</dd></div>
      <div><dt className="text-xs text-muted">Route</dt><dd className="break-words">{order.route ?? "Not quoted yet"}{order.routeBlock ? ` · block ${order.routeBlock}` : ""}</dd></div>
      {order.lastReason && <div><dt className="text-xs text-muted">Last result</dt><dd className="break-words">{order.lastReason.replaceAll("_", " ")}</dd></div>}
    </dl>

    {order.retainedExposure && <p role="note" className="mt-3 rounded-lg border border-hairline bg-secondary p-3 text-sm text-secondary-fg">This order stopped monitoring, but its {displayAmount(order.acquiredBase)} {order.base} paper inventory is retained and available for a separate Limit Sell. No sale was forced.</p>}
    {demo && <p className="mt-3 text-xs text-muted">Scripted demo prices and receipts only. This order never reads the market and has no value.</p>}

    {order.legs.length > 0 && <section className="mt-4 space-y-2" aria-label="Simulated fills">
      <h5 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted"><ReceiptText className="size-3.5" aria-hidden="true" /> Simulated fills and fees</h5>
      {order.legs.map((leg) => <div key={`${leg.side}-${leg.txHash}`} className="rounded-lg bg-secondary/60 p-3 text-xs text-secondary-fg">
        <div className="flex flex-wrap justify-between gap-2"><b>{leg.side === "buy" ? "Bought" : "Sold"}</b><span>{leg.confirmed ? <CheckCircle2 className="inline size-3.5" aria-label="Confirmed" /> : "Pending receipt"}</span></div>
        <p className="mt-1">Input {displayAmount(leg.amountIn)} {leg.inputSymbol} · {leg.confirmed ? "received" : "minimum"} {displayAmount(leg.actualOut ?? leg.minOut)} {leg.outputSymbol}</p>
        <p className="mt-1 text-muted">Router fee {displayAmount(leg.routerFee)} {leg.feeSymbol}{demo ? " · scripted venue fee 0.30%" : ""} · synthetic paper receipt, not a chain transaction</p>
      </div>)}
      {order.proceedsQuote !== "0" && <p className="text-sm">Proceeds: <b>{displayAmount(order.proceedsQuote)} {order.quote}</b>{order.pnlQuote !== null ? ` · simulated P&L ${order.pnlQuote} ${order.quote}` : ""}</p>}
    </section>}

    <div className="mt-4 flex flex-wrap gap-2" aria-label="Order actions">
      {order.actions.map((action) => <Button key={action} type="button" size="sm" variant={action === "cancel" ? "ghost" : "outline"} className="min-h-11" disabled={pending !== null} onClick={() => onAction(action)}>
        {action === "tick" ? <RefreshCw className={pending === action ? "animate-spin" : ""} aria-hidden="true" /> : action === "pause" ? <Pause aria-hidden="true" /> : action === "resume" ? <Play aria-hidden="true" /> : <Ban aria-hidden="true" />}
        {pending === action ? "Working…" : actionLabel(action, order)}
      </Button>)}
      {order.actions.length === 0 && <span className="text-xs text-muted">Terminal order · no monitoring actions</span>}
    </div>
    <p role={error ? "alert" : "status"} aria-live="polite" className={`mt-2 min-h-5 break-words text-xs ${error ? "text-destructive" : "text-muted"}`}>{error ?? (pending ? "Saving the verified paper transition…" : "")}</p>

    <details className="mt-3 border-t border-hairline pt-3 text-xs">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2"><Activity className="size-3.5" aria-hidden="true" /> Progress timeline</summary>
      <ol className="mt-2 space-y-2 border-l border-hairline pl-4">
        {order.timeline.map((item, index) => <li key={`${item.at}-${index}`}><span className="font-medium">{item.label}</span><br /><time className="text-muted" dateTime={item.at}>{dateTime(item.at)}</time></li>)}
      </ol>
      <Button type="button" variant="link" className="mt-2 min-h-11 px-0 text-xs" onClick={() => setShowTechnical(value => !value)}>{showTechnical ? "Hide" : "Show"} technical state</Button>
      {showTechnical && <p className="font-mono text-muted">{order.state} · versioned durable paper order · {order.id}</p>}
    </details>
    <p className="mt-2 flex items-center gap-1.5 text-xs text-muted"><Clock3 className="size-3.5" aria-hidden="true" /> Manual checks and autonomous worker checks are recorded separately.</p>
  </article>;
}
