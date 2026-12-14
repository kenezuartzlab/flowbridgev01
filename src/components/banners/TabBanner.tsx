import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import giftAsset from "@/assets/gift-1.png.asset.json";
import { useAppConfig, type BannerSlide, type BannerSurfaceKey } from "@/lib/config/appConfig";
import { trackBannerClick } from "@/lib/banners/analytics";
import { PromotionBanner } from './PromotionBanner';

const bridgeHero = "/__l5e/assets-v1/11289c81-991d-49ad-a2c1-b3e55906cf5c/bridge-hero.png";

type Variant = "swap" | "bridge" | "rewards" | "activity";

const COPY: Record<
  Variant,
  { title: string; body: string; art: string; href?: string }
> = {
  swap: {
    title: "Swap & Earn FLOW Points",
    body: "Earn points on every qualified swap.",
    art: giftAsset.url,
    href: "/earn",
  },
  bridge: {
    title: "Cross-Chain Bridge",
    body: "Fast. Secure. Multi-chain.",
    art: bridgeHero,
    href: "/activity",
  },
  rewards: {
    title: "Track every FLOW point",
    body: "Rewards, tasks and claim progress.",
    art: giftAsset.url,
  },
  activity: {
    title: "Swaps & bridges, recorded",
    body: "Status, amounts and FLOW earned.",
    art: bridgeHero,
  },
};

const THEME: Record<"swap" | "bridge", { from: string; to: string; fg: string; accent: string }> = {
  swap: {
    from: "var(--fb-banner-swap-from)",
    to: "var(--fb-banner-swap-to)",
    fg: "var(--fb-banner-swap-foreground)",
    accent: "var(--fb-banner-swap-accent)",
  },
  bridge: {
    from: "var(--fb-banner-bridge-from)",
    to: "var(--fb-banner-bridge-to)",
    fg: "var(--fb-banner-bridge-foreground)",
    accent: "var(--fb-banner-bridge-accent)",
  },
};

function toneOf(v: Variant): "swap" | "bridge" {
  return v === "bridge" || v === "activity" ? "bridge" : "swap";
}

/**
 * Compact presentational hero banner shown above the swap / bridge cards.
 * Accepts either a static variant or an admin-published slide. Supports
 * compact icon, larger logo and full-bleed artwork layouts. The whole card is
 * clickable when a link target exists. Never reads or writes execution state.
 */
export function TabBanner({
  variant = "swap",
  slide,
  className = "",
  surface,
  priority = false,
}: {
  variant?: Variant;
  slide?: BannerSlide;
  className?: string;
  /** Enables click analytics for admin-published slides. */
  surface?: BannerSurfaceKey;
  /** First picture a visitor sees: load it now, ahead of other images. */
  priority?: boolean;
}) {
  const { flags } = useAppConfig();
  // Admin previews pass a slide and remain visible even while public banners are hidden.
  if (!slide && !flags.showBanners) return null;
  if (slide?.promotion) return <PromotionBanner slide={slide} surface={surface} priority={priority}/>;
  const base = COPY[variant];
  const title = slide?.title ?? base.title;
  const body = slide?.body ?? base.body;
  const themeKey = slide?.theme ?? toneOf(variant);
  const layout = slide?.layout ?? "compact";
  const art = slide
    ? slide.imageUrl ||
      (layout === "full" ? null : themeKey === "bridge" ? bridgeHero : giftAsset.url)
    : base.art;
  const href = slide ? slide.href || undefined : base.href;
  const t = THEME[themeKey];
  const full = layout === "full" && !!art;
  const artSize =
    layout === "logo" ? "h-11 w-11 sm:h-12 sm:w-12" : "h-8 w-8 sm:h-9 sm:w-9";

  const onActivate = () => {
    if (slide && surface) trackBannerClick(surface, slide.id);
  };

  const inner = (
    <>
      {full ? (
        <img
          src={art || undefined}
          alt=""
          aria-hidden
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : "auto"}
          draggable={false}
          className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover opacity-70"
        />
      ) : (
        <div
          aria-hidden
          className="pointer-events-none absolute -right-5 -top-8 h-20 w-20 rounded-full blur-2xl"
          style={{ background: `${t.accent}40` }}
        />
      )}
      {full && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{ background: `linear-gradient(100deg, ${t.from}E6, ${t.to}66)` }}
        />
      )}
      <div className="relative flex w-full items-center justify-between gap-2 sm:gap-2.5">
        <div className="flex min-w-0 items-center gap-2">
          {art && !full && (
            <img
              src={art}
              alt=""
              aria-hidden
              loading="lazy"
              draggable={false}
              className={`${artSize} shrink-0 select-none object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.35)]`}
            />
          )}
          <div className="min-w-0 font-mono">
            <div
              className="truncate text-[10.5px] font-bold uppercase leading-tight tracking-wide sm:text-[11px]"
              style={{ color: t.fg }}
            >
              {title}
            </div>
            {body && (
              <div className="mt-0.5 line-clamp-1 text-[9.5px] leading-snug opacity-85 sm:text-[10px]">
                {body}
              </div>
            )}
          </div>
        </div>

        {href && (
          <ArrowRight className="h-3.5 w-3.5 shrink-0 opacity-70" style={{ color: t.accent }} />
        )}
      </div>
    </>
  );

  const cls = `relative flex min-h-[58px] w-full items-center overflow-hidden rounded-xl px-3 py-2 text-left shadow-[0_6px_18px_-14px_rgba(0,0,0,0.6)] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#010C1B] sm:min-h-[62px] sm:px-3.5 ${
    href ? "cursor-pointer active:scale-[0.99]" : ""
  } ${className}`;
  const style = {
    background: `linear-gradient(110deg, ${t.from}, ${t.to})`,
    color: t.fg,
    borderTop: `1px solid ${t.accent}33`,
  };
  const ariaLabel = body ? `${title} — ${body}` : title;

  if (href && /^https?:\/\//i.test(href)) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={ariaLabel}
        onClick={onActivate}
        className={cls}
        style={style}
      >
        {inner}
      </a>
    );
  }
  if (href) {
    return (
      <Link to={href} aria-label={ariaLabel} onClick={onActivate} className={cls} style={style}>
        {inner}
      </Link>
    );
  }
  return (
    <section className={cls} style={style} aria-label={ariaLabel}>
      {inner}
    </section>
  );
}
