import { useEffect, useMemo, useRef, useState } from "react";
import { FlaskConical, RefreshCw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AutoTradeRequestError, callAutoTrade } from "@/lib/autotrade/clientRequest";
import { budgetEquivalent, buildPaperRequest, equivalentBudget, exactUnits, initialPaperDraft, paperCreateBody, paperFieldErrors, type PaperCreateBody, type PaperDraft, type PaperField, type PaperQuoteEstimate, type PaperReference } from "@/lib/autotrade/paperForm";
import { opsPermissions, type OpsPermissions } from "@/lib/autotrade/paperPermissions";
import { pairById } from "@/lib/autotrade/config";
import { demoEstimate } from "@/lib/autotrade/demo";
import { displayAmount } from "@/lib/autotrade/orderPresentation";
import type { AutoTradeOrderType, PaperSandbox } from "@/lib/autotrade/engine";

const input = "min-h-11 w-full min-w-0 rounded-md border border-hairline bg-card px-3 py-2 text-sm";
const typeLabels: { value: AutoTradeOrderType; label: string }[] = [
  { value: "LIMIT_BUY", label: "Limit Buy" },
  { value: "LIMIT_SELL", label: "Limit Sell" },
  { value: "AUTO", label: "Auto Buy & Sell" },
];
export function roleNotice(role: string | undefined, p: OpsPermissions): string {
  if (role === "super_admin") return "Super admin · bound wallet matched. You can create paper orders and use every Ops control.";
  if (p.createPaper) return "Operator · bound wallet matched. You can create and manage your own paper orders. Emergency, infrastructure and registry controls remain super-admin only.";
  return "This account has no AutoTrade Ops role. Ask a super admin to add your verified email in Control Panel (/sets) → Admins & Operators.";
}
type Inventory = { pair: string; sandbox: PaperSandbox; available: string; seed: string; base: string };

