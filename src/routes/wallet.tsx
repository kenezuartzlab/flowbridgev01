import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { WagmiProvider } from "wagmi";
import { useAccount, useChainId, useSwitchChain } from "wagmi";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  Copy,
  ExternalLink,
  RefreshCw,
  Send,
} from "lucide-react";
import { wagmiConfig } from "@/lib/wagmi";
import { SignInButton } from "@/components/auth/SignInButton";
import { AppTopBar } from "@/components/layout/AppTopBar";
import { HeroCard } from "@/components/layout/HeroCard";
import { getPage, pageLabel, useAppConfig } from "@/lib/config/appConfig";
import { BottomNav } from "@/components/nav/BottomNav";
import { TokenIcon } from "@/components/TokenIcon";
import { KitIcon } from "@/components/kit/KitIcon";
import { formatUsd, formatBalance4 } from "@/lib/format";
import { fetchPortfolio, type Portfolio } from "@/lib/wallet/portfolio";
import {
  DEFAULT_WALLET_NETWORK,
  WALLET_NETWORKS,
  findWalletNetwork,
} from "@/lib/wallet/networks";
import { SendModal } from "@/components/wallet/SendModal";
import { ReceiveModal } from "@/components/wallet/ReceiveModal";
import { useAccountData } from "@/lib/app/useAccountData";

export const Route = createFileRoute("/wallet")({
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Wallet — FlowBridge" },
      {
        name: "description",
        content:
          "FlowBridge auto-detects your connected network and shows live balances, USD values, send and receive, plus a filterable swap, bridge and transfer history.",
      },
      { property: "og:title", content: "Wallet — FlowBridge" },
      { property: "og:description", content: "FlowBridge auto-detects your connected network and shows live balances, USD values, send and receive, plus a filterable swap, bridge and transfer history." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://flowbridge.space/wallet" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://flowbridge.space/wallet" }],
  }),
  component: WalletRoute,
});

function WalletRoute() {
  return (
    <WagmiProvider config={wagmiConfig}>
      <WalletPage />
    </WagmiProvider>
  );
}

function timeAgo(ts: number) {
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  return `${Math.round(m / 60)}h ago`;
}

function statusTone(status: string) {
  const s = (status || "").toLowerCase();
  if (s.includes("fail") || s.includes("revert") || s.includes("error"))
    return "border-destructive/30 bg-destructive/10 text-destructive";
  if (s.includes("pend") || s.includes("progress") || s.includes("wait"))
    return "border-warning/30 bg-warning/10 text-warning";
  return "border-success/30 bg-success/10 text-success";
}

function formatDirection(direction: string) {
  if (!direction) return "";
  const parts = direction.replace(/_TO_/g, "_").replace(/^TO_/, "").split("_").filter(Boolean);
  return parts.length >= 2 ? `${parts[0]} → ${parts[parts.length - 1]}` : direction;
}

const TYPE_FILTERS = ["ALL", "SWAP", "BRIDGE", "SEND", "RECEIVE"] as const;
type TypeFilter = (typeof TYPE_FILTERS)[number];

const RANGE_FILTERS = [
  { key: "ALL", label: "All time", days: 0 },
  { key: "7D", label: "7 days", days: 7 },
  { key: "30D", label: "30 days", days: 30 },
  { key: "90D", label: "90 days", days: 90 },
  { key: "CUSTOM", label: "Custom", days: -1 },
] as const;
type RangeFilter = (typeof RANGE_FILTERS)[number]["key"];

