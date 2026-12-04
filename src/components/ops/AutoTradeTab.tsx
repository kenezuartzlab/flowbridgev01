/** Ops AutoTrade: paper-only order ticket, durable history and honest monitoring. */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, RefreshCw, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CANARY_APPROVAL } from "@/lib/autotrade/canaryPreparation";
import { callAutoTrade as call } from "@/lib/autotrade/clientRequest";
import { AutoTradePaperForm } from "./AutoTradePaperForm";
import { AutoTradeOrderCard } from "./AutoTradeOrderCard";
import { percentToBps } from "@/lib/autotrade/paperForm";
import { opsPermissions } from "@/lib/autotrade/paperPermissions";
import type { AutoTradeOrderSummary, OrderAction, OrderGroup } from "@/lib/autotrade/orderPresentation";

const SUPER_ONLY = "Super admin only";
const input = "min-h-11 w-full rounded-lg border border-hairline bg-card px-3 py-2 text-sm";
const groupLabels: { value: OrderGroup; label: string }[] = [
  { value: "open", label: "Open Orders" },
  { value: "completed", label: "Filled / Completed" },
  { value: "history", label: "History" },
];

export function AutoTradeTab({ wallet }: { wallet: string }) {
  const [s, setS] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [preview, setPreview] = useState<any>(null);
  const [preparation, setPreparation] = useState<any>(null);
  const [infrastructure, setInfrastructure] = useState<any>(null);
  const [group, setGroup] = useState<OrderGroup>("open");
  const [pending, setPending] = useState<{ id: string; action: OrderAction } | null>(null);
  const [orderErrors, setOrderErrors] = useState<Record<string, string | null>>({});
  const [canary, setCanary] = useState({ maxBuyPrice: "", minSellPrice: "", slippagePercent: "0.5", expiresInMinutes: "60" });
  const load = useCallback(async () => {
    const result = await call(wallet);
    setS(result); setErr(null);
  }, [wallet]);
  useEffect(() => {
    let active = true;
    setS(null); setErr(null); setPreparation(null); setInfrastructure(null); setOrderErrors({});
    void call(wallet).then(result => { if (active) { setS(result); setErr(null); } }).catch(e => { if (active) setErr(e.message); });
    return () => { active = false; };
  }, [wallet]);
  useEffect(() => {
    const timer = setInterval(() => { void load().catch(e => setErr(e.message)); }, 30_000);
    return () => clearInterval(timer);
  }, [load]);
  useEffect(() => {
    if (!preparation) return;
    const timer = setTimeout(() => setPreparation(null), Math.max(0, preparation.expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [preparation]);
  const run = async (body: unknown) => { setErr(null); try { await call(wallet, body); await load(); } catch (e: any) { setErr(e.message); } };
  const orderAction = async (id: string, action: OrderAction) => {
    if (pending) return;
    setPending({ id, action }); setOrderErrors(prev => ({ ...prev, [id]: null }));
    try { await call(wallet, { action, id }); await load(); }
    catch (e: any) { setOrderErrors(prev => ({ ...prev, [id]: e.message })); }
    finally { setPending(null); }
  };
  const orders: AutoTradeOrderSummary[] = s?.orders ?? [];
  const counts = useMemo(() => ({
    open: orders.filter(o => o.group === "open").length,
    completed: orders.filter(o => o.group === "completed").length,
    history: orders.filter(o => o.group === "history").length,
  }), [orders]);
  const visible = orders.filter(o => o.group === group);
  if (!s) return <div className="space-y-2"><p role={err ? "alert" : "status"} className="text-sm text-muted">{err ?? "Loading AutoTrade…"}</p>{err && <Button type="button" variant="outline" className="min-h-11" onClick={() => { setErr(null); void load().catch(e => setErr(e.message)); }}>Retry AutoTrade</Button>}</div>;
  const perms = s.viewer?.permissions ?? opsPermissions(s.viewer?.role);
  return <div className="min-w-0 space-y-4">
    <section className="rounded-xl border border-primary/30 bg-primary/5 p-4" aria-label="Paper mode">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-xs font-bold uppercase tracking-wide text-primary">Paper simulation</p><h3 className="mt-1 font-semibold">No real money or wallet signing</h3></div><span className="rounded-full bg-secondary px-2.5 py-1 text-xs text-secondary-fg">Live {s.live ? "ON" : "OFF"} · Public {s.public ? "ON" : "OFF"}</span></div>
      <p className="mt-2 text-xs text-muted">Market paper uses read-only executable quotes and simulated receipts. Demo uses separate fictional prices and inventory. Neither places a real trade.</p>
    </section>
    {err && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{err}</p>}

    <section className="rounded-xl border border-hairline bg-card p-4" aria-live="polite">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h3 className="flex items-center gap-2 font-semibold"><Activity aria-hidden="true" />Monitoring {s.worker.online ? "online" : "offline"}</h3><p className="mt-1 text-xs text-muted">{s.worker.message}</p></div>
        <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${s.worker.online ? "bg-primary/10 text-primary" : "bg-destructive/10 text-destructive"}`}>{s.worker.status}</span>
      </div>
      <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
        <div><dt className="text-muted">Last real heartbeat</dt><dd>{s.worker.lease?.heartbeat_at ? new Date(s.worker.lease.heartbeat_at).toLocaleString() : "Never"}</dd></div>
        <div><dt className="text-muted">Next automatic check</dt><dd>{s.worker.nextCheckAt ? new Date(s.worker.nextCheckAt).toLocaleString() : "Unavailable while offline"}</dd></div>
        <div><dt className="text-muted">Last consensus</dt><dd>{s.worker.lastConsensus ?? "No recent worker evidence"}</dd></div>
        <div><dt className="text-muted">Observed cycle latency</dt><dd>p50 {s.worker.p50 ?? "—"} ms · p95 {s.worker.p95 ?? "—"} ms</dd></div>
      </dl>
      <Button type="button" variant="outline" size="sm" className="mt-3 min-h-11" onClick={() => void load().catch(e => setErr(e.message))}><RefreshCw aria-hidden="true" />Refresh orders and health</Button>
      <p className="mt-2 text-xs text-muted">Refresh is read-only. Check now on an order performs one execution attempt. Keeping this page open is not autonomous monitoring.</p>
    </section>

    <AutoTradePaperForm key={wallet} wallet={wallet} pairs={s.pairs} role={s.viewer?.role} permissions={perms} inventory={s.inventory ?? []} onCreated={load} />

    <section className="min-w-0 space-y-3" aria-label="Paper orders">
      <div className="flex items-center justify-between gap-2"><h3 className="font-semibold">Orders</h3><span className="text-xs text-muted">{perms.controlAllPaper ? "All Ops paper orders" : "Your paper orders only"}</span></div>
      <div className="grid grid-cols-3 gap-1 rounded-lg bg-secondary p-1">
        {groupLabels.map(item => <Button key={item.value} type="button" size="sm" variant={group === item.value ? "default" : "ghost"} className="min-h-11 px-2 text-xs" onClick={() => setGroup(item.value)}>{item.label} ({counts[item.value]})</Button>)}
      </div>
      {visible.length === 0 ? <p className="rounded-lg border border-dashed border-hairline p-6 text-center text-sm text-muted">No {groupLabels.find(item => item.value === group)?.label.toLowerCase()} yet.</p>
        : visible.map(order => <AutoTradeOrderCard key={order.id} order={order} pending={pending?.id === order.id ? pending.action : null} error={orderErrors[order.id] ?? null} onAction={action => void orderAction(order.id, action)} />)}
    </section>

    <details className="rounded-xl border border-hairline bg-card p-4">
      <summary className="min-h-11 cursor-pointer font-semibold">Advanced Ops, readiness and canary review</summary>
      <div className="space-y-5 pt-4">
        {s.readiness && <section className="space-y-2 border-b border-hairline pb-4 text-sm">
          <h3 className="font-semibold">Operational readiness · live OFF</h3>
          <ul className="space-y-1">{s.readiness.items.map((item: any) => <li key={item.key} className="flex flex-wrap justify-between gap-2"><span>{item.label}</span><span className="text-xs text-muted">{item.status.replaceAll("_", " ")}</span></li>)}</ul>
          <details><summary className="min-h-11 cursor-pointer text-xs">Bound-wallet acceptance</summary><ol className="list-decimal space-y-1 pl-5 text-xs text-muted">{s.readiness.acceptance.map((step: string) => <li key={step}>{step}</li>)}</ol></details>
          <Button variant="outline" className="min-h-11" disabled={!perms.infrastructure} title={perms.infrastructure ? undefined : SUPER_ONLY} onClick={async () => { setErr(null); try { const result = await call(wallet, { action: "validate_infrastructure" }); setInfrastructure(result.infrastructure); } catch (e: any) { setErr(e.message); } }}>Check configured infrastructure</Button>
          {infrastructure && <p className="text-xs text-muted">{infrastructure.status.replaceAll("_", " ")} · no signing requested</p>}
        </section>}
        <section className="space-y-2 border-b border-hairline pb-4 text-sm">
          <p><b>{CANARY_APPROVAL.status}</b> · 5 USDT equivalent · CA/BOT · one buy/sell cycle</p>
          <p className="text-muted">Gas approval pending · Order authorization pending · Dedicated account not provisioned</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {[["maxBuyPrice", "Canary buy at or below (BOT per CA)"], ["minSellPrice", "Canary sell at or above (BOT per CA)"], ["slippagePercent", "Canary max slippage (%)"], ["expiresInMinutes", "Proposed expiry (minutes)"]].map(([key, label]) => <label className="text-xs" key={key}>{label}<input className={input} inputMode="decimal" value={canary[key as keyof typeof canary]} onChange={e => { setPreparation(null); setCanary({ ...canary, [key as string]: e.target.value }); }} /></label>)}
          </div>
          <Button type="button" variant="outline" className="min-h-11" disabled={!perms.canaryReview} title={perms.canaryReview ? undefined : SUPER_ONLY} onClick={async () => { setPreparation(null); setErr(null); try { const j = await call(wallet, { action: "prepare_canary", maxBuyPrice: canary.maxBuyPrice, minSellPrice: canary.minSellPrice, slippageBps: percentToBps(canary.slippagePercent), expiresInMinutes: Number(canary.expiresInMinutes) }); setPreparation(j.preparation); } catch (e: any) { setErr(e.message); } }}>Prepare review ticket</Button>
          {preparation && <div className="space-y-1 text-xs text-muted">
            <p>Indicative cap: {preparation.indicativeBot} BOT · block {preparation.block} · {new Date(preparation.fetchedAt).toLocaleTimeString()}</p>
            <p>Proposed gas cap: {preparation.gasReserveBot} BOT / {preparation.gasReserveUsdt} USDT · approval pending</p>
            <p>Total proposed exposure: {preparation.totalExposureBot} BOT / {preparation.totalExposureUsdt} USDT</p>
            <p>{preparation.gasContingency} · local fork model, not dedicated-account simulation</p>
            <p>Buy max {preparation.ticket.maxBuyPrice ?? "not selected"} · sell min {preparation.ticket.minSellPrice ?? "not selected"} BOT per CA</p>
            <p>Review only · no order created · no guaranteed fill</p>
          </div>}
        </section>
        <section className="space-y-2 text-sm">
          <div className="flex flex-wrap items-center gap-2"><ShieldAlert aria-hidden="true" /><b>Emergency pause: {s.control?.emergency_paused ? "ON" : "OFF"}</b><Button type="button" variant="outline" className="min-h-11" disabled={!perms.emergency} title={perms.emergency ? undefined : SUPER_ONLY} onClick={() => run({ action: "emergency", paused: !s.control?.emergency_paused })}>{s.control?.emergency_paused ? "Resume monitoring" : "Pause all"}</Button></div>
          <b>Router V4 venues (live read)</b>
          {s.registry ? <><p className="break-all text-xs text-muted">Owner {s.registry.owner} · {s.registry.paused ? "paused" : "running"} · global fee {s.registry.globalFeeBps} bp</p>{s.registry.routers.map((r: any) => <p key={r.id} className="break-all text-xs">#{r.id} {r.name} ({r.type}) {r.active ? "active" : "inactive"} · {r.router}</p>)}</> : <p className="text-xs text-muted">Unavailable</p>}
          {s.candidates?.map((c: any) => <div key={c.key} className="border-t border-hairline pt-2 text-xs"><b>{c.name}</b> · {c.recommendation === "DO_NOT_REGISTER" ? "not recommended" : "optional"} — {c.evidence}<Button type="button" variant="outline" className="ml-2 min-h-11" disabled={!perms.registryPreview} title={perms.registryPreview ? undefined : SUPER_ONLY} onClick={async () => { try { const j = await call(wallet, { action: "registry_preview", key: c.key }); setPreview(j.preview); } catch (e: any) { setErr(e.message); } }}>Preview owner transaction</Button></div>)}
          {preview && <pre className="whitespace-pre-wrap break-all text-[11px] text-muted">{JSON.stringify(preview, null, 1)}</pre>}
          <p className="text-xs text-muted">Registry changes are disabled; previews are for owner review only.</p>
        </section>
      </div>
    </details>
  </div>;
}