export function AutoTradePaperForm({ wallet, pairs, role, permissions, inventory, onCreated }: {
  wallet: string; pairs: string[]; role?: string; permissions?: OpsPermissions; inventory: Inventory[]; onCreated: () => Promise<void>;
}) {
  const perms = permissions ?? opsPermissions(role);
  const [draft, setDraft] = useState<PaperDraft>(() => initialPaperDraft("CA/BOT", "LIMIT_BUY", "MARKET"));
  const [reference, setReference] = useState<PaperReference | null>(null);
  const [referenceError, setReferenceError] = useState<string | null>(null);
  const [estimate, setEstimate] = useState<PaperQuoteEstimate | null>(null);
  const [estimateError, setEstimateError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [estimating, setEstimating] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [review, setReview] = useState<PaperCreateBody | null>(null);
  const [busy, setBusy] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const referenceGeneration = useRef(0);
  const lock = useRef(false);
  const unknownResult = useRef(false);
  const notice = useRef<HTMLParagraphElement>(null);
  const type = (draft["orderType"] ?? "LIMIT_BUY") as AutoTradeOrderType;
  const sandbox = (draft["sandbox"] ?? "MARKET") as PaperSandbox;
  const pair = pairById(draft["pair"] ?? "CA/BOT");
  const quote = pair?.quote.symbol ?? "BOT", base = pair?.base.symbol ?? "CA";
  const side = type === "LIMIT_SELL" ? "sell" : "buy";
  const storageKey = `autotrade-paper-request:${wallet.toLowerCase()}`;
  const available = inventory.find((item) => item.pair === pair?.id && item.sandbox === sandbox);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(storageKey);
      if (raw) {
        const saved = paperCreateBody.parse(JSON.parse(raw));
        if (saved.requestId) {
          setReview(saved); setDraft(initialPaperDraft(saved.pair, saved.orderType, saved.sandbox)); setAttempted(true); unknownResult.current = true;
          setError("A previous paper request has an unknown result. Refresh orders or retry this unchanged request to check it safely.");
        }
      }
    } catch { /* Invalid local drafts cannot authorize a request. */ }
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, [storageKey]);

  const freshReference = reference !== null && reference.pair === pair?.id && reference.expiresAt > now;
  const edit = (key: string, value: string) => {
    setDraft(prev => ({ ...prev, [key]: value }));
    setReview(null); setEstimate(null); setEstimateError(null); setError(null); setSuccess(null);
  };
  const reset = (pairId = draft["pair"], orderType = type, nextSandbox = sandbox) => {
    setDraft(initialPaperDraft(pairId, orderType, nextSandbox));
    setReview(null); setEstimate(null); setEstimateError(null); setReference(null); setError(null); setSuccess(null);
  };
  const readReference = async () => {
    if (reading || !pair || !perms.createPaper || sandbox === "DEMO") return;
    const generation = ++referenceGeneration.current;
    setReading(true); setReferenceError(null); setReference(null);
    try {
      const result = await callAutoTrade(wallet, { action: "paper_reference", pair: pair.id });
      if (generation === referenceGeneration.current) setReference(result.reference);
    } catch (e) {
      if (generation === referenceGeneration.current) setReferenceError(e instanceof Error ? e.message : "Reference unavailable. Retry.");
    } finally { if (generation === referenceGeneration.current) setReading(false); }
  };
  useEffect(() => {
    setReference(null); setEstimate(null);
    if (sandbox === "MARKET") void readReference();
    return () => { referenceGeneration.current++; };
  }, [draft["pair"], sandbox]); // eslint-disable-line react-hooks/exhaustive-deps

  const amount = type === "LIMIT_SELL" ? draft["amountBase"] ?? "" : draft["budget"] ?? "";
  const reviewedAmount = useMemo(() => {
    if (type === "LIMIT_SELL") return amount;
    if (draft["budgetUnit"] === "USDT_EQUIVALENT") {
      try { return freshReference && reference?.usdtPerBot ? equivalentBudget(amount, reference.usdtPerBot) : ""; } catch { return ""; }
    }
    return amount;
  }, [amount, draft, freshReference, reference, type]);
  const freshEstimate = (() => {
    if (!estimate || !pair || estimate.pair !== pair.id || estimate.side !== side || estimate.expiresAt <= now) return false;
    try {
      const decimals = side === "buy" ? pair.quote.decimals : pair.base.decimals;
      return exactUnits(estimate.amountIn, decimals, "Estimate") === exactUnits(reviewedAmount, decimals, "Amount");
    } catch { return false; }
  })();

  const readEstimate = async () => {
    if (!pair || estimating || !perms.createPaper || !reviewedAmount) return;
    setEstimating(true); setEstimateError(null); setEstimate(null);
    try {
      const total = exactUnits(reviewedAmount, side === "buy" ? pair.quote.decimals : pair.base.decimals, "Amount");
      if (sandbox === "DEMO") {
        const demo = demoEstimate(pair.id, side, total);
        const fetchedAt = Date.now();
        setEstimate({
          pair: pair.id, side, amountIn: reviewedAmount, amountOut: demo.amountOut, price: demo.price, inverse: "0",
          inputSymbol: side === "buy" ? pair.quote.symbol : pair.base.symbol,
          outputSymbol: side === "buy" ? pair.base.symbol : pair.quote.symbol,
          route: "Deterministic Demo · no chain", block: 0, fetchedAt, expiresAt: fetchedAt + 60_000,
        });
      } else {
        const result = await callAutoTrade(wallet, { action: "paper_quote", pair: pair.id, side, amount: reviewedAmount });
        setEstimate(result.estimate);
      }
    } catch (e) { setEstimateError(e instanceof Error ? e.message : "Estimate unavailable. Retry."); }
    finally { setEstimating(false); }
  };

  let usdtEquivalent: string | null = null;
  try { if (freshReference && reference?.usdtPerBot && draft["budgetUnit"] !== "USDT_EQUIVALENT" && type !== "LIMIT_SELL" && amount) usdtEquivalent = budgetEquivalent(amount, reference.usdtPerBot); } catch { /* Inline validation handles invalid values. */ }
  const fieldErrors = paperFieldErrors(draft, reference, now, available?.available);
  const blocking = Object.entries(fieldErrors) as [PaperField, string][];
  const labels: Record<PaperField, string> = {
    budget: "Amount", amountBase: "Sell amount", maxBuyPrice: "Buy target", minSellPrice: "Sell target", stopPrice: "Stop price",
    slippagePercent: "Slippage", maxGasNative: "Gas limit", maxLoss: "Maximum loss", expiresInMinutes: "Expiry",
  };
  const prepare = () => {
    if (!perms.createPaper || blocking.length) return;
    if (!freshEstimate) { setEstimateError("Refresh the exact estimate for this amount before review."); return; }
    setError(null);
    try { setReview(buildPaperRequest(draft, reference, Date.now())); }
    catch (e) { setError(e instanceof Error ? e.message : "Check the order values."); requestAnimationFrame(() => notice.current?.focus()); }
  };
  const submit = async () => {
    if (lock.current || !review || success) return;
    lock.current = true; setBusy(true); setError(null);
    const request = { ...review, requestId: review.requestId ?? crypto.randomUUID() };
    setReview(request); setAttempted(true);
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(request));
      const result = await callAutoTrade(wallet, request);
      if (!result.ok || !result.id) throw new Error("No saved order confirmation returned. Refresh orders or retry this unchanged request.");
      sessionStorage.removeItem(storageKey);
      setSuccess(`${request.sandbox === "DEMO" ? "Demo" : "Market paper"} order ${String(result.id).slice(0, 8)} saved. No real trade was placed.`);
      try { await onCreated(); } catch { setError("Order saved, but the list could not refresh. Use Refresh orders; do not create it again."); }
    } catch (e) {
      if (e instanceof AutoTradeRequestError && [400, 401, 403, 409, 429].includes(e.status) && !unknownResult.current) {
        setAttempted(false); sessionStorage.removeItem(storageKey);
      } else unknownResult.current = true;
      setError(e instanceof Error ? e.message : "Paper request failed. Refresh orders before retrying.");
    } finally { setBusy(false); lock.current = false; requestAnimationFrame(() => notice.current?.focus()); }
  };
  const nextAction = !perms.createPaper ? roleNotice(role, perms)
    : blocking.length ? `Next: ${labels[blocking[0]![0]]} — ${blocking[0]![1]}${blocking.length > 1 ? ` (${blocking.length} fields need attention)` : ""}`
    : !freshEstimate ? "Next: refresh the exact estimate for this amount."
    : "Ready: review the simulation parameters. Nothing is saved until you confirm.";

  return <section className="space-y-4 rounded-xl border border-hairline bg-card p-4" aria-label="Create paper order">
    <div className="flex items-start justify-between gap-3">
      <div><h3 className="font-semibold">New order ticket</h3><p className="mt-1 text-xs text-muted">Review first. Prices and amounts are always entered by you.</p></div>
      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${sandbox === "DEMO" ? "bg-accent text-accent-fg" : "bg-primary/10 text-primary"}`}>
        {sandbox === "DEMO" ? <FlaskConical className="size-3.5" aria-hidden="true" /> : <ShieldCheck className="size-3.5" aria-hidden="true" />}
        {sandbox === "DEMO" ? "DEMO" : "PAPER"}
      </span>
    </div>
    <div className="grid grid-cols-2 rounded-lg bg-secondary p-1" aria-label="Order environment">
      {(["MARKET", "DEMO"] as const).map((value) => <Button key={value} type="button" variant={sandbox === value ? "default" : "ghost"} className="min-h-11" onClick={() => reset(draft["pair"], type, value)}>{value === "MARKET" ? "Market paper" : "Demo sandbox"}</Button>)}
    </div>
    <p className={`rounded-lg p-3 text-xs ${sandbox === "DEMO" ? "bg-accent text-accent-fg" : "bg-secondary text-secondary-fg"}`}>
      {sandbox === "DEMO" ? `Deterministic fictional prices and receipts. Includes ${available?.seed ?? "100"} ${base} seeded demo inventory per pair. Completely separate from market paper orders.` : "Live-market read-only quotes with simulated fills. No real money, signing, live trading, registry write, or public access."}
    </p>
    <div className="grid gap-1 sm:grid-cols-3" aria-label="Order type">
      {typeLabels.map((item) => <Button key={item.value} type="button" variant={type === item.value ? "default" : "outline"} className="min-h-11" onClick={() => reset(draft["pair"], item.value, sandbox)}>{item.label}</Button>)}
    </div>
    {role && <p role="status" className="text-xs text-muted">{roleNotice(role, perms)}</p>}

    {sandbox === "MARKET" && <div className="rounded-lg border border-hairline p-3 text-xs" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-2"><b>Executable route reference</b><Button type="button" size="sm" variant="outline" className="min-h-11" disabled={reading || !perms.createPaper} onClick={() => void readReference()}><RefreshCw className={reading ? "animate-spin" : ""} aria-hidden="true" />{reading ? "Reading…" : "Refresh"}</Button></div>
      {freshReference && reference ? <div className="mt-2 space-y-1"><p>1 {base} sell ≈ {reference.price} {quote} · inverse {reference.inverse} {base}/{quote}</p><p className="text-muted">Read {new Date(reference.fetchedAt).toLocaleString()} · block {reference.block} · expires {new Date(reference.expiresAt).toLocaleTimeString()}. This is not your target.</p></div> : <p className="mt-2 text-muted">{reading ? "Reading current route…" : "Reference unavailable or expired; no market price assumed."}</p>}
      {referenceError && <p className="mt-2 text-destructive">{referenceError}</p>}
    </div>}

    {!review && <form onSubmit={(event) => { event.preventDefault(); prepare(); }} noValidate className="space-y-4">
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <label className="min-w-0 text-xs font-medium">Pair<select className={input} value={draft["pair"] ?? "CA/BOT"} onChange={(event) => reset(event.target.value, type, sandbox)}>{pairs.map((p) => <option key={p}>{p}</option>)}</select></label>
        {type !== "LIMIT_SELL" && quote === "BOT" && <label className="min-w-0 text-xs font-medium">Amount unit<select className={input} value={draft["budgetUnit"] ?? "QUOTE"} onChange={(event) => { edit("budgetUnit", event.target.value); setDraft(prev => ({ ...prev, budget: "" })); }}><option value="QUOTE">BOT</option><option value="USDT_EQUIVALENT">USDT equivalent</option></select></label>}
        {type === "LIMIT_SELL" ? <label className="min-w-0 text-xs font-medium">Amount ({base})<input className={input} name="amountBase" inputMode="decimal" autoComplete="off" value={amount} onChange={(event) => edit("amountBase", event.target.value)} aria-invalid={fieldErrors.amountBase ? true : undefined} />{fieldErrors.amountBase && <span className="mt-1 block text-destructive">{fieldErrors.amountBase}</span>}<span className="mt-1 block text-muted">Available: {available?.available ?? "0"} {base} · {sandbox === "DEMO" ? "seeded demo" : "retained market paper"} inventory</span></label>
          : <label className="min-w-0 text-xs font-medium">Amount ({draft["budgetUnit"] === "USDT_EQUIVALENT" ? "USDT equivalent" : quote})<input className={input} name="budget" inputMode="decimal" autoComplete="off" value={amount} onChange={(event) => edit("budget", event.target.value)} aria-invalid={fieldErrors.budget ? true : undefined} />{fieldErrors.budget && <span className="mt-1 block text-destructive">{fieldErrors.budget}</span>}{usdtEquivalent && <span className="mt-1 block text-muted">≈ {usdtEquivalent} USDT from the fresh reference; actual conversion is rechecked on save.</span>}</label>}
        {type !== "LIMIT_SELL" && <label className="min-w-0 text-xs font-medium">Buy at or below ({quote}/{base})<input className={input} name="maxBuyPrice" inputMode="decimal" autoComplete="off" placeholder="Your price" value={draft["maxBuyPrice"] ?? ""} onChange={(event) => edit("maxBuyPrice", event.target.value)} aria-invalid={fieldErrors.maxBuyPrice ? true : undefined} />{fieldErrors.maxBuyPrice && <span className="mt-1 block text-destructive">{fieldErrors.maxBuyPrice}</span>}</label>}
        {type !== "LIMIT_BUY" && <label className="min-w-0 text-xs font-medium">Sell at or above ({quote}/{base})<input className={input} name="minSellPrice" inputMode="decimal" autoComplete="off" placeholder="Your price" value={draft["minSellPrice"] ?? ""} onChange={(event) => edit("minSellPrice", event.target.value)} aria-invalid={fieldErrors.minSellPrice ? true : undefined} />{fieldErrors.minSellPrice && <span className="mt-1 block text-destructive">{fieldErrors.minSellPrice}</span>}</label>}
      </div>
      <div className="rounded-lg border border-hairline p-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><b className="text-sm">Estimated {side === "buy" ? "received" : "proceeds"}</b><p className="text-xs text-muted">Exact amount, {sandbox === "DEMO" ? "scripted demo quote" : "fresh executable route quote"}</p></div><Button type="button" variant="outline" size="sm" className="min-h-11" disabled={estimating || !reviewedAmount || !perms.createPaper || (draft["budgetUnit"] === "USDT_EQUIVALENT" && !freshReference)} onClick={() => void readEstimate()}><RefreshCw className={estimating ? "animate-spin" : ""} aria-hidden="true" />{estimating ? "Quoting…" : "Refresh estimate"}</Button></div>
        {estimate && <div className="mt-2 text-sm"><b title={`${estimate.amountOut} ${estimate.outputSymbol}`}>{displayAmount(estimate.amountOut)} {estimate.outputSymbol}</b><p className="mt-1 break-words text-xs text-muted">{estimate.amountIn} {estimate.inputSymbol} · {estimate.price} {quote}/{base} · {estimate.route} · {sandbox === "DEMO" ? "fictional" : `block ${estimate.block}`} · read {new Date(estimate.fetchedAt).toLocaleString()}</p></div>}
        {estimateError && <p role="alert" className="mt-2 text-xs text-destructive">{estimateError}</p>}
      </div>
      <details className="rounded-lg border border-hairline p-3">
        <summary className="min-h-11 cursor-pointer text-sm font-medium">Advanced simulation limits</summary>
        <div className="grid gap-3 pt-3 sm:grid-cols-2">
          <label className="text-xs">Slippage (%)<input className={input} inputMode="decimal" value={draft["slippagePercent"] ?? ""} onChange={(event) => edit("slippagePercent", event.target.value)} />{fieldErrors.slippagePercent && <span className="text-destructive">{fieldErrors.slippagePercent}</span>}</label>
          <label className="text-xs">Gas limit per leg (BOT, simulation)<input className={input} inputMode="decimal" value={draft["maxGasNative"] ?? ""} onChange={(event) => edit("maxGasNative", event.target.value)} />{fieldErrors.maxGasNative && <span className="text-destructive">{fieldErrors.maxGasNative}</span>}</label>
          {type === "AUTO" && <label className="text-xs">Optional stop below ({quote}/{base})<input className={input} inputMode="decimal" placeholder="None" value={draft["stopPrice"] ?? ""} onChange={(event) => edit("stopPrice", event.target.value)} />{fieldErrors.stopPrice && <span className="text-destructive">{fieldErrors.stopPrice}</span>}</label>}
          {type !== "LIMIT_SELL" && <label className="text-xs">Maximum loss ({quote}, blank = full budget)<input className={input} inputMode="decimal" placeholder="Full budget" value={draft["maxLoss"] ?? ""} onChange={(event) => edit("maxLoss", event.target.value)} />{fieldErrors.maxLoss && <span className="text-destructive">{fieldErrors.maxLoss}</span>}</label>}
          <label className="text-xs">Expiry (minutes)<input className={input} inputMode="numeric" value={draft["expiresInMinutes"] ?? ""} onChange={(event) => edit("expiresInMinutes", event.target.value)} />{fieldErrors.expiresInMinutes && <span className="text-destructive">{fieldErrors.expiresInMinutes}</span>}<span className="mt-1 block text-muted">Default 60. GTC is not safely supported.</span></label>
        </div>
      </details>
      <p id="paper-next-action" role="status" aria-live="polite" className={`break-words text-sm ${blocking.length || !perms.createPaper ? "font-medium text-destructive" : "text-muted"}`}>{nextAction}</p>
      <Button type="submit" className="min-h-11 w-full sm:w-auto" aria-describedby="paper-next-action" disabled={!perms.createPaper || blocking.length > 0}>Review {sandbox === "DEMO" ? "demo" : "paper"} order</Button>
    </form>}

    {review && <div className="space-y-3 text-sm">
      <h4 className="font-semibold">Review {review.sandbox === "DEMO" ? "deterministic demo" : "market paper"} order</h4>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 break-words rounded-lg bg-secondary p-3 text-secondary-fg">
        <dt>Type</dt><dd>{typeLabels.find((item) => item.value === review.orderType)?.label}</dd><dt>Pair</dt><dd>{review.pair}</dd>
        {review.orderType === "LIMIT_SELL" ? <><dt>Sell amount</dt><dd>{review.amountBase} {base}</dd></> : <><dt>Amount</dt><dd>{review.reviewedBudget ?? review.budget} {quote}{review.budgetUnit === "USDT_EQUIVALENT" ? ` (from ${review.budget} USDT equivalent)` : ""}</dd></>}
        {review.maxBuyPrice && <><dt>Buy ≤</dt><dd>{review.maxBuyPrice} {quote}/{base}</dd></>}
        {review.minSellPrice && <><dt>Sell ≥</dt><dd>{review.minSellPrice} {quote}/{base}</dd></>}
        <dt>Estimate</dt><dd title={estimate ? `${estimate.amountOut} ${estimate.outputSymbol}` : undefined}>{estimate ? displayAmount(estimate.amountOut) : "Expired"} {estimate?.outputSymbol ?? ""}</dd>
        <dt>Slippage</dt><dd>{review.slippageBps / 100}%</dd><dt>Gas / leg</dt><dd>{review.maxGasNative} BOT simulation limit</dd>
        <dt>Expiry</dt><dd>{review.expiresInMinutes} minutes from save · no GTC</dd>
      </dl>
      <p className="text-xs text-muted">Simulation only. The separate approved 5 USDT-equivalent live canary cap is not an order and is not used here.</p>
      <div className="flex flex-wrap gap-2">
        {!success && <Button type="button" className="min-h-11" disabled={busy || !freshEstimate} onClick={() => void submit()}>{busy ? "Saving…" : attempted ? "Retry same request" : "Confirm simulated order"}</Button>}
        {!attempted && <Button type="button" variant="outline" className="min-h-11" onClick={() => setReview(null)}>Edit</Button>}
        {!freshEstimate && !success && <Button type="button" variant="outline" className="min-h-11" onClick={() => { setReview(null); void readEstimate(); }}>Refresh expired estimate</Button>}
        {success && <Button type="button" variant="outline" className="min-h-11" onClick={() => { reset(); setAttempted(false); unknownResult.current = false; }}>New order</Button>}
        {attempted && <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={async () => { try { await onCreated(); } catch { setError("Could not refresh orders. Check your session and connection."); } }}>Refresh orders</Button>}
      </div>
    </div>}
    <p ref={notice} tabIndex={-1} role={error ? "alert" : "status"} aria-live="polite" className={`min-h-5 break-words text-sm ${error ? "text-destructive" : "text-muted"}`}>{error ?? success ?? (busy ? "Saving… Keep this page open." : "")}</p>
  </section>;
}
