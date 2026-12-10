/**
 * FlowBridge V9.1 — the single authoritative site navigation model.
 *
 * One concept, one home. Every primary destination is declared here once and
 * consumed by both PrimaryNav (desktop) and BottomNav (mobile) so the two can
 * never drift. Active state is ALWAYS derived from the canonical pathname —
 * never from component position, never from a hardcoded prop. Legacy URLs are
 * preserved: `/` is the long-standing execution workspace and is therefore an
 * alias of `/trade`, so deep links such as `/?mode=swap#bridge` keep working
 * and still light up Trade (and only Trade).
 */
import { BookOpen, Compass, Droplets, History, Home, ArrowLeftRight, CircleUser, Send, Sprout, Wallet } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { FlagSettings } from "@/lib/config/appConfig";

export interface NavDestination {
  id: string;
  label: string;
  to: string;
  Icon: LucideIcon;
  /** Extra path prefixes that belong to this destination. */
  aliases?: string[];
  /** Optional public feature switch controlling this entry point. */
  flag?: keyof FlagSettings;
  /** Render as the physically centred, slightly raised mobile item. */
  primary?: boolean;
}

export const PRIMARY_NAV: NavDestination[] = [
  { id: "home", label: "Home", to: "/home", Icon: Home },
  { id: "explore", label: "Explore", to: "/campaigns", Icon: Compass },
  {
    id: "trade",
    label: "Trade",
    to: "/trade",
    Icon: ArrowLeftRight,
    aliases: ["/"],
    primary: true,
  },
  { id: "wallet", label: "Wallet", to: "/wallet", Icon: Wallet },
  { id: "profile", label: "Profile", to: "/account", Icon: CircleUser },
];

export const MENU_NAV: NavDestination[] = [
  ...PRIMARY_NAV,
  { id: "liquidity", label: "Liquidity", to: "/liquidity", Icon: Droplets },
  { id: "earn", label: "Earn", to: "/earn", Icon: Sprout },
  { id: "activity", label: "Activity", to: "/activity", Icon: History, flag: "showActivity" },
  { id: "multisend", label: "MultiSend", to: "/multisend", Icon: Send },
  { id: "docs", label: "Docs", to: "/docs", Icon: BookOpen },
];

/**
 * V9.2 — operator tooling is NOT consumer navigation. Campaign Studio now lives
 * inside the secure Sets console and is never linked from public surfaces; only
 * "My progress" remains as in-context secondary navigation under Explore.
 */
export const OPERATOR_NAV = [{ id: "participant", label: "My progress", to: "/campaigns/me" }];

export function isNavActive(dest: NavDestination, pathname: string): boolean {
  const paths = [dest.to, ...(dest.aliases ?? [])];
  return paths.some((p) =>
    p === "/" ? pathname === "/" : pathname === p || pathname.startsWith(`${p}/`),
  );
}

export function activeNavId(pathname: string): string | null {
  return PRIMARY_NAV.find((d) => isNavActive(d, pathname))?.id ?? null;
}