function WalletPage() {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const { switchChainAsync } = useSwitchChain();
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [copied, setCopied] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [, setTick] = useState(0);

  // History filters
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("ALL");
  const [range, setRange] = useState<RangeFilter>("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const {
    user,
    authReady,
    transactions,
    loading: historyLoading,
    refresh: refreshHistory,
  } = useAccountData();

  const detected = findWalletNetwork(chainId);
  const network = portfolio?.network ?? detected ?? DEFAULT_WALLET_NETWORK;
  const unsupported = isConnected && !detected;

  const load = useCallback(async () => {
    if (!address) return;
    setLoading(true);
    setLoadError("");
    try {
      setPortfolio(await fetchPortfolio(address, chainId));
    } catch {
      setLoadError("Could not reach the network RPC. Check your connection and retry.");
    } finally {
      setLoading(false);
    }
  }, [address, chainId]);

  useEffect(() => {
    if (!address) {
      setPortfolio(null);
      return;
    }
    setPortfolio(null);
    void load();
  }, [address, chainId, load]);

  // Keep the "updated Xs ago" label honest without refetching.
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 15_000);
    return () => clearInterval(id);
  }, []);

  const copy = async () => {
    if (!address) return;
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard unavailable */
    }
  };

  const shortAddr = address ? `${address.slice(0, 6)}…${address.slice(-4)}` : "";
  const rows = portfolio?.rows ?? [];
  const held = useMemo(() => rows.filter((r) => r.amount > 0 || r.balanceFailed), [rows]);

  const filtered = useMemo(() => {
    const list = transactions ?? [];
    const preset = RANGE_FILTERS.find((r) => r.key === range)!;
    let start = 0;
    let end = Infinity;
    if (preset.days > 0) start = Date.now() - preset.days * 86_400_000;
    if (range === "CUSTOM") {
      if (fromDate) start = new Date(`${fromDate}T00:00:00`).getTime();
      if (toDate) end = new Date(`${toDate}T23:59:59`).getTime();
    }
    return list.filter((tx: any) => {
      const type = String(tx.tx_type ?? tx.txType ?? "SWAP").toUpperCase();
      if (typeFilter !== "ALL" && type !== typeFilter) return false;
      const created = tx.created_at ?? tx.createdAt;
      if (!created) return start === 0 && end === Infinity;
      const t = new Date(created).getTime();
      if (Number.isNaN(t)) return true;
      return t >= start && t <= end;
    });
  }, [transactions, typeFilter, range, fromDate, toDate]);

  const recent = useMemo(() => filtered.slice(0, 12), [filtered]);

  const config = useAppConfig();
  const page = getPage(config, "wallet");
  const L = (slot: string, fallback: string) => pageLabel(config, "wallet", slot, fallback);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppTopBar
        eyebrow={
          page.hero.eyebrow ||
          (isConnected ? (detected ? detected.eyebrow : "Unsupported network") : "Multi-chain wallet")
        }
        title={page.hero.title || "Wallet"}
        avatar={user?.photoURL ?? null}
        initial={(user?.displayName || user?.email || "G").slice(0, 1).toUpperCase()}
        actions={
          <button
            type="button"
            onClick={() => {
              void load();
              void refreshHistory();
            }}
            disabled={!address || loading}
            aria-label="Refresh balances and history"
            className="grid h-10 w-10 place-items-center rounded-2xl border border-hairline bg-card text-muted transition-colors hover:border-primary/40 hover:text-foreground disabled:opacity-40"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        }
      />

      <main className="mx-auto max-w-2xl space-y-4 p-3 pb-24 sm:p-4">
        <HeroCard hero={page.hero} variant="wallet" className="p-5">
          <div className="relative flex items-center justify-between gap-2">
            <p className="font-mono text-[10px] font-black uppercase tracking-[0.18em] opacity-80">
              {L("portfolio", "Portfolio value")} · {network.label}
            </p>
            {isConnected && portfolio && !loading && (
              <p className="font-mono text-[9.5px] uppercase tracking-[0.06em] opacity-75">
                Updated {timeAgo(portfolio.fetchedAt)}
              </p>
            )}
            {isConnected && loading && (
              <p className="font-mono text-[9.5px] uppercase tracking-[0.06em] opacity-75">
                Refreshing…
              </p>
            )}
          </div>
          <div className="relative mt-2 flex flex-wrap items-end justify-between gap-3">
            <p className="font-mono text-[38px] font-black leading-none tabular-nums tracking-[-0.02em] sm:text-[44px]">
              {!isConnected ? "—" : loading && !portfolio ? "…" : formatUsd(portfolio?.totalUsd ?? 0)}
            </p>
            <Link
              to="/"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-foreground/20 px-3 font-mono text-[11px] font-black uppercase tracking-[0.1em] transition-colors hover:bg-foreground/30"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              Swap
            </Link>
          </div>

          {unsupported && (
            <div className="relative mt-2 space-y-2">
              <p className="flex items-start gap-1.5 font-mono text-[10.5px] leading-relaxed opacity-95">
                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                Your wallet is on a network FlowBridge does not track yet. Switch to a supported
                network to see balances and send.
              </p>
              <div className="flex flex-wrap gap-2">
                {WALLET_NETWORKS.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => void switchChainAsync({ chainId: n.id }).catch(() => {})}
                    className="fb-hero-tile inline-flex min-h-[34px] items-center px-3 font-mono text-[10px] font-black uppercase tracking-[0.08em]"
                  >
                    {n.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {isConnected && !unsupported && (portfolio?.partial || portfolio?.pricesPartial) && (
            <p className="relative mt-2 flex items-start gap-1.5 font-mono text-[10px] leading-relaxed opacity-90">
              <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
              {portfolio?.partial
                ? "Some balances could not be read from the network — this total is partial."
                : "Some tokens have no USD price right now, so they are excluded from the total."}
            </p>
          )}

          {isConnected && loadError && (
            <div className="relative mt-2 space-y-2">
              <p className="flex items-start gap-1.5 font-mono text-[10.5px] leading-relaxed opacity-95">
                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                {loadError}
              </p>
              <button
                type="button"
                onClick={() => void load()}
                className="fb-hero-tile inline-flex min-h-[34px] items-center gap-1.5 px-3 font-mono text-[10px] font-black uppercase tracking-[0.08em]"
              >
                <RefreshCw className="h-3 w-3" /> Retry
              </button>
            </div>
          )}

          {isConnected ? (
            <>
              <div className="relative mt-4 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSendOpen(true)}
                  disabled={!portfolio || unsupported}
                  className="fb-hero-tile inline-flex min-h-[46px] items-center justify-center gap-1.5 px-3 font-mono text-[11px] font-black uppercase tracking-[0.1em] disabled:opacity-40"
                >
                  <ArrowUpRight className="h-3.5 w-3.5" /> Send
                </button>
                <button
                  type="button"
                  onClick={() => setReceiveOpen(true)}
                  className="fb-hero-tile inline-flex min-h-[46px] items-center justify-center gap-1.5 px-3 font-mono text-[11px] font-black uppercase tracking-[0.1em]"
                >
                  <ArrowDownLeft className="h-3.5 w-3.5" /> Receive
                </button>
                <Link
                  to="/multisend"
                  data-testid="wallet-multisend-link"
                  className="fb-hero-tile col-span-2 inline-flex min-h-[46px] items-center justify-center gap-1.5 px-3 font-mono text-[11px] font-black uppercase tracking-[0.1em]"
                >
                  <Send className="h-3.5 w-3.5" /> MultiSend
                </Link>
              </div>

              <div className="relative mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={copy}
                  className="fb-hero-tile inline-flex min-h-[34px] items-center gap-1.5 px-3 font-mono text-[10.5px] font-black uppercase tracking-[0.08em]"
                >
                  {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {shortAddr}
                </button>
                <a
                  href={`${network.explorer}/address/${address}`}
                  target="_blank"
                  rel="noreferrer"
                  className="fb-hero-tile inline-flex min-h-[34px] items-center gap-1.5 px-3 font-mono text-[10.5px] font-black uppercase tracking-[0.08em]"
                >
                  Explorer <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </>
          ) : (
            <p className="relative mt-3 font-mono text-[10.5px] leading-relaxed opacity-90">
              Connect your wallet on the trade screen — FlowBridge detects your network
              automatically and shows those balances here.
            </p>
          )}
        </HeroCard>

        <section className="fb-surface overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-hairline px-4 py-3">
            <p className="fb-eyebrow">{L("holdings", "Holdings")} · {network.label}</p>
            {config.flags.showMarkets && (
            <Link
              to="/markets"
              className="font-mono text-[10px] font-black uppercase tracking-[0.1em] text-primary"
            >
              Markets
            </Link>
            )}
          </div>

          {!isConnected ? (
            <div className="p-4">
              <Link
                to="/"
                className="fb-glow inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-primary px-4 font-mono text-[11px] font-black uppercase tracking-[0.1em] text-primary-foreground"
              >
                Connect wallet <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : loading && !portfolio ? (
            <div className="space-y-2 p-4">
              {[0, 1, 2].map((i) => (
                <div key={i} className="fb-inset h-11 animate-pulse" />
              ))}
            </div>
          ) : held.length === 0 ? (
            <p className="p-4 font-mono text-[11px] leading-relaxed text-muted">
              No token balances found on {network.label} for this wallet.
            </p>
          ) : (
            <ul className="divide-y divide-hairline">
              {held.map((row) => (
                <li key={row.token.address} className="flex items-center gap-3 px-4 py-2.5">
                  <TokenIcon symbol={row.token.symbol} preset="md" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-[12px] font-black uppercase tracking-[0.06em]">
                      {row.token.symbol}
                    </p>
                    <p className="truncate font-mono text-[9.5px] uppercase tracking-[0.06em] text-muted">
                      {row.balanceFailed
                        ? "Balance unavailable"
                        : row.priceUsd > 0
                          ? formatUsd(row.priceUsd)
                          : "No price feed"}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-mono text-[12px] font-black tabular-nums">
                      {row.balanceFailed ? "—" : formatBalance4(row.amount)}
                    </p>
                    <p className="font-mono text-[9.5px] font-black tabular-nums text-muted">
                      {row.valueUsd > 0 ? formatUsd(row.valueUsd) : "—"}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="fb-surface overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-hairline px-4 py-3">
            <p className="fb-eyebrow">{L("history", "Transaction history")}</p>
            {config.flags.showActivity && (
            <Link
              to="/activity"
              className="font-mono text-[10px] font-black uppercase tracking-[0.1em] text-primary"
            >
              All activity
            </Link>
            )}
          </div>

          {user && (
            <div className="space-y-2 border-b border-hairline px-4 py-3">
              <div className="flex flex-wrap gap-1.5">
                {TYPE_FILTERS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTypeFilter(t)}
                    className={`rounded-full border px-2.5 py-1 font-mono text-[9.5px] font-black uppercase tracking-[0.08em] transition-colors ${
                      typeFilter === t
                        ? "border-primary/40 bg-primary/15 text-primary"
                        : "border-hairline text-muted hover:text-foreground"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {RANGE_FILTERS.map((r) => (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => setRange(r.key)}
                    className={`rounded-full border px-2.5 py-1 font-mono text-[9.5px] font-black uppercase tracking-[0.08em] transition-colors ${
                      range === r.key
                        ? "border-primary/40 bg-primary/15 text-primary"
                        : "border-hairline text-muted hover:text-foreground"
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
              {range === "CUSTOM" && (
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.08em] text-muted">
                    From
                    <input
                      type="date"
                      value={fromDate}
                      onChange={(e) => setFromDate(e.target.value)}
                      className="fb-inset min-h-[34px] rounded-xl px-2 font-mono text-[11px] text-foreground outline-none"
                    />
                  </label>
                  <label className="flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.08em] text-muted">
                    To
                    <input
                      type="date"
                      value={toDate}
                      onChange={(e) => setToDate(e.target.value)}
                      className="fb-inset min-h-[34px] rounded-xl px-2 font-mono text-[11px] text-foreground outline-none"
                    />
                  </label>
                </div>
              )}
              <p className="font-mono text-[9.5px] uppercase tracking-[0.08em] text-muted">
                {filtered.length} match{filtered.length === 1 ? "" : "es"}
              </p>
            </div>
          )}

          {!authReady || (user && historyLoading && recent.length === 0) ? (
            <div className="space-y-2 p-4">
              {[0, 1, 2].map((i) => (
                <div key={i} className="fb-inset h-11 animate-pulse" />
              ))}
            </div>
          ) : !user ? (
            <div className="space-y-3 p-4">
              <p className="font-mono text-[11px] leading-relaxed text-muted">
                Sign in to keep a permanent record of your swaps, bridges and transfers.
              </p>
              <SignInButton label="Sign in" returnTo="/wallet" />
            </div>
          ) : recent.length === 0 ? (
            <p className="p-4 font-mono text-[11px] leading-relaxed text-muted">
              No transactions match these filters yet.
            </p>
          ) : (
            <ul className="divide-y divide-hairline">
              {recent.map((tx: any) => {
                const type = String(tx.tx_type ?? tx.txType ?? "SWAP").toUpperCase();
                const status = tx.status ?? "";
                const hash = tx.tx_hash ?? tx.txHash ?? "";
                const created = tx.created_at ?? tx.createdAt;
                return (
                  <li key={tx.id ?? hash} className="flex items-start gap-3 px-4 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded border border-primary/25 bg-primary/10 px-1.5 py-0.5 font-mono text-[9px] font-black uppercase tracking-[0.08em] text-primary">
                          {type}
                        </span>
                        <span className="truncate font-mono text-[11.5px] font-black uppercase tracking-[0.06em]">
                          {formatDirection(tx.direction ?? "")}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-[10px] tabular-nums text-muted">
                        {tx.from_amount ?? tx.fromAmount ?? "—"} → {tx.to_amount ?? tx.toAmount ?? "—"}
                        {created ? ` · ${new Date(created).toLocaleString()}` : ""}
                      </p>
                      {hash && (
                        <a
                          href={`${network.explorer}/tx/${hash}`}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-flex items-center gap-1 font-mono text-[9.5px] font-black uppercase tracking-[0.08em] text-primary"
                        >
                          {hash.slice(0, 8)}…{hash.slice(-6)} <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      )}
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[9px] font-black uppercase tracking-[0.08em] ${statusTone(status)}`}
                    >
                      {status || "Recorded"}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>

      <SendModal
        isOpen={sendOpen}
        onClose={() => setSendOpen(false)}
        rows={rows}
        network={network}
        onSent={() => {
          void load();
          void refreshHistory();
        }}
      />
      <ReceiveModal
        isOpen={receiveOpen}
        onClose={() => setReceiveOpen(false)}
        address={address}
        networkLabel={network.label}
        chainId={network.id}
      />

      <BottomNav />
    </div>
  );
}
