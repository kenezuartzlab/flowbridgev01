import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Construction, ExternalLink } from "lucide-react";
import { useAppConfig, type FlagSettings } from "@/lib/config/appConfig";
import { getDisabledFeatureMessage } from "@/lib/config/featureMessages";
import { disabledFeatureAction, type DisabledFeatureKey } from "@/lib/config/disabledAction";
import { AppTopBar } from "./AppTopBar";
import { BottomNav } from "@/components/nav/BottomNav";

export type PublicFeatureFlag = DisabledFeatureKey;

/** Friendly, actionable replacement for a disabled feature; never a disabled-looking dead end. */
export function FeatureUnavailable({ feature, flag }: { feature: string; flag?: PublicFeatureFlag }) {
  const { flags } = useAppConfig();
  const message = getDisabledFeatureMessage(feature, flags);
  const action = disabledFeatureAction(flags.disabledActions, flag);
  return (
    <section
      role="status"
      aria-live="polite"
      data-feature-unavailable={feature}
      className="fb-surface mx-auto my-5 w-full max-w-md p-5 text-center sm:my-8 sm:p-7"
    >
      <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-primary/12 text-primary">
        <Construction className="h-6 w-6" aria-hidden />
      </span>
      <p className="fb-eyebrow mt-4">{message.badge}</p>
      <h2 className="mt-2 break-words text-xl font-black leading-tight text-foreground">{message.title}</h2>
      <p className="mx-auto mt-3 max-w-sm break-words text-sm leading-relaxed text-muted">{message.body}</p>
      {action && (
        // Ops-chosen destination: a validated in-app path or https site, never opened automatically.
        <a
          href={action.url}
          {...(action.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          data-feature-redirect={action.external ? "external" : "internal"}
          className="mt-5 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-black text-primary-foreground transition-opacity hover:opacity-90"
        >
          <span className="min-w-0 break-words">{action.label}</span>
          {action.external ? <ExternalLink className="h-4 w-4 shrink-0" aria-hidden /> : <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />}
        </a>
      )}
      <Link
        to="/home"
        className="mt-3 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-hairline bg-card px-4 text-sm font-bold text-foreground transition-colors hover:border-primary/40 hover:text-primary"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Back to Home
      </Link>
    </section>
  );
}

/** Prevents disabled route content and its data-fetching hooks from mounting. */
export function FeatureGate({
  flag,
  feature,
  children,
}: {
  flag: PublicFeatureFlag;
  feature: string;
  children: ReactNode;
}) {
  const config = useAppConfig();
  if (isPublicFeatureEnabled(config.flags, flag)) return children;
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppTopBar eyebrow="Feature availability" title={feature} />
      <main className="mx-auto max-w-2xl px-3 pb-24 sm:px-4">
        <FeatureUnavailable feature={feature} flag={flag} />
      </main>
      <BottomNav />
    </div>
  );
}

/** Hides an entry point without affecting the direct-visit maintenance guide. */
export function FeatureVisible({
  flag,
  children,
}: {
  flag: PublicFeatureFlag;
  children: ReactNode;
}) {
  const config = useAppConfig();
  return isPublicFeatureEnabled(config.flags, flag) ? children : null;
}

export function isPublicFeatureEnabled(flags: FlagSettings, flag: PublicFeatureFlag): boolean {
  return flags[flag] !== false;
}
