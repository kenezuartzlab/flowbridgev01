import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useAccount, WagmiProvider } from "wagmi";
import { wagmiConfig } from "@/lib/wagmi";
import {
  AlertTriangle,
  CalendarClock,
  Check,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import { initAuth } from "@/lib/auth";
import {
  checkAdmin,
  deleteAdminToken,
  fetchAdminConfig,
  fetchAdminTokens,
  saveAdminSettings,
  saveAdminToken,
  uploadBannerImage,
  fetchBannerStats,
  type BannerStat,
} from "@/lib/admin/adminApi";
import {
  BANNER_SURFACES,
  DEFAULT_APP_CONFIG,
  isSlideVisible,
  loadAppConfig,
  type AppConfig,
  type BannerLayout,
  type BannerSlide,
  type BannerSurfaceKey,
  PAGE_KEYS,
  PAGE_LABEL_SLOTS,
  PAGE_ICON_SLOTS,
  defaultPageIcon,
  feeBpsLabel,
  type PageIconSetting,

  type PageKey,
  type PartnerCard,
  type QuickAction,

} from "@/lib/config/appConfig";
import { BannerSurfacePreview } from "@/components/banners/BannerSurfacePreview";
import { editedPromotion,promotionVisibility } from '@/lib/banners/promotionPolicy';
import { DockedAdEditor } from '@/components/admin/DockedAdEditor';
import { HeroCard } from "@/components/layout/HeroCard";
import { ActionIcon, ACTION_ICON_NAMES, KIT_ICON_NAMES } from "@/components/ActionIcon";
import { fetchTokenMetadata } from "@/lib/swap/erc20";
import { hasAnyLiquidity } from "@/lib/swap/quoter";
import { TokenIcon } from "@/components/TokenIcon";
import { CampaignStudioWorkspace } from "@/components/campaigns/CampaignStudioWorkspace";
import { PartnerGovernancePanel } from "@/components/studio/PartnerGovernancePanel";
import { ApplicationWorkspace } from "@/components/admin/ApplicationWorkspace";
import { Button } from '@/components/ui/button';
import { AdminUsersPanel } from "@/components/admin/AdminUsersPanel";
import { IdentityControl } from '@/components/admin/IdentityControl';
import { PromotionOptionsEditor } from '@/components/admin/PromotionOptionsEditor';
import { PromotionRevisions } from '@/components/admin/PromotionRevisions';
import { getDisabledFeatureMessage } from '@/lib/config/featureMessages';
import { DISABLED_ACTION_LABEL_MAX, DISABLED_ACTION_URL_MAX, DISABLED_FEATURE_KEYS, normalizeDisabledRedirect, type DisabledFeatureAction, type DisabledFeatureKey } from "@/lib/config/disabledAction";

const SECTIONS = [
  "tokens",
  "banners",
  "partners",
  "quick",
  "pages",
  "fees",
  "rewards",
  "flags",
  "social",
  "content",
  "campaigns",
  "governance",
  "application",
  "admins",
  "identity",
] as const;

export const Route = createFileRoute("/sets")({
  validateSearch: (search: Record<string, unknown>): { section?: (typeof SECTIONS)[number] } =>
    SECTIONS.includes(search.section as (typeof SECTIONS)[number])
      ? { section: search.section as (typeof SECTIONS)[number] }
      : {},
  head: () => ({
    meta: [
      { title: "Control Panel — FlowBridge" },
      {
        name: "description",
        content:
          "Private FlowBridge admin console for publishing swap tokens and tuning fee, reward and feature settings.",
      },
      { property: "og:title", content: "Control Panel — FlowBridge" },
      { property: "og:description", content: "Private FlowBridge admin console for publishing swap tokens and tuning fee, reward and feature settings." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: AdminRoute,
});

type Tab =
  | "tokens"
  | "banners"
  | "partners"
  | "quick"
  | "pages"
  | "fees"
  | "rewards"
  | "flags"
  | "social"
  | "content"
  | "campaigns"
  | "governance"
  | "application"
  | "admins"
  | "identity";

/** Grouped navigation so the panel reads like a real control panel. */
const NAV_GROUPS: { group: string; items: [Tab, string][] }[] = [
  { group: "Catalog", items: [["tokens", "Tokens & Logos"]] },
  {
    group: "Layout",
    items: [
      ["quick", "Home Quick Actions"],
      ["pages", "Pages & Heroes"],
    ],
  },
  { group: "Private", items: [["application", "BOT Application"], ["admins", "Admins & Operators"], ["identity", "Identity Control"]] },
  {
    group: "Marketing",
    items: [
      ["banners", "Banners"],
      ["partners", "Partners"],
      ["content", "Announcements & Copy"],
      ["social", "Links & Social"],
    ],
  },
  {
    group: "Economics",
    items: [
      ["fees", "Fees & Slippage"],
      ["rewards", "Rewards"],
    ],
  },
  {
    group: "Growth",
    items: [
      ["campaigns", "Campaigns & Visuals"],
      ["governance", "Partner Review"],
    ],
  },
  { group: "System", items: [["flags", "Feature Flags"]] },
];

const cardCls =
  "rounded-2xl border border-foreground/10 bg-card/70 p-4 space-y-3 font-mono text-[13px]";
const labelCls = "text-[11px] uppercase tracking-widest text-muted font-black";
const inputCls =
  "w-full bg-background border border-foreground/15 rounded-xl px-3 py-2 text-foreground text-sm font-mono focus:outline-none focus:border-primary/50";
const btnPrimary =
  "px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-[12px] font-black uppercase tracking-widest cursor-pointer hover:bg-primary-strong transition disabled:opacity-50";
const btnGhost =
  "px-3 py-2 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-[11px] font-black uppercase tracking-widest cursor-pointer hover:bg-foreground/10 transition disabled:opacity-50";

// Wallet hooks in AdminPage require a WagmiProvider; without it SSR throws
// WagmiProviderNotFoundError and the route fails to render.
function AdminRoute() {
  return (
    <WagmiProvider config={wagmiConfig}>
      <AdminPage />
    </WagmiProvider>
  );
}

function AdminPage() {
  const { address } = useAccount();
  const wallet = address?.toLowerCase();

  const [user, setUser] = useState<any>(null);
  const [authReady, setAuthReady] = useState(false);
  const [gate, setGate] = useState<{ isAdmin: boolean; reason?: string } | null>(null);
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const tab = (search.section ?? "tokens") as Tab;
  const setTab = (next: Tab) =>
    void navigate({ search: { section: next }, replace: true });

  useEffect(() => {
    const un = initAuth(
      (u) => {
        setUser(u);
        setAuthReady(true);
      },
      () => {
        setUser(null);
        setAuthReady(true);
      },
    );
    return () => un();
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!user || !wallet) {
      setGate({ isAdmin: false, reason: !user ? "Sign in with the admin email." : "Connect the bound admin wallet." });
      return;
    }
    let alive = true;
    checkAdmin(wallet).then((r) => alive && setGate(r));
    return () => {
      alive = false;
    };
  }, [authReady, user, wallet]);

  if (!authReady || gate === null) {
    return (
      <Shell>
        <div className="flex items-center gap-2 text-muted font-mono text-sm">
          <Loader2 className="w-4 h-4 animate-spin" /> Checking admin access…
        </div>
      </Shell>
    );
  }

  // V9.2 — the route name is not a security boundary. Unauthorized callers get a
  // plain not-found surface: no admin branding, no privileged shell, no data.
  if (!gate.isAdmin) {
    return (
      <div className="min-h-screen bg-background px-4 py-24 text-center font-mono text-muted">
        <p className="text-foreground text-lg font-black uppercase tracking-widest">404</p>
        <p className="mt-2 text-[12px]">This page could not be found.</p>
        <Link to="/" className="mt-5 inline-block underline">
          Back to FlowBridge
        </Link>
      </div>
    );
  }

  return (
    <Shell>
      <div className="flex items-center gap-2 text-primary font-mono text-[12px] font-black uppercase tracking-widest">
        <ShieldCheck className="w-4 h-4" /> Admin verified · {user?.email}
      </div>

      <nav className="space-y-2 rounded-2xl border border-foreground/10 bg-card/70 p-3">
        {NAV_GROUPS.map(({ group, items }) => (
          <div key={group} className="space-y-1.5">
            <div className="px-1 text-[10px] font-black uppercase tracking-[0.18em] text-muted/70 font-mono">
              {group}
            </div>
            <div className="flex flex-wrap gap-2">
              {items.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`px-3 py-2 rounded-xl text-[11px] font-black uppercase tracking-widest font-mono cursor-pointer transition ${
                    tab === id
                      ? "bg-primary/15 border border-primary/40 text-primary"
                      : "bg-foreground/5 border border-foreground/10 text-muted hover:text-foreground"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </nav>

      {tab === "tokens" ? (
        <TokensPanel wallet={wallet!} />
      ) : tab === "banners" ? (
        <BannersPanel wallet={wallet!} />
      ) : tab === "partners" ? (
        <PartnersPanel wallet={wallet!} />
      ) : tab === "quick" ? (
        <QuickActionsPanel wallet={wallet!} />
      ) : tab === "pages" ? (
        <PagesPanel wallet={wallet!} />
      ) : tab === "campaigns" ? (
        <CampaignStudioWorkspace embedded />
      ) : tab === "application" ? (
        <ApplicationWorkspace wallet={wallet!} />
      ) : tab === "admins" ? (
        <AdminUsersPanel wallet={wallet!} />
      ) : tab === "identity" ? (
        wallet ? <IdentityControl wallet={wallet}/> : null
      ) : tab === "governance" ? (
        <PartnerGovernancePanel wallet={wallet!} />
      ) : (
        <SettingsPanel wallet={wallet!} tab={tab} />
      )}

    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background px-4 py-6 sm:px-6">
      <div className="mx-auto w-full max-w-2xl space-y-4 lg:max-w-5xl">
        <header className="space-y-1">
          <h1 className="text-foreground font-black tracking-widest uppercase font-mono text-lg">
            FlowBridge Sets · Control Panel
          </h1>
          <p className="text-muted text-[12px] font-mono">
            Control panel — tokens, logos, banners, partners, copy, links, economics and feature flags. No code edits required.
          </p>
        </header>
        {children}
      </div>
    </div>
  );
}

/* ------------------------------- Tokens ------------------------------- */

function TokensPanel({ wallet }: { wallet: string }) {
  const [tokens, setTokens] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [chain, setChain] = useState<"mainnet" | "testnet">("mainnet");
  const [addr, setAddr] = useState("");
  const [symbol, setSymbol] = useState("");
  const [name, setName] = useState("");
  const [decimals, setDecimals] = useState("18");
  const [logoUrl, setLogoUrl] = useState("");
  const [routerId, setRouterId] = useState("");
  const [checking, setChecking] = useState(false);
  const [liquidityOk, setLiquidityOk] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const uploadLogo = async (file: File, apply: (url: string) => void) => {
    setUploading(true);
    setError(null);
    try {
      const { url } = await uploadBannerImage(wallet, file);
      apply(url);
    } catch (e: any) {
      setError(e?.message ?? "Logo upload failed");
    } finally {
      setUploading(false);
    }
  };

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAdminTokens(wallet);
      setTokens(res.tokens ?? []);
      setError(null);
    } catch (e: any) {
      setError(e?.message ?? "Failed to load tokens");
    } finally {
      setLoading(false);
    }
  }, [wallet]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const verify = async () => {
    setChecking(true);
    setError(null);
    setLiquidityOk(null);
    try {
      const meta = await fetchTokenMetadata(addr.trim(), chain === "mainnet");
      if (!meta) {
        setError("Not a valid ERC-20 contract on BOT Chain.");
        return;
      }
      setSymbol(meta.symbol);
      setName(meta.name);
      setDecimals(String(meta.decimals));
      const liquid = await hasAnyLiquidity(meta.address, chain === "mainnet");
      setLiquidityOk(liquid);
      if (!liquid) {
        setError(
          "No tradable liquidity found against BOT, USDT or CA on any active router. You can still force-publish it below.",
        );
      }
    } catch (e: any) {
      setError(e?.message ?? "Verification failed");
    } finally {
      setChecking(false);
    }
  };

  const publish = async () => {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await saveAdminToken(wallet, {
        chain,
        address: addr.trim(),
        symbol: symbol.trim(),
        name: (name || symbol).trim(),
        decimals: Number(decimals) || 18,
        logoUrl: logoUrl.trim() ? logoUrl.trim() : null,
        routerId: routerId.trim() ? Number(routerId) : null,
        liquidityVerified: liquidityOk === true,
        isActive: true,
      });
      setNotice(`${symbol.toUpperCase()} published to the global swap list.`);
      setAddr("");
      setSymbol("");
      setName("");
      setLogoUrl("");
      setRouterId("");
      setLiquidityOk(null);
      await reload();
      await loadAppConfig(true);
    } catch (e: any) {
      setError(e?.message ?? "Failed to publish token");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (t: any) => {
    try {
      await saveAdminToken(wallet, {
        chain: t.chain,
        address: t.address,
        symbol: t.symbol,
        name: t.name,
        decimals: t.decimals,
        logoUrl: t.logo_url,
        routerId: t.router_id,
        liquidityVerified: t.liquidity_verified,
        isActive: !t.is_active,
      });
      await reload();
      await loadAppConfig(true);
    } catch (e: any) {
      setError(e?.message ?? "Failed to update token");
    }
  };

  /** Updates only the artwork for an already-published token. */
  const setTokenLogo = async (t: any, url: string | null) => {
    setError(null);
    try {
      await saveAdminToken(wallet, {
        chain: t.chain,
        address: t.address,
        symbol: t.symbol,
        name: t.name,
        decimals: t.decimals,
        logoUrl: url,
        routerId: t.router_id,
        liquidityVerified: t.liquidity_verified,
        isActive: t.is_active,
        sortOrder: t.sort_order,
      });
      setNotice(url ? `${t.symbol} logo updated.` : `${t.symbol} logo removed.`);
      await reload();
      await loadAppConfig(true);
    } catch (e: any) {
      setError(e?.message ?? "Failed to update logo");
    }
  };

  /** Loads an existing token back into the publish form for editing. */
  const editToken = (t: any) => {
    setChain(t.chain === "testnet" ? "testnet" : "mainnet");
    setAddr(t.address);
    setSymbol(t.symbol);
    setName(t.name);
    setDecimals(String(t.decimals ?? 18));
    setLogoUrl(t.logo_url ?? "");
    setRouterId(t.router_id != null ? String(t.router_id) : "");
    setLiquidityOk(t.liquidity_verified ? true : null);
    setNotice(`Editing ${t.symbol} — publish to save changes.`);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const remove = async (id: string) => {
    try {
      await deleteAdminToken(wallet, id);
      await reload();
      await loadAppConfig(true);
    } catch (e: any) {
      setError(e?.message ?? "Failed to remove token");
    }
  };

  const canPublish = /^0x[a-fA-F0-9]{40}$/.test(addr.trim()) && symbol.trim().length > 0 && !saving;

  return (
    <div className="space-y-4">
      <div className={cardCls}>
        <div className="flex items-center justify-between">
          <span className={labelCls}>Publish token</span>
          <select
            value={chain}
            onChange={(e) => setChain(e.target.value as any)}
            className="bg-background border border-foreground/15 rounded-lg px-2 py-1 text-foreground text-[12px] font-mono cursor-pointer"
          >
            <option value="mainnet">Mainnet</option>
            <option value="testnet">Testnet</option>
          </select>
        </div>

        <input
          value={addr}
          onChange={(e) => {
            setAddr(e.target.value);
            setLiquidityOk(null);
          }}
          placeholder="0x token contract address"
          className={inputCls}
        />

        <div className="flex gap-2">
          <button type="button" onClick={verify} disabled={checking || addr.trim().length !== 42} className={btnGhost}>
            {checking ? "Verifying…" : "Verify on-chain"}
          </button>
          {liquidityOk === true && (
            <span className="flex items-center gap-1 text-primary text-[11px] font-black uppercase tracking-widest">
              <Check className="w-3.5 h-3.5" /> Liquidity found
            </span>
          )}
          {liquidityOk === false && (
            <span className="flex items-center gap-1 text-amber-400 text-[11px] font-black uppercase tracking-widest">
              <AlertTriangle className="w-3.5 h-3.5" /> No liquidity
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <div className={labelCls}>Symbol</div>
            <input value={symbol} onChange={(e) => setSymbol(e.target.value)} className={inputCls} />
          </div>
          <div className="space-y-1">
            <div className={labelCls}>Decimals</div>
            <input value={decimals} onChange={(e) => setDecimals(e.target.value)} className={inputCls} />
          </div>
          <div className="space-y-1 col-span-2">
            <div className={labelCls}>Name</div>
            <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
          </div>
          <div className="space-y-1 col-span-2">
            <div className={labelCls}>Token logo</div>
            <div className="flex items-center gap-2">
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt=""
                  className="h-9 w-9 rounded-full border border-foreground/10 object-contain bg-background"
                />
              ) : (
                <TokenIcon symbol={symbol || "?"} size={36} />
              )}
              <input
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                placeholder="https://… or upload"
                className={inputCls}
              />
              <label className={`${btnGhost} shrink-0`}>
                {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void uploadLogo(f, setLogoUrl);
                    e.target.value = "";
                  }}
                />
              </label>
              {logoUrl && (
                <button type="button" onClick={() => setLogoUrl("")} className={`${btnGhost} shrink-0`}>
                  Clear
                </button>
              )}
            </div>
          </div>
          <div className="space-y-1">
            <div className={labelCls}>Preferred routerId (optional)</div>
            <input value={routerId} onChange={(e) => setRouterId(e.target.value)} className={inputCls} />
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 text-amber-400 bg-amber-500/5 border border-amber-500/20 rounded-lg px-3 py-2">
            <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {notice && (
          <div className="flex items-center gap-2 text-primary bg-primary/5 border border-primary/20 rounded-lg px-3 py-2">
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        <button type="button" onClick={publish} disabled={!canPublish} className={btnPrimary}>
          <Plus className="w-3.5 h-3.5 inline mr-1 -mt-0.5" />
          {liquidityOk === false ? "Force publish" : "Publish token"}
        </button>
      </div>

      <div className={cardCls}>
        <div className="flex items-center justify-between">
          <span className={labelCls}>Published tokens</span>
          <button type="button" onClick={() => void reload()} className={btnGhost}>
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
        {loading && <div className="text-muted">Loading…</div>}
        {!loading && tokens.length === 0 && (
          <div className="text-muted">No tokens published yet.</div>
        )}
        <div className="space-y-2">
          {tokens.map((t) => (
            <div
              key={t.id}
              className="flex items-center gap-3 rounded-xl bg-background/60 border border-foreground/5 p-2.5"
            >
              {t.logo_url ? (
                <img
                  src={t.logo_url}
                  alt=""
                  className="h-7 w-7 shrink-0 rounded-full border border-foreground/10 object-contain bg-background"
                />
              ) : (
                <TokenIcon symbol={t.symbol} size={28} />
              )}
              <div className="flex-1 min-w-0">
                <div className="text-foreground font-black tracking-wider">
                  {t.symbol}
                  <span className="ml-2 text-[10px] uppercase tracking-widest text-muted">
                    {t.chain}
                  </span>
                  {!t.liquidity_verified && (
                    <span className="ml-2 text-[10px] uppercase tracking-widest text-amber-400">
                      unverified
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-muted truncate">{t.address}</div>
              </div>
              <label className={`${btnGhost} shrink-0`} title="Replace logo">
                <ImageIcon className="w-3.5 h-3.5" />
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void uploadLogo(f, (url) => void setTokenLogo(t, url));
                    e.target.value = "";
                  }}
                />
              </label>
              {t.logo_url && (
                <button
                  type="button"
                  onClick={() => void setTokenLogo(t, null)}
                  className={btnGhost}
                  title="Remove logo"
                >
                  Clear
                </button>
              )}
              <button type="button" onClick={() => editToken(t)} className={btnGhost}>
                Edit
              </button>
              <button type="button" onClick={() => void toggleActive(t)} className={btnGhost}>
                {t.is_active ? "Hide" : "Show"}
              </button>
              <button
                type="button"
                onClick={() => void remove(t.id)}
                className="p-2 rounded-xl bg-red-500/10 border border-red-500/25 text-red-400 cursor-pointer hover:bg-red-500/20"
                aria-label={`Remove ${t.symbol}`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------ Settings ------------------------------ */

function SettingsPanel({ wallet, tab }: { wallet: string; tab: Exclude<Tab, "tokens" | "banners" | "partners" | "quick" | "pages" | "application"> }) {
  const [cfg, setCfg] = useState<AppConfig>(DEFAULT_APP_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchAdminConfig(wallet)
      .then((c) => alive && setCfg(c))
      .catch((e) => alive && setError(e?.message ?? "Failed to load settings"))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [wallet]);

  const save = async () => {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await saveAdminSettings(wallet, {
        fees: cfg.fees,
        rewards: cfg.rewards,
        flags: cfg.flags,
        social: cfg.social,
        content: cfg.content,
      });
      await loadAppConfig(true);
      setSaved(true);
    } catch (e: any) {
      setError(e?.message ?? "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const numField = (
    label: string,
    value: number,
    onChange: (n: number) => void,
    hint?: string,
  ) => (
    <div className="space-y-1">
      <div className={labelCls}>{label}</div>
      <input
        type="number"
        step="any"
        value={String(value)}
        onChange={(e) => onChange(Number(e.target.value))}
        className={inputCls}
      />
      {hint && <div className="text-[11px] text-muted">{hint}</div>}
    </div>
  );

  const textField = (
    label: string,
    value: string,
    onChange: (v: string) => void,
    hint?: string,
    placeholder?: string,
  ) => (
    <div className="space-y-1">
      <div className={labelCls}>{label}</div>
      <input
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={inputCls}
      />
      {hint && <div className="text-[11px] text-muted">{hint}</div>}
    </div>
  );

  const body = useMemo(() => {
    if (tab === "social") {
      const set = (k: keyof AppConfig["social"]) => (v: string) =>
        setCfg({ ...cfg, social: { ...cfg.social, [k]: v } });
      return (
        <>
          <div className="text-[11px] text-muted leading-relaxed">
            Used by the footer icons, social tasks and support links. Leave a field empty to hide it.
          </div>
          {textField("X / Twitter URL", cfg.social.x, set("x"), undefined, "https://x.com/…")}
          {textField("Telegram URL", cfg.social.telegram, set("telegram"), undefined, "https://t.me/…")}
          {textField("YouTube URL", cfg.social.youtube, set("youtube"), undefined, "https://youtube.com/@…")}
          {textField("Discord URL", cfg.social.discord, set("discord"))}
          {textField("Website URL", cfg.social.website, set("website"))}
          {textField("Docs / Whitepaper URL", cfg.social.docs, set("docs"))}
          {textField("Support email", cfg.social.supportEmail, set("supportEmail"))}
        </>
      );
    }
    if (tab === "content") {
      const set = (k: keyof AppConfig["content"]) => (v: string) =>
        setCfg({ ...cfg, content: { ...cfg.content, [k]: v } });
      return (
        <>
          {textField("Brand name", cfg.content.brandName, set("brandName"))}
          {textField("Tagline", cfg.content.tagline, set("tagline"))}
          {textField(
            "Announcement title",
            cfg.content.announcement,
            set("announcement"),
            "Shown above public pages and in the visitor announcement.",
          )}
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input type="checkbox" checked={cfg.content.announcementEnabled} onChange={e => setCfg({ ...cfg, content: { ...cfg.content, announcementEnabled: e.target.checked } })} />
            Show announcement
          </label>
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input type="checkbox" checked={cfg.content.announcementPopup} onChange={e => setCfg({ ...cfg, content: { ...cfg.content, announcementPopup: e.target.checked } })} />
            Show on arrival (once per browser tab)
          </label>
          {textField("Announcement link", cfg.content.announcementHref, set("announcementHref"))}
          {textField("Button label", cfg.content.announcementCtaLabel, set("announcementCtaLabel"))}
          {textField("Announcement image URL (empty = no image)", cfg.content.announcementImageUrl, set("announcementImageUrl"))}
          <label className="flex cursor-pointer items-center gap-2 text-sm text-primary">
            <Upload className="size-4" /> Replace announcement image
            <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={async e => {
              const file = e.target.files?.[0];
              if (!file) return;
              try {
                const { url } = await uploadBannerImage(wallet, file);
                setCfg(current => ({ ...current, content: { ...current.content, announcementImageUrl: url } }));
              } catch { setError('Image upload failed. Please try again.'); }
            }} />
          </label>
          <Button variant="outline" asChild><Link to="/">Preview announcement</Link></Button>
          {textField("Footer note", cfg.content.footerNote, set("footerNote"))}
        </>
      );
    }
    if (tab === "fees") {
      return (
        <>
          {numField("Default slippage %", cfg.fees.defaultSlippagePct, (n) =>
            setCfg({ ...cfg, fees: { ...cfg.fees, defaultSlippagePct: n } }),
          )}
          {numField("Max slippage % (warning ceiling)", cfg.fees.maxSlippagePct, (n) =>
            setCfg({ ...cfg, fees: { ...cfg.fees, maxSlippagePct: n } }),
          )}
          {numField(
            "Minimum bridge amount (USD)",
            cfg.fees.minBridgeUsd,
            (n) => setCfg({ ...cfg, fees: { ...cfg.fees, minBridgeUsd: n } }),
            "Enforced in the UI before any wallet prompt.",
          )}
          {numField(
            "Platform fee (basis points)",
            cfg.fees.platformFeeBps,
            (n) => setCfg({ ...cfg, fees: { ...cfg.fees, platformFeeBps: Math.round(n) } }),
            "1 bp = 0.01%. Head-room hint only; users always see the live per-route router fee.",
          )}
          <div className="rounded-xl border border-foreground/10 bg-background/60 px-3 py-2 text-[11px] text-muted leading-relaxed">
            Currently disclosed as <span className="text-foreground">{feeBpsLabel(cfg.fees.platformFeeBps)}</span>.
            This value drives the fee row in swap details and the MAX / 25-50-75% head-room. Swap
            execution always reads the exact fee from FlowBridgeRouter on-chain, so update this
            field whenever the router's fee config changes to keep the disclosure accurate.
          </div>
        </>
      );
    }
    if (tab === "rewards") {
      return (
        <>
          <div className="rounded-xl border border-foreground/10 bg-background/60 px-3 py-2 text-[11px] leading-relaxed text-muted">
            Active policy <span className="text-foreground">{cfg.rewards.policyVersion}</span> · effective{" "}
            <span className="text-foreground">{cfg.rewards.v2EffectiveAt}</span>. The server is
            authoritative: FLOW Points accrue as 1 point per whole $1 of verified swap value, above
            the minimum, bounded by the daily cap. Legacy per-block and referral percentage-share
            controls are retired and kept read-only for historical audit.
          </div>
          {numField(
            "Minimum verified swap value (USD)",
            cfg.rewards.minSwapUsd,
            (n) => setCfg({ ...cfg, rewards: { ...cfg.rewards, minSwapUsd: n } }),
            "Swaps below this earn 0 FLOW Points.",
          )}
          {numField(
            "Daily core swap cap (FLOW Points per wallet per UTC day)",
            cfg.rewards.dailyCoreSwapCap,
            (n) => setCfg({ ...cfg, rewards: { ...cfg.rewards, dailyCoreSwapCap: Math.round(n) } }),
          )}
          {numField(
            "Referral milestone 1 — first qualifying swap",
            cfg.rewards.referralMilestoneFirstSwap,
            (n) =>
              setCfg({
                ...cfg,
                rewards: { ...cfg.rewards, referralMilestoneFirstSwap: Math.round(n) },
              }),
          )}
          {numField(
            "Referral milestone 2 — cumulative referred volume",
            cfg.rewards.referralMilestoneVolume,
            (n) =>
              setCfg({
                ...cfg,
                rewards: { ...cfg.rewards, referralMilestoneVolume: Math.round(n) },
              }),
            "Awarded once the referred user passes the qualified volume threshold below.",
          )}
          {numField(
            "Qualified referred volume threshold (USD)",
            cfg.rewards.referralClaimMinSwapUsd,
            (n) => setCfg({ ...cfg, rewards: { ...cfg.rewards, referralClaimMinSwapUsd: n } }),
          )}
          {numField(
            "Referral milestone 3 — 3 distinct active days",
            cfg.rewards.referralMilestoneActiveDaysPoints,
            (n) =>
              setCfg({
                ...cfg,
                rewards: { ...cfg.rewards, referralMilestoneActiveDaysPoints: Math.round(n) },
              }),
          )}
          {numField(
            "Maximum FLOW Points per referred user",
            cfg.rewards.referralMaxPerReferredUser,
            (n) =>
              setCfg({
                ...cfg,
                rewards: { ...cfg.rewards, referralMaxPerReferredUser: Math.round(n) },
              }),
          )}
          {numField(
            "Rewarded referrals per referrer per month",
            cfg.rewards.referralMonthlyCap,
            (n) =>
              setCfg({ ...cfg, rewards: { ...cfg.rewards, referralMonthlyCap: Math.round(n) } }),
          )}
          {numField(
            "Conversion threshold (FLOW Points needed to convert)",
            cfg.rewards.claimThreshold,
            (n) => setCfg({ ...cfg, rewards: { ...cfg.rewards, claimThreshold: n } }),
          )}
        </>
      );
    }

    const disabledPreview = getDisabledFeatureMessage("Swap", cfg.flags);
    const setAction = (k: DisabledFeatureKey, patch: Partial<DisabledFeatureAction>) => {
      const current = cfg.flags.disabledActions[k] ?? { label: "", url: "" };
      setCfg({ ...cfg, flags: { ...cfg.flags, disabledActions: { ...cfg.flags.disabledActions, [k]: { ...current, ...patch } } } });
    };
    const flag = (k: Exclude<keyof AppConfig["flags"], "disabledActions">, label: string, hint?: string) => {
      const actionKey = (DISABLED_FEATURE_KEYS as readonly string[]).includes(k) ? (k as DisabledFeatureKey) : null;
      const action = actionKey ? cfg.flags.disabledActions[actionKey] : undefined;
      const url = action?.url.trim() ?? "";
      const urlInvalid = url !== "" && normalizeDisabledRedirect(url) === "";
      return (
        <div className="space-y-2">
          <Toggle
            label={label}
            hint={hint}
            value={cfg.flags[k] as boolean}
            onChange={(v) => setCfg({ ...cfg, flags: { ...cfg.flags, [k]: v } })}
          />
          {actionKey && cfg.flags[k] === false && (
            <div className="grid gap-2 rounded-xl border border-hairline bg-card/60 p-3 sm:grid-cols-2">
              <div className="min-w-0 space-y-1">
                <label htmlFor={`disabled-action-label-${actionKey}`} className={labelCls}>Button label (optional)</label>
                <input
                  id={`disabled-action-label-${actionKey}`}
                  value={action?.label ?? ""}
                  maxLength={DISABLED_ACTION_LABEL_MAX}
                  placeholder="Continue"
                  onChange={(e) => setAction(actionKey, { label: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div className="min-w-0 space-y-1">
                <label htmlFor={`disabled-action-url-${actionKey}`} className={labelCls}>Send visitors to (optional)</label>
                <input
                  id={`disabled-action-url-${actionKey}`}
                  value={action?.url ?? ""}
                  maxLength={DISABLED_ACTION_URL_MAX}
                  inputMode="url"
                  placeholder="/earn or https://…"
                  aria-invalid={urlInvalid}
                  onChange={(e) => setAction(actionKey, { url: e.target.value })}
                  className={inputCls}
                />
              </div>
              <p className={`text-[11px] sm:col-span-2 ${urlInvalid ? "text-danger" : "text-muted"}`}>
                {urlInvalid
                  ? "Use a page in this app such as /earn, or a full https:// address."
                  : "Adds a button to the notice while this is off. Leave the address empty for no button."}
              </p>
            </div>
          )}
        </div>
      );
    };
    return (
      <>
        {flag("showBanners", "Show hero banners")}
        {flag("swapEnabled", "Swap enabled", "Off disables the swap action app-wide.")}
        {flag("bridgeEnabled", "Bridge enabled", "Off disables cross-chain bridging.")}
        {flag("showMarkets", "Show Markets section")}
        {flag("showPartners", "Show Partners section")}
        {flag("showGames", "Show Games section")}
        {flag("showActivity", "Show Activity section")}
        {flag("showAssistant", "Show AI Assistant")}
        <div className="space-y-1">
          <label htmlFor="disabled-message-style" className={labelCls}>Disabled screen style</label>
          <select
            id="disabled-message-style"
            value={cfg.flags.disabledMessageStyle}
            onChange={(e) => setCfg({ ...cfg, flags: { ...cfg.flags, disabledMessageStyle: e.target.value as AppConfig["flags"]["disabledMessageStyle"] } })}
            className={inputCls}
          >
            <option value="maintenance">Under maintenance</option>
            <option value="updating">Being updated</option>
            <option value="unavailable">Temporarily unavailable</option>
            <option value="friendly">Warm &amp; friendly</option>
          </select>
          <p className="text-[11px] text-muted">Used whenever Swap, Bridge or a switched-off section is visited.</p>
        </div>
        <div className="space-y-1">
          <label htmlFor="disabled-message-custom" className={labelCls}>Custom friendly message (optional)</label>
          <textarea
            id="disabled-message-custom"
            value={cfg.flags.disabledMessageCustom}
            maxLength={300}
            placeholder="We’re making a few improvements. Thanks for your patience!"
            onChange={(e) => setCfg({ ...cfg, flags: { ...cfg.flags, disabledMessageCustom: e.target.value } })}
            className={`${inputCls} min-h-[72px]`}
          />
          <p className="text-[11px] text-muted">Replaces the standard explanation while keeping the selected title style.</p>
        </div>
        <div className="rounded-xl border border-primary/20 bg-primary/5 p-3" aria-label="Disabled screen preview">
          <p className="text-[10px] font-black uppercase tracking-widest text-primary">{disabledPreview.badge}</p>
          <p className="mt-1 text-[13px] font-black text-foreground">{disabledPreview.title}</p>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">{disabledPreview.body}</p>
        </div>
        <div className="space-y-1">
          <div className={labelCls}>Site-wide notice (empty = hidden)</div>
          <textarea
            value={cfg.flags.maintenanceNotice}
            maxLength={300}
            onChange={(e) =>
              setCfg({ ...cfg, flags: { ...cfg.flags, maintenanceNotice: e.target.value } })
            }
            className={`${inputCls} min-h-[72px]`}
          />
        </div>
      </>
    );
  }, [cfg, tab]);

  return (
    <div className={cardCls}>
      {loading ? (
        <div className="text-muted">Loading settings…</div>
      ) : (
        <>
          {body}
          {error && (
            <div className="flex items-start gap-2 text-amber-400 bg-amber-500/5 border border-amber-500/20 rounded-lg px-3 py-2">
              <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {saved && (
            <div className="flex items-center gap-2 text-primary">
              <Check className="w-3.5 h-3.5" /> Saved — live for all users.
            </div>
          )}
          <button type="button" onClick={save} disabled={saving} className={btnPrimary}>
            {saving ? "Saving…" : "Save settings"}
          </button>
        </>
      )}
    </div>
  );
}

function Toggle({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
      onClick={() => onChange(!value)}
      className="w-full flex items-center justify-between gap-3 rounded-xl bg-background/60 border border-foreground/10 px-3 py-2.5 cursor-pointer text-left"
    >
      <span>
        <span className="block text-foreground text-[12px] font-black uppercase tracking-widest">
          {label}
        </span>
        {hint && <span className="block text-[11px] text-muted">{hint}</span>}
      </span>
      <span
        className={`w-10 h-5 rounded-full relative transition ${
          value ? "bg-primary" : "bg-foreground/15"
        }`}
      >
        <span
          className={`absolute top-0.5 w-4 h-4 rounded-full bg-background transition-all ${
            value ? "left-[22px]" : "left-0.5"
          }`}
        />
      </span>
    </button>
  );
}

/* ------------------------------- Banners ------------------------------ */

const SURFACE_LABEL: Record<BannerSurfaceKey, string> = {
  cabot: "CA / BOT tab",
  swap: "SWAP tab",
  bridge: "BRIDGE tab",
  home: "HOME featured",
};


const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** ISO string -> value for <input type="datetime-local"> (local time). */
function isoToLocalInput(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes(),
  )}`;
}

function localInputToIso(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function BannersPanel({ wallet }: { wallet: string }) {
  const [cfg, setCfg] = useState<AppConfig>(DEFAULT_APP_CONFIG);
  const [surface, setSurface] = useState<BannerSurfaceKey>("cabot");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [uploading, setUploading] = useState<number | null>(null);
  const [previewDevice, setPreviewDevice] = useState<"mobile" | "desktop" | null>("mobile");
  const [stats, setStats] = useState<BannerStat[] | null>(null);
  const [statsError, setStatsError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetchAdminConfig(wallet)
      .then((c) => alive && setCfg(c))
      .catch((e) => alive && setError(e?.message ?? "Failed to load banners"))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [wallet]);

  const loadStats = useCallback(() => {
    setStatsError(null);
    fetchBannerStats(wallet, 30)
      .then((r) => setStats(r.stats))
      .catch((e) => setStatsError(e?.message ?? "Failed to load analytics"));
  }, [wallet]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const current = cfg.banners[surface];

  const patchSurface = (next: Partial<{ intervalMs: number; slides: BannerSlide[] }>) =>
    setCfg({
      ...cfg,
      banners: { ...cfg.banners, [surface]: { ...current, ...next } },
    });

  const patchSlide = (index: number, next: Partial<BannerSlide>) =>
    patchSurface({
      slides: current.slides.map((s, i) => {
        if(i!==index)return s;
        const updated={...s,...next};
        const promotion=editedPromotion(updated);
        return {...updated,promotion:next.layout==='full'&&s.layout!=='full'
          ? {...promotion,showTitle:false,showBody:false,showCta:false}:promotion};
      }),
    });

  const patchSchedule = (index: number, next: Partial<NonNullable<BannerSlide["schedule"]>>) => {
    const slide = current.slides[index];
    const merged = { ...(slide.schedule ?? {}), ...next };
    const empty = !merged.startAt && !merged.endAt && !(merged.days && merged.days.length);
    patchSlide(index, { schedule: empty ? null : merged });
  };

  const addSlide = () =>
    patchSurface({
      slides: [
        ...current.slides,
        {
          id: `${surface}-${Date.now()}`,
          title: "New banner",
          body: "",
          imageUrl: "",
          href: "",
          theme: surface === "bridge" ? "bridge" : "swap",
          isActive: true,
          promotion: { status:'draft',motion:'static',presentationVersion:2,fit:'contain',textScheme:'auto',showTitle:false,showBody:false,showCta:false },
          layout: "full",
          schedule: null,
        },
      ],
    });

  const removeSlide = (index: number) =>
    patchSurface({ slides: current.slides.filter((_, i) => i !== index) });

  const move = (index: number, dir: -1 | 1) => {
    const next = [...current.slides];
    const to = index + dir;
    if (to < 0 || to >= next.length) return;
    [next[index], next[to]] = [next[to], next[index]];
    patchSurface({ slides: next });
  };

  const upload = async (index: number, file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) {
      setError("Use a PNG, JPG, WebP or GIF image.");
      return;
    }
    if (file.size > 2_000_000) {
      setError("Image is larger than 2 MB — please compress it first.");
      return;
    }
    setUploading(index);
    try {
      const { url } = await uploadBannerImage(wallet, file);
      patchSlide(index, { imageUrl: url });
    } catch (e: any) {
      setError(e?.message ?? "Upload failed");
    } finally {
      setUploading(null);
    }
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await saveAdminSettings(wallet, { banners: cfg.banners });
      await loadAppConfig(true);
      setSaved(true);
    } catch (e: any) {
      setError(e?.message ?? "Failed to save banners");
    } finally {
      setSaving(false);
    }
  };

  const statFor = (slideId: string) =>
    stats?.find((s) => s.surface === surface && s.slideId === slideId);

  if (loading) return <div className={cardCls}>Loading banners…</div>;

  const livePreviewSlides = [...current.slides].sort((a,b)=>(b.promotion?.priority??0)-(a.promotion?.priority??0));

  return (
    <div className="space-y-4">
      <div className={cardCls}>
        <span className={labelCls}>Banner surface</span>
        <PromotionRevisions wallet={wallet} onRestored={()=>void fetchAdminConfig(wallet).then(c=>{setCfg(c);void loadAppConfig(true);})}/>
        <div className="flex flex-wrap gap-2">
          {BANNER_SURFACES.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setSurface(key)}
              className={`px-3 py-2 rounded-xl text-[11px] font-black uppercase tracking-widest cursor-pointer transition ${
                surface === key
                  ? "bg-primary/15 border border-primary/40 text-primary"
                  : "bg-foreground/5 border border-foreground/10 text-muted hover:text-foreground"
              }`}
            >
              {SURFACE_LABEL[key]}
            </button>
          ))}
        </div>

        <div className="space-y-1">
          <div className={labelCls}>Rotation delay (seconds)</div>
          <input
            type="number"
            step="0.5"
            min="1.5"
            value={String(current.intervalMs / 1000)}
            onChange={(e) =>
              patchSurface({ intervalMs: Math.round((Number(e.target.value) || 4) * 1000) })
            }
            className={inputCls}
          />
          <div className="text-[11px] text-muted">
            Users can swipe, tap the dots or use ← / → keys. Auto-rotation is disabled for
            visitors who prefer reduced motion.
          </div>
        </div>
      </div>

      {/* Live preview */}
      <div className={cardCls}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={labelCls}>Preview · {SURFACE_LABEL[surface]}</span>
          <div className="flex gap-1.5">
            {(
              [
                ["mobile", "Mobile"],
                ["desktop", "Desktop"],
              ] as ["mobile" | "desktop", string][]
            ).map(([id, label]) => (
              <Button
                key={id}
                type="button"
                variant="outline"
                onClick={() => setPreviewDevice(previewDevice === id ? null : id)}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest cursor-pointer transition ${
                  previewDevice === id
                    ? "bg-primary/15 border border-primary/40 text-primary"
                    : "bg-foreground/5 border border-foreground/10 text-muted hover:text-foreground"
                }`}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>

        {previewDevice && (
          <div className="overflow-x-auto">
            <div
              className={`banner-admin-preview ${previewDevice==='mobile'?'banner-preview-mobile':'banner-preview-desktop'} mx-auto`}
            >
              {livePreviewSlides.length === 0 ? (
                <div className="text-[11px] text-muted">
                  No banners on this surface.
                </div>
              ) : (
                <BannerSurfacePreview slides={livePreviewSlides} surface={surface} intervalMs={current.intervalMs}/>
              )}
            </div>
          </div>
        )}
        <div className="text-[11px] text-muted">
          Unsaved preview · includes drafts. Nothing changes for visitors until saved.
        </div>
      </div>

      {current.slides.map((slide, i) => {
        const stat = statFor(slide.id);
        const live = isSlideVisible(slide);
        return (
          <div key={slide.id} className={cardCls}>
            <div className="flex items-center justify-between">
              <span className={labelCls}>
                Banner {i + 1} · {SURFACE_LABEL[surface]}
              </span>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => move(i, -1)} className={btnGhost}>
                  ↑
                </button>
                <button type="button" onClick={() => move(i, 1)} className={btnGhost}>
                  ↓
                </button>
                <button
                  type="button"
                  onClick={() => removeSlide(i)}
                  className="p-2 rounded-xl bg-red-500/10 border border-red-500/25 text-red-400 cursor-pointer hover:bg-red-500/20"
                  aria-label="Delete banner"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[10.5px]">
              <span
                className={`px-2 py-1 rounded-lg border ${
                  live
                    ? "border-primary/40 bg-primary/10 text-primary"
                    : "border-foreground/15 bg-foreground/5 text-muted"
                }`}
              >
                {promotionVisibility(slide)}
              </span>
              <span className="text-muted">
                {stat
                  ? `${stat.impressions} views · ${stat.clicks} clicks · ${stat.ctr.toFixed(1)}% CTR (30d)`
                  : "No engagement data yet (30d)"}
              </span>
            </div>

            <div className="space-y-1">
              <div className={labelCls}>Title (max 80)</div>
              <input
                value={slide.title}
                maxLength={80}
                onChange={(e) => patchSlide(i, { title: e.target.value })}
                className={inputCls}
              />
            </div>
            <div className="space-y-1">
              <div className={labelCls}>Body (max 160, optional)</div>
              <input
                value={slide.body ?? ""}
                maxLength={160}
                onChange={(e) => patchSlide(i, { body: e.target.value })}
                className={inputCls}
              />
            </div>

            {/* Artwork: upload or URL */}
            <div className="space-y-1.5">
              <div className={labelCls}>Artwork</div>
              <div className="flex items-center gap-2.5">
                <div className="h-14 w-20 shrink-0 rounded-lg border border-foreground/10 bg-background overflow-hidden flex items-center justify-center">
                  {slide.imageUrl ? (
                    <img
                      src={slide.imageUrl}
                      alt={`${slide.title} artwork preview`}
                      className={`h-full w-full ${
                        slide.layout === "full" ? "object-cover" : "object-contain"
                      }`}
                    />
                  ) : (
                    <ImageIcon className="w-4 h-4 text-muted" />
                  )}
                </div>
                <label className={`${btnGhost} inline-flex items-center gap-1.5`}>
                  {uploading === i ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  {uploading === i ? "Uploading…" : "Upload image"}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => {
                      void upload(i, e.target.files?.[0]);
                      e.currentTarget.value = "";
                    }}
                  />
                </label>
                {slide.imageUrl && (
                  <button
                    type="button"
                    onClick={() => patchSlide(i, { imageUrl: "" })}
                    className={btnGhost}
                  >
                    Remove
                  </button>
                )}
              </div>
              <input
                value={slide.imageUrl ?? ""}
                readOnly
                placeholder="Upload artwork above"
                className={inputCls}
              />
              <div className="text-[11px] text-muted">PNG, JPG, WebP or GIF · max 2 MB.</div>
            </div>

            <div className="space-y-1">
              <div className={labelCls}>Image size / fill</div>
              <select
                value={slide.layout ?? "compact"}
                onChange={(e) => patchSlide(i, { layout: e.target.value as BannerLayout })}
                className={`${inputCls} cursor-pointer`}
              >
                <option value="compact">Compact icon (32–36px)</option>
                <option value="logo">Large logo (44–48px)</option>
                <option value="full">Full-bleed background</option>
              </select>
            </div>

            <div className="space-y-1">
              <div className={labelCls}>Click link (route or URL, optional)</div>
              <input
                value={slide.href ?? ""}
                placeholder="/rewards or https://…"
                onChange={(e) => patchSlide(i, { href: e.target.value })}
                className={inputCls}
              />
            </div>

            <PromotionOptionsEditor slide={slide} wallet={wallet} surface={surface} onChange={promotion=>patchSlide(i,{promotion})}/>
            {/* Scheduling */}
            <div className="space-y-2 rounded-xl border border-foreground/10 bg-foreground/[0.03] p-3">
              <div className="flex items-center gap-1.5">
                <CalendarClock className="w-3.5 h-3.5 text-primary" />
                <span className={labelCls}>Schedule (optional)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="space-y-1">
                  <div className="text-[10.5px] text-muted uppercase tracking-widest">Start</div>
                  <input
                    type="datetime-local"
                    value={isoToLocalInput(slide.schedule?.startAt)}
                    onChange={(e) =>
                      patchSchedule(i, { startAt: localInputToIso(e.target.value) })
                    }
                    className={inputCls}
                  />
                </div>
                <div className="space-y-1">
                  <div className="text-[10.5px] text-muted uppercase tracking-widest">End</div>
                  <input
                    type="datetime-local"
                    value={isoToLocalInput(slide.schedule?.endAt)}
                    onChange={(e) => patchSchedule(i, { endAt: localInputToIso(e.target.value) })}
                    className={inputCls}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <div className="text-[10.5px] text-muted uppercase tracking-widest">
                  Days of week (none selected = every day)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {DAY_LABELS.map((d, day) => {
                    const on = !!slide.schedule?.days?.includes(day);
                    return (
                      <button
                        key={d}
                        type="button"
                        aria-pressed={on}
                        onClick={() => {
                          const days = new Set(slide.schedule?.days ?? []);
                          if (on) days.delete(day);
                          else days.add(day);
                          patchSchedule(i, {
                            days: days.size ? [...days].sort((a, b) => a - b) : null,
                          });
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest cursor-pointer transition ${
                          on
                            ? "bg-primary/15 border border-primary/40 text-primary"
                            : "bg-foreground/5 border border-foreground/10 text-muted hover:text-foreground"
                        }`}
                      >
                        {d}
                      </button>
                    );
                  })}
                </div>
              </div>
              {(slide.schedule?.startAt || slide.schedule?.endAt || slide.schedule?.days) && (
                <button
                  type="button"
                  onClick={() => patchSlide(i, { schedule: null })}
                  className={btnGhost}
                >
                  Clear schedule
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 items-end">
              <div className="space-y-1">
                <div className={labelCls}>Theme</div>
                <select
                  value={slide.theme ?? "swap"}
                  onChange={(e) => patchSlide(i, { theme: e.target.value as "swap" | "bridge" })}
                  className={`${inputCls} cursor-pointer`}
                >
                  <option value="swap">Swap (violet/blue)</option>
                  <option value="bridge">Bridge (teal)</option>
                </select>
              </div>
              <Toggle
                label="Placement enabled"
                value={slide.isActive !== false}
                onChange={(v) => patchSlide(i, { isActive: v })}
              />
            </div>
          </div>
        );
      })}

      <DockedAdEditor wallet={wallet} value={cfg.banners.docked} onChange={docked=>setCfg({...cfg,banners:{...cfg.banners,docked}})}/>
      <div className={cardCls}>
        <button type="button" onClick={addSlide} className={btnGhost}>
          <Plus className="w-3.5 h-3.5 inline mr-1 -mt-0.5" /> Add banner
        </button>
        {error && (
          <div className="flex items-start gap-2 text-amber-400 bg-amber-500/5 border border-amber-500/20 rounded-lg px-3 py-2">
            <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {saved && (
          <div className="flex items-center gap-2 text-primary">
            <Check className="w-3.5 h-3.5" /> Saved — drafts stay private; published placements follow their schedules.
          </div>
        )}
        <button type="button" onClick={save} disabled={saving} className={btnPrimary}>
          {saving ? "Saving…" : "Save banners"}
        </button>
      </div>

      {/* Engagement analytics */}
      <div className={cardCls}>
        <div className="flex items-center justify-between">
          <span className={labelCls}>Engagement · last 30 days</span>
          <button type="button" onClick={loadStats} className={btnGhost}>
            <RefreshCw className="w-3.5 h-3.5 inline mr-1 -mt-0.5" /> Refresh
          </button>
        </div>
        {statsError && (
          <div className="flex items-start gap-2 text-amber-400">
            <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            <span>{statsError}</span>
          </div>
        )}
        {!stats ? (
          <div className="text-muted">Loading analytics…</div>
        ) : stats.length === 0 ? (
          <div className="text-muted">No banner views recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12px]">
              <thead className="text-[10.5px] uppercase tracking-widest text-muted">
                <tr>
                  <th scope="col" className="py-1.5 pr-3">Surface</th>
                  <th scope="col" className="py-1.5 pr-3">Banner</th>
                  <th scope="col" className="py-1.5 pr-3">Views</th>
                  <th scope="col" className="py-1.5 pr-3">Clicks</th>
                  <th scope="col" className="py-1.5">CTR</th>
                </tr>
              </thead>
              <tbody>
                {stats.map((s) => (
                  <tr key={`${s.surface}-${s.slideId}`} className="border-t border-foreground/5">
                    <td className="py-1.5 pr-3 text-muted">{s.surface}</td>
                    <td className="py-1.5 pr-3 text-foreground break-all">{s.slideId}</td>
                    <td className="py-1.5 pr-3">{s.impressions}</td>
                    <td className="py-1.5 pr-3">{s.clicks}</td>
                    <td className="py-1.5 text-primary">{s.ctr.toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------- Partners ------------------------------ */

function PartnersPanel({ wallet }: { wallet: string }) {
  const [cfg, setCfg] = useState<AppConfig>(DEFAULT_APP_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [uploading, setUploading] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    fetchAdminConfig(wallet)
      .then((c) => alive && setCfg(c))
      .catch((e) => alive && setError(e?.message ?? "Failed to load partners"))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [wallet]);

  const partners = cfg.partners ?? [];
  const patchList = (next: PartnerCard[]) => setCfg({ ...cfg, partners: next });
  const patch = (i: number, next: Partial<PartnerCard>) =>
    patchList(partners.map((p, idx) => (idx === i ? { ...p, ...next } : p)));

  const add = () =>
    patchList([
      ...partners,
      {
        id: `partner-${Date.now()}`,
        name: "New partner",
        tagline: "",
        category: "",
        status: "",
        imageUrl: "",
        ctaLabel: "Participate",
        href: "",
        about: "",
        totalRewards: "",
        featured: false,
        isActive: true,
        links: [],
        campaigns: [],
      },
    ]);

  const remove = (i: number) => patchList(partners.filter((_, idx) => idx !== i));

  const move = (i: number, dir: -1 | 1) => {
    const next = [...partners];
    const to = i + dir;
    if (to < 0 || to >= next.length) return;
    [next[i], next[to]] = [next[to], next[i]];
    patchList(next);
  };

  const upload = async (i: number, file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (file.size > 2_000_000) {
      setError("Image is larger than 2 MB — please compress it first.");
      return;
    }
    setUploading(i);
    try {
      const { url } = await uploadBannerImage(wallet, file);
      patch(i, { imageUrl: url });
    } catch (e: any) {
      setError(e?.message ?? "Upload failed");
    } finally {
      setUploading(null);
    }
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await saveAdminSettings(wallet, { partners });
      await loadAppConfig(true);
      setSaved(true);
    } catch (e: any) {
      setError(e?.message ?? "Failed to save partners");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className={cardCls}>Loading partners…</div>;

  return (
    <div className="space-y-4">
      <div className={cardCls}>
        <span className={labelCls}>Partner cards</span>
        <div className="text-[11px] text-muted leading-relaxed">
          Cards render top-to-bottom on /partners. Mark a card “Featured” to show it as a large
          hero card with a CTA. Every card opens a profile with links, campaigns and about copy.
        </div>
      </div>

      {partners.map((p, i) => (
        <div key={p.id} className={cardCls}>
          <div className="flex items-center justify-between">
            <span className={labelCls}>
              {i + 1} · {p.name || "Untitled"}
            </span>
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => move(i, -1)} className={btnGhost}>
                ↑
              </button>
              <button type="button" onClick={() => move(i, 1)} className={btnGhost}>
                ↓
              </button>
              <button
                type="button"
                onClick={() => remove(i)}
                className="p-2 rounded-xl bg-red-500/10 border border-red-500/25 text-red-400 cursor-pointer hover:bg-red-500/20"
                aria-label={`Remove ${p.name}`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="space-y-1">
              <div className={labelCls}>Name</div>
              <input value={p.name} maxLength={60} onChange={(e) => patch(i, { name: e.target.value })} className={inputCls} />
            </div>
            <div className="space-y-1">
              <div className={labelCls}>Category</div>
              <input value={p.category ?? ""} maxLength={40} onChange={(e) => patch(i, { category: e.target.value })} className={inputCls} />
            </div>
            <div className="space-y-1">
              <div className={labelCls}>Tagline</div>
              <input value={p.tagline ?? ""} maxLength={120} onChange={(e) => patch(i, { tagline: e.target.value })} className={inputCls} />
            </div>
            <div className="space-y-1">
              <div className={labelCls}>Status badge</div>
              <input value={p.status ?? ""} maxLength={40} onChange={(e) => patch(i, { status: e.target.value })} className={inputCls} />
            </div>
            <div className="space-y-1">
              <div className={labelCls}>CTA label</div>
              <input value={p.ctaLabel ?? ""} maxLength={24} onChange={(e) => patch(i, { ctaLabel: e.target.value })} className={inputCls} />
            </div>
            <div className="space-y-1">
              <div className={labelCls}>CTA link (route or URL)</div>
              <input value={p.href ?? ""} placeholder="/fortune or https://…" onChange={(e) => patch(i, { href: e.target.value })} className={inputCls} />
            </div>
            <div className="space-y-1">
              <div className={labelCls}>Total rewards (display)</div>
              <input value={p.totalRewards ?? ""} maxLength={40} onChange={(e) => patch(i, { totalRewards: e.target.value })} className={inputCls} />
            </div>
            <Toggle label={p.featured ? "Featured card" : "Standard card"} value={!!p.featured} onChange={(v) => patch(i, { featured: v })} />
          </div>

          <div className="space-y-1.5">
            <div className={labelCls}>Logo / artwork</div>
            <div className="flex items-center gap-2.5">
              <div className="h-14 w-14 shrink-0 rounded-lg border border-foreground/10 bg-background overflow-hidden flex items-center justify-center">
                {p.imageUrl ? (
                  <img src={p.imageUrl} alt={`${p.name} logo preview`} className="h-full w-full object-cover" />
                ) : (
                  <ImageIcon className="w-4 h-4 text-muted" />
                )}
              </div>
              <label className={`${btnGhost} inline-flex items-center gap-1.5`}>
                {uploading === i ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                {uploading === i ? "Uploading…" : "Upload image"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                  className="hidden"
                  onChange={(e) => {
                    void upload(i, e.target.files?.[0]);
                    e.currentTarget.value = "";
                  }}
                />
              </label>
              {p.imageUrl && (
                <button type="button" onClick={() => patch(i, { imageUrl: "" })} className={btnGhost}>
                  Remove
                </button>
              )}
            </div>
            <input value={p.imageUrl ?? ""} placeholder="…or paste an image URL" onChange={(e) => patch(i, { imageUrl: e.target.value })} className={inputCls} />
          </div>

          <div className="space-y-1">
            <div className={labelCls}>About (shown in the profile modal)</div>
            <textarea
              value={p.about ?? ""}
              maxLength={1200}
              onChange={(e) => patch(i, { about: e.target.value })}
              className={`${inputCls} min-h-[92px]`}
            />
          </div>

          {/* Links */}
          <div className="space-y-2 rounded-xl border border-foreground/10 bg-foreground/[0.03] p-3">
            <span className={labelCls}>Social / external links</span>
            {(p.links ?? []).map((l, li) => (
              <div key={li} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_auto] gap-2">
                <input
                  value={l.label}
                  placeholder="Label"
                  onChange={(e) =>
                    patch(i, { links: (p.links ?? []).map((x, xi) => (xi === li ? { ...x, label: e.target.value } : x)) })
                  }
                  className={inputCls}
                />
                <input
                  value={l.url}
                  placeholder="https://…"
                  onChange={(e) =>
                    patch(i, { links: (p.links ?? []).map((x, xi) => (xi === li ? { ...x, url: e.target.value } : x)) })
                  }
                  className={inputCls}
                />
                <button
                  type="button"
                  onClick={() => patch(i, { links: (p.links ?? []).filter((_, xi) => xi !== li) })}
                  className={btnGhost}
                  aria-label="Remove link"
                >
                  ×
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => patch(i, { links: [...(p.links ?? []), { label: "", url: "" }] })}
              className={btnGhost}
            >
              <Plus className="w-3.5 h-3.5 inline mr-1 -mt-0.5" /> Add link
            </button>
          </div>

          {/* Campaigns */}
          <div className="space-y-2 rounded-xl border border-foreground/10 bg-foreground/[0.03] p-3">
            <span className={labelCls}>Active campaigns</span>
            {(p.campaigns ?? []).map((c, ci) => (
              <div key={ci} className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto] gap-2">
                <input
                  value={c.title}
                  placeholder="Title"
                  onChange={(e) =>
                    patch(i, { campaigns: (p.campaigns ?? []).map((x, xi) => (xi === ci ? { ...x, title: e.target.value } : x)) })
                  }
                  className={inputCls}
                />
                <input
                  value={c.reward ?? ""}
                  placeholder="Reward"
                  onChange={(e) =>
                    patch(i, { campaigns: (p.campaigns ?? []).map((x, xi) => (xi === ci ? { ...x, reward: e.target.value } : x)) })
                  }
                  className={inputCls}
                />
                <input
                  value={c.href ?? ""}
                  placeholder="Link"
                  onChange={(e) =>
                    patch(i, { campaigns: (p.campaigns ?? []).map((x, xi) => (xi === ci ? { ...x, href: e.target.value } : x)) })
                  }
                  className={inputCls}
                />
                <button
                  type="button"
                  onClick={() => patch(i, { campaigns: (p.campaigns ?? []).filter((_, xi) => xi !== ci) })}
                  className={btnGhost}
                  aria-label="Remove campaign"
                >
                  ×
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => patch(i, { campaigns: [...(p.campaigns ?? []), { title: "", reward: "", href: "" }] })}
              className={btnGhost}
            >
              <Plus className="w-3.5 h-3.5 inline mr-1 -mt-0.5" /> Add campaign
            </button>
          </div>

          <Toggle label={p.isActive === false ? "Hidden" : "Live"} value={p.isActive !== false} onChange={(v) => patch(i, { isActive: v })} />
        </div>
      ))}

      <div className={cardCls}>
        <button type="button" onClick={add} className={btnGhost}>
          <Plus className="w-3.5 h-3.5 inline mr-1 -mt-0.5" /> Add partner
        </button>
        {error && (
          <div className="flex items-start gap-2 text-amber-400 bg-amber-500/5 border border-amber-500/20 rounded-lg px-3 py-2">
            <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {saved && (
          <div className="flex items-center gap-2 text-primary">
            <Check className="w-3.5 h-3.5" /> Saved — live for all users.
          </div>
        )}
        <button type="button" onClick={save} disabled={saving} className={btnPrimary}>
          {saving ? "Saving…" : "Save partners"}
        </button>
      </div>
    </div>
  );
}

/* ---------------------------- Quick actions ---------------------------- */

const FLAG_OPTIONS: [string, string][] = [
  ["", "Always visible"],
  ["showMarkets", "Markets flag"],
  ["showPartners", "Partners flag"],
  ["showGames", "Games flag"],
  ["showAssistant", "Assistant flag"],
  ["showActivity", "Activity flag"],
];

function QuickActionsPanel({ wallet }: { wallet: string }) {
  const [cfg, setCfg] = useState<AppConfig>(DEFAULT_APP_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [uploading, setUploading] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    fetchAdminConfig(wallet)
      .then((c) => alive && setCfg(c))
      .catch((e) => alive && setError(e?.message ?? "Failed to load quick actions"))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [wallet]);

  const actions = cfg.quickActions ?? [];
  const patchList = (next: QuickAction[]) => setCfg({ ...cfg, quickActions: next });
  const patch = (i: number, next: Partial<QuickAction>) =>
    patchList(actions.map((a, idx) => (idx === i ? { ...a, ...next } : a)));

  const add = () =>
    patchList([
      ...actions,
      {
        id: `qa-${Date.now()}`,
        label: "New tile",
        hint: "",
        to: "/",
        hash: null,
        iconKind: "lucide",
        icon: "Sparkles",
        imageUrl: null,
        flag: null,
        isActive: true,
      },
    ]);

  const remove = (i: number) => patchList(actions.filter((_, idx) => idx !== i));

  const move = (i: number, dir: -1 | 1) => {
    const next = [...actions];
    const to = i + dir;
    if (to < 0 || to >= next.length) return;
    [next[i], next[to]] = [next[to], next[i]];
    patchList(next);
  };

  const upload = async (i: number, file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (file.size > 2_000_000) {
      setError("Image is larger than 2 MB — please compress it first.");
      return;
    }
    setUploading(i);
    try {
      const { url } = await uploadBannerImage(wallet, file);
      patch(i, { imageUrl: url, iconKind: "image", iconFit: "cover" });
    } catch (e: any) {
      setError(e?.message ?? "Upload failed");
    } finally {
      setUploading(null);
    }
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await saveAdminSettings(wallet, { quickActions: actions });
      await loadAppConfig(true);
      setSaved(true);
    } catch (e: any) {
      setError(e?.message ?? "Failed to save quick actions");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className={cardCls}>Loading quick actions…</div>;

  return (
    <div className="space-y-4">
      <div className={cardCls}>
        <span className={labelCls}>Home quick actions</span>
        <div className="text-[11px] text-muted leading-relaxed">
          Tiles render left-to-right under the Home balance card. Pick a built-in icon, a 3D kit
          illustration, or upload your own logo. Publishing an empty list restores the defaults.
        </div>
        {/* Live preview of the tile grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
          {actions
            .filter((a) => a.isActive !== false)
            .map((a) => (
              <div
                key={a.id}
                className="rounded-xl border border-foreground/10 bg-background p-2.5 min-h-[70px] flex flex-col justify-between"
              >
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-primary/12 text-primary">
                  <ActionIcon kind={a.iconKind} name={a.icon} imageUrl={a.imageUrl} fit={a.iconFit} className={a.iconFit === "cover" ? "h-full w-full" : "h-4 w-4"} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-foreground text-[11px] font-black uppercase tracking-widest">
                    {a.label}
                  </span>
                  <span className="block truncate text-[9.5px] uppercase tracking-widest text-muted">
                    {a.hint}
                  </span>
                </span>
              </div>
            ))}
        </div>
      </div>

      {actions.map((a, i) => (
        <div key={a.id} className={cardCls}>
          <div className="flex items-center justify-between">
            <span className={labelCls}>
              {i + 1} · {a.label || "Untitled"}
            </span>
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => move(i, -1)} className={btnGhost} aria-label="Move up">
                ↑
              </button>
              <button type="button" onClick={() => move(i, 1)} className={btnGhost} aria-label="Move down">
                ↓
              </button>
              <button
                type="button"
                onClick={() => remove(i)}
                className="p-2 rounded-xl bg-red-500/10 border border-red-500/25 text-red-400 cursor-pointer hover:bg-red-500/20"
                aria-label={`Remove ${a.label}`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="space-y-1">
              <div className={labelCls}>Label</div>
              <input value={a.label} maxLength={24} onChange={(e) => patch(i, { label: e.target.value })} className={inputCls} />
            </div>
            <div className="space-y-1">
              <div className={labelCls}>Hint (small text)</div>
              <input value={a.hint ?? ""} maxLength={40} onChange={(e) => patch(i, { hint: e.target.value })} className={inputCls} />
            </div>
            <div className="space-y-1">
              <div className={labelCls}>Link (route or URL)</div>
              <input value={a.to} placeholder="/rewards or https://…" onChange={(e) => patch(i, { to: e.target.value })} className={inputCls} />
            </div>
            <div className="space-y-1">
              <div className={labelCls}>Hash (optional)</div>
              <input value={a.hash ?? ""} placeholder="earn" onChange={(e) => patch(i, { hash: e.target.value })} className={inputCls} />
            </div>
            <div className="space-y-1">
              <div className={labelCls}>Visibility flag</div>
              <select
                value={a.flag ?? ""}
                onChange={(e) => patch(i, { flag: e.target.value || null })}
                className={inputCls}
              >
                {FLAG_OPTIONS.map(([v, label]) => (
                  <option key={v} value={v}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <Toggle
              label={a.isActive !== false ? "Visible on Home" : "Hidden"}
              value={a.isActive !== false}
              onChange={(v) => patch(i, { isActive: v })}
            />
          </div>

          {/* Icon source */}
          <div className="space-y-2 rounded-xl border border-foreground/10 bg-foreground/[0.03] p-3">
            <span className={labelCls}>Icon</span>
            <div className="flex flex-wrap gap-1.5">
              {(["lucide", "kit", "image"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => patch(i, { iconKind: k })}
                  className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest cursor-pointer transition ${
                    (a.iconKind ?? "lucide") === k
                      ? "bg-primary/15 border border-primary/40 text-primary"
                      : "bg-foreground/5 border border-foreground/10 text-muted hover:text-foreground"
                  }`}
                >
                  {k === "lucide" ? "Icon library" : k === "kit" ? "3D kit" : "Upload"}
                </button>
              ))}
            </div>

            {(a.iconKind === "image" || a.iconKind === "kit") && (
              <div className="rounded-xl border border-primary/25 bg-primary/[0.06] p-2.5">
                <Toggle
                  label={
                    a.iconFit === "cover"
                      ? "Full-bleed artwork — fills the tile edge-to-edge"
                      : "Padded artwork — small icon inside a background"
                  }
                  value={a.iconFit === "cover"}
                  onChange={(v) => patch(i, { iconFit: v ? "cover" : "contain" })}
                />
              </div>
            )}


            {(a.iconKind ?? "lucide") === "lucide" && (
              <div className="grid grid-cols-8 gap-1.5">
                {ACTION_ICON_NAMES.map((name) => (
                  <button
                    key={name}
                    type="button"
                    title={name}
                    onClick={() => patch(i, { icon: name })}
                    className={`grid place-items-center h-9 rounded-lg cursor-pointer transition ${
                      a.icon === name
                        ? "bg-primary/15 border border-primary/40 text-primary"
                        : "bg-foreground/5 border border-foreground/10 text-muted hover:text-foreground"
                    }`}
                  >
                    <ActionIcon kind="lucide" name={name} className="h-4 w-4" />
                  </button>
                ))}
              </div>
            )}

            {a.iconKind === "kit" && (
              <div className="grid grid-cols-8 gap-1.5">
                {KIT_ICON_NAMES.map((name) => (
                  <button
                    key={name}
                    type="button"
                    title={name}
                    onClick={() => patch(i, { icon: name })}
                    className={`grid place-items-center h-9 rounded-lg cursor-pointer transition ${
                      a.icon === name
                        ? "bg-primary/15 border border-primary/40"
                        : "bg-foreground/5 border border-foreground/10 hover:bg-foreground/10"
                    }`}
                  >
                    <ActionIcon kind="kit" name={name} className="h-6 w-6" />
                  </button>
                ))}
              </div>
            )}




            {a.iconKind === "image" && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-2.5">
                  <div className="h-12 w-12 shrink-0 rounded-lg border border-foreground/10 bg-background overflow-hidden flex items-center justify-center">
                    {a.imageUrl ? (
                      <img
                        src={a.imageUrl}
                        alt={`${a.label} icon preview`}
                        className={`h-full w-full ${a.iconFit === "cover" ? "object-cover" : "object-contain"}`}
                      />
                    ) : (
                      <ImageIcon className="w-4 h-4 text-muted" />
                    )}
                  </div>
                  <label className={`${btnGhost} inline-flex items-center gap-1.5`}>
                    {uploading === i ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    {uploading === i ? "Uploading…" : "Upload icon"}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                      className="hidden"
                      onChange={(e) => {
                        void upload(i, e.target.files?.[0]);
                        e.currentTarget.value = "";
                      }}
                    />
                  </label>
                  {a.imageUrl && (
                    <button type="button" onClick={() => patch(i, { imageUrl: "" })} className={btnGhost}>
                      Remove
                    </button>
                  )}
                </div>
                <input
                  value={a.imageUrl ?? ""}
                  placeholder="…or paste an image URL"
                  onChange={(e) => patch(i, { imageUrl: e.target.value })}
                  className={inputCls}
                />
              </div>
            )}

          </div>
        </div>
      ))}

      <div className={`${cardCls} flex flex-wrap items-center gap-2`}>
        <button type="button" onClick={add} className={`${btnGhost} inline-flex items-center gap-1.5`}>
          <Plus className="w-3.5 h-3.5" /> Add tile
        </button>
        {error && <span className="text-red-400 text-[11px]">{error}</span>}
        {saved && (
          <span className="inline-flex items-center gap-1 text-primary text-[11px] font-black uppercase tracking-widest">
            <Check className="w-3.5 h-3.5" /> Published
          </span>
        )}
        <button type="button" onClick={save} disabled={saving} className={btnPrimary}>
          {saving ? "Saving…" : "Save quick actions"}
        </button>
      </div>
    </div>
  );
}

/* ------------------------------ Page themes ----------------------------- */

const PAGE_TITLES: Record<PageKey, string> = {
  home: "Home dashboard",
  wallet: "Wallet",
  rewards: "Rewards",
  account: "Account",
  markets: "Markets",
  partners: "Partners",
  activity: "Activity",
  swap: "Trade / Swap",
};

const GRADIENT_PRESETS: [string, string, string, string][] = [
  ["Emerald", "#064e3b", "#0d9488", "#052e2b"],
  ["Violet", "#312e81", "#6d28d9", "#1e1b4b"],
  ["Sunset", "#7c2d12", "#db2777", "#4c0519"],
  ["Ocean", "#0f172a", "#0e7490", "#082f49"],
  ["Gold", "#78350f", "#f59e0b", "#451a03"],
  ["Slate", "#111827", "#374151", "#0b1220"],
];

/** Per-page hero artwork, gradients, backgrounds and label overrides. */
function PagesPanel({ wallet }: { wallet: string }) {
  const [cfg, setCfg] = useState<AppConfig>(DEFAULT_APP_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [uploading, setUploading] = useState<"bg" | "art" | null>(null);
  const [pageKey, setPageKey] = useState<PageKey>("home");

  useEffect(() => {
    let alive = true;
    fetchAdminConfig(wallet)
      .then((c) => alive && setCfg(c))
      .catch((e) => alive && setError(e?.message ?? "Failed to load page settings"))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [wallet]);

  const pages = cfg.pages ?? DEFAULT_APP_CONFIG.pages;
  const page = pages[pageKey];
  const hero = page.hero;
  const slots = PAGE_LABEL_SLOTS[pageKey];
  const iconSlots = PAGE_ICON_SLOTS[pageKey] ?? [];
  const [iconUploading, setIconUploading] = useState<string | null>(null);

  const patchIcon = (slot: string, next: Partial<PageIconSetting>) => {
    const current = page.icons?.[slot] ?? defaultPageIcon(pageKey, slot);
    setCfg({
      ...cfg,
      pages: {
        ...pages,
        [pageKey]: { ...page, icons: { ...page.icons, [slot]: { ...current, ...next } } },
      },
    });
  };

  const uploadIcon = async (slot: string, file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (file.size > 2_000_000) {
      setError("Image is larger than 2 MB — please compress it first.");
      return;
    }
    setIconUploading(slot);
    try {
      const { url } = await uploadBannerImage(wallet, file);
      patchIcon(slot, { kind: "image", imageUrl: url });
    } catch (e: any) {
      setError(e?.message ?? "Upload failed");
    } finally {
      setIconUploading(null);
    }
  };


  const patchHero = (next: Partial<typeof hero>) =>
    setCfg({ ...cfg, pages: { ...pages, [pageKey]: { ...page, hero: { ...hero, ...next } } } });
  const patchLabel = (slot: string, value: string) =>
    setCfg({
      ...cfg,
      pages: {
        ...pages,
        [pageKey]: { ...page, labels: { ...page.labels, [slot]: value } },
      },
    });

  const upload = async (target: "bg" | "art", file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (file.size > 2_000_000) {
      setError("Image is larger than 2 MB — please compress it first.");
      return;
    }
    setUploading(target);
    try {
      const { url } = await uploadBannerImage(wallet, file);
      if (target === "bg") patchHero({ backgroundImageUrl: url });
      else patchHero({ artworkUrl: url, artworkKind: "image" });
    } catch (e: any) {
      setError(e?.message ?? "Upload failed");
    } finally {
      setUploading(null);
    }
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await saveAdminSettings(wallet, { pages: cfg.pages });
      await loadAppConfig(true);
      setSaved(true);
    } catch (e: any) {
      setError(e?.message ?? "Failed to save page settings");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className={cardCls}>Loading page settings…</div>;

  const heroVariant =
    pageKey === "wallet" || pageKey === "rewards" || pageKey === "account" ? pageKey : "home";

  return (
    <div className="space-y-4">
      <div className={cardCls}>
        <span className={labelCls}>Page</span>
        <div className="flex flex-wrap gap-1.5">
          {PAGE_KEYS.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setPageKey(k)}
              className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest cursor-pointer transition ${
                pageKey === k
                  ? "bg-primary/15 border border-primary/40 text-primary"
                  : "bg-foreground/5 border border-foreground/10 text-muted hover:text-foreground"
              }`}
            >
              {PAGE_TITLES[k]}
            </button>
          ))}
        </div>
        <div className="text-[11px] text-muted leading-relaxed">
          Header copy, hero gradient, background artwork and section labels for{" "}
          <span className="text-foreground">{PAGE_TITLES[pageKey]}</span>. Leave a field blank to keep the
          built-in design.
        </div>
      </div>

      {/* Live hero preview */}
      <div className={cardCls}>
        <span className={labelCls}>Hero preview</span>
        <HeroCard hero={hero} variant={heroVariant as any} className="p-5">
          <p className="relative font-mono text-[10px] font-black uppercase tracking-[0.18em] opacity-80">
            {hero.eyebrow || PAGE_TITLES[pageKey]}
          </p>
          <p className="relative mt-1 text-[30px] font-black leading-none">
            {hero.title || PAGE_TITLES[pageKey]}
          </p>
          <div className="fb-hero-tile relative mt-4 p-3 font-mono text-[10.5px]">
            {hero.subtitle || "Sample hero content"}
          </div>
        </HeroCard>
      </div>

      {/* Header copy */}
      <div className={cardCls}>
        <span className={labelCls}>Header copy</span>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className="space-y-1">
            <div className={labelCls}>Eyebrow (small line)</div>
            <input
              value={hero.eyebrow ?? ""}
              maxLength={60}
              onChange={(e) => patchHero({ eyebrow: e.target.value })}
              className={inputCls}
            />
          </div>
          <div className="space-y-1">
            <div className={labelCls}>Title</div>
            <input
              value={hero.title ?? ""}
              maxLength={60}
              onChange={(e) => patchHero({ title: e.target.value })}
              className={inputCls}
            />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <div className={labelCls}>Subtitle / note</div>
            <input
              value={hero.subtitle ?? ""}
              maxLength={160}
              onChange={(e) => patchHero({ subtitle: e.target.value })}
              className={inputCls}
            />
          </div>
        </div>
      </div>

      {/* Gradient */}
      <div className={cardCls}>
        <span className={labelCls}>Card gradient</span>
        <div className="flex flex-wrap gap-1.5">
          {GRADIENT_PRESETS.map(([name, from, via, to]) => (
            <button
              key={name}
              type="button"
              onClick={() => patchHero({ gradientFrom: from, gradientVia: via, gradientTo: to })}
              className="px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest cursor-pointer border border-foreground/10 text-foreground"
              style={{ background: `linear-gradient(135deg, ${from}, ${via}, ${to})` }}
            >
              {name}
            </button>
          ))}
          <button
            type="button"
            onClick={() => patchHero({ gradientFrom: null, gradientVia: null, gradientTo: null })}
            className={btnGhost}
          >
            Use built-in
          </button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ["gradientFrom", "From"],
              ["gradientVia", "Via"],
              ["gradientTo", "To"],
            ] as const
          ).map(([field, label]) => (
            <div key={field} className="space-y-1">
              <div className={labelCls}>{label}</div>
              <input
                type="color"
                value={(hero[field] as string) || "#0d9488"}
                onChange={(e) => patchHero({ [field]: e.target.value } as any)}
                className="h-9 w-full rounded-xl border border-foreground/15 bg-background cursor-pointer"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Background artwork */}
      <div className={cardCls}>
        <span className={labelCls}>Background image</span>
        <div className="flex items-center gap-2.5">
          <div className="h-12 w-20 shrink-0 overflow-hidden rounded-lg border border-foreground/10 bg-background flex items-center justify-center">
            {hero.backgroundImageUrl ? (
              <img src={hero.backgroundImageUrl} alt="Background preview" className="h-full w-full object-cover" />
            ) : (
              <ImageIcon className="w-4 h-4 text-muted" />
            )}
          </div>
          <label className={`${btnGhost} inline-flex items-center gap-1.5`}>
            {uploading === "bg" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
            {uploading === "bg" ? "Uploading…" : "Upload"}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
              className="hidden"
              onChange={(e) => {
                void upload("bg", e.target.files?.[0]);
                e.currentTarget.value = "";
              }}
            />
          </label>
          {hero.backgroundImageUrl && (
            <button type="button" onClick={() => patchHero({ backgroundImageUrl: "" })} className={btnGhost}>
              Remove
            </button>
          )}
        </div>
        <input
          value={hero.backgroundImageUrl ?? ""}
          placeholder="…or paste an image URL"
          onChange={(e) => patchHero({ backgroundImageUrl: e.target.value })}
          className={inputCls}
        />
        <div className="space-y-1">
          <div className={labelCls}>Background opacity · {hero.backgroundOpacity ?? 35}%</div>
          <input
            type="range"
            min={0}
            max={100}
            value={hero.backgroundOpacity ?? 35}
            onChange={(e) => patchHero({ backgroundOpacity: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
        </div>
      </div>

      {/* Corner illustration */}
      <div className={cardCls}>
        <span className={labelCls}>Corner illustration / logo</span>
        <div className="flex flex-wrap gap-1.5">
          {(["kit", "image", "none"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => patchHero({ artworkKind: k })}
              className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest cursor-pointer transition ${
                (hero.artworkKind ?? "none") === k
                  ? "bg-primary/15 border border-primary/40 text-primary"
                  : "bg-foreground/5 border border-foreground/10 text-muted hover:text-foreground"
              }`}
            >
              {k === "kit" ? "3D kit" : k === "image" ? "Upload logo" : "None"}
            </button>
          ))}
        </div>

        {hero.artworkKind === "kit" && (
          <div className="grid grid-cols-8 gap-1.5">
            {KIT_ICON_NAMES.map((name) => (
              <button
                key={name}
                type="button"
                title={name}
                onClick={() => patchHero({ artworkName: name })}
                className={`grid place-items-center h-9 rounded-lg cursor-pointer transition ${
                  hero.artworkName === name
                    ? "bg-primary/15 border border-primary/40"
                    : "bg-foreground/5 border border-foreground/10 hover:bg-foreground/10"
                }`}
              >
                <ActionIcon kind="kit" name={name} className="h-6 w-6" />
              </button>
            ))}
          </div>
        )}

        {hero.artworkKind === "image" && (
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5">
              <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-foreground/10 bg-background flex items-center justify-center">
                {hero.artworkUrl ? (
                  <img src={hero.artworkUrl} alt="Illustration preview" className="h-full w-full object-contain" />
                ) : (
                  <ImageIcon className="w-4 h-4 text-muted" />
                )}
              </div>
              <label className={`${btnGhost} inline-flex items-center gap-1.5`}>
                {uploading === "art" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                {uploading === "art" ? "Uploading…" : "Upload logo"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                  className="hidden"
                  onChange={(e) => {
                    void upload("art", e.target.files?.[0]);
                    e.currentTarget.value = "";
                  }}
                />
              </label>
              {hero.artworkUrl && (
                <button type="button" onClick={() => patchHero({ artworkUrl: "" })} className={btnGhost}>
                  Remove
                </button>
              )}
            </div>
            <input
              value={hero.artworkUrl ?? ""}
              placeholder="…or paste an image URL"
              onChange={(e) => patchHero({ artworkUrl: e.target.value })}
              className={inputCls}
            />
          </div>
        )}

        {hero.artworkKind !== "none" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="space-y-1">
              <div className={labelCls}>Size · {hero.artworkSize ?? 128}px</div>
              <input
                type="range"
                min={40}
                max={320}
                value={hero.artworkSize ?? 128}
                onChange={(e) => patchHero({ artworkSize: Number(e.target.value) })}
                className="w-full cursor-pointer"
              />
            </div>
            <div className="space-y-1">
              <div className={labelCls}>Opacity · {hero.artworkOpacity ?? 20}%</div>
              <input
                type="range"
                min={0}
                max={100}
                value={hero.artworkOpacity ?? 20}
                onChange={(e) => patchHero({ artworkOpacity: Number(e.target.value) })}
                className="w-full cursor-pointer"
              />
            </div>
          </div>
        )}
      </div>

      {/* Labels */}
      <div className={cardCls}>
        <span className={labelCls}>Section labels</span>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {slots.map(([slot, fallback]) => (
            <div key={slot} className="space-y-1">
              <div className={labelCls}>{fallback}</div>
              <input
                value={page.labels?.[slot] ?? ""}
                placeholder={fallback}
                maxLength={120}
                onChange={(e) => patchLabel(slot, e.target.value)}
                className={inputCls}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Icons */}
      {iconSlots.length > 0 && (
        <div className={cardCls}>
          <span className={labelCls}>Icons & logos</span>
          <div className="text-[11px] text-muted leading-relaxed">
            Swap the built-in artwork for a 3D kit asset, a line icon or your own upload.
          </div>
          <div className="space-y-3">
            {iconSlots.map(([slot, title]) => {
              const icon = page.icons?.[slot] ?? defaultPageIcon(pageKey, slot);
              const kind = icon.kind ?? "kit";
              return (
                <div key={slot} className="space-y-2 rounded-2xl border border-foreground/10 bg-foreground/5 p-3">
                  <div className="flex items-center gap-2">
                    <span className="grid h-10 w-10 place-items-center overflow-hidden rounded-xl bg-black/30">
                      {kind !== "none" && (
                        <ActionIcon
                          kind={kind === "lucide" ? "lucide" : kind === "image" ? "image" : "kit"}
                          name={icon.name}
                          imageUrl={icon.imageUrl}
                          className="h-8 w-8"
                        />
                      )}
                    </span>
                    <span className="text-[11px] font-black uppercase tracking-widest text-foreground">
                      {title}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {(["kit", "lucide", "image", "none"] as const).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => patchIcon(slot, { kind: k })}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest cursor-pointer transition ${
                          kind === k
                            ? "bg-primary/15 border border-primary/40 text-primary"
                            : "bg-foreground/5 border border-foreground/10 text-muted hover:text-foreground"
                        }`}
                      >
                        {k === "kit" ? "3D kit" : k === "lucide" ? "Line icon" : k === "image" ? "Upload" : "None"}
                      </button>
                    ))}
                  </div>

                  {(kind === "kit" || kind === "lucide") && (
                    <select
                      value={icon.name ?? ""}
                      onChange={(e) => patchIcon(slot, { name: e.target.value })}
                      className={inputCls}
                    >
                      <option value="">Built-in default</option>
                      {(kind === "kit" ? KIT_ICON_NAMES : ACTION_ICON_NAMES).map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  )}

                  {kind === "image" && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className={btnGhost}>
                          {iconUploading === slot ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Upload className="w-3.5 h-3.5" />
                          )}
                          Upload image
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => void uploadIcon(slot, e.target.files?.[0])}
                          />
                        </label>
                        {icon.imageUrl && (
                          <button
                            type="button"
                            onClick={() => patchIcon(slot, { imageUrl: "" })}
                            className={btnGhost}
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      <input
                        value={icon.imageUrl ?? ""}
                        placeholder="…or paste an image URL"
                        onChange={(e) => patchIcon(slot, { imageUrl: e.target.value })}
                        className={inputCls}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}



      <div className={`${cardCls} flex flex-wrap items-center gap-2`}>
        {error && <span className="text-red-400 text-[11px]">{error}</span>}
        {saved && (
          <span className="inline-flex items-center gap-1 text-primary text-[11px] font-black uppercase tracking-widest">
            <Check className="w-3.5 h-3.5" /> Published
          </span>
        )}
        <button type="button" onClick={save} disabled={saving} className={btnPrimary}>
          {saving ? "Saving…" : "Save page settings"}
        </button>
      </div>
    </div>
  );
}

