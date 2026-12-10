/** Optional per-feature button shown on the disabled notice. Pure; shared by client, merge and save validation. */
export const DISABLED_FEATURE_KEYS = [
  "swapEnabled",
  "bridgeEnabled",
  "showMarkets",
  "showPartners",
  "showGames",
  "showActivity",
  "showAssistant",
] as const;
export type DisabledFeatureKey = (typeof DISABLED_FEATURE_KEYS)[number];

export interface DisabledFeatureAction {
  label: string;
  url: string;
}
export type DisabledFeatureActions = Partial<Record<DisabledFeatureKey, DisabledFeatureAction>>;

export const DISABLED_ACTION_LABEL_MAX = 40;
export const DISABLED_ACTION_URL_MAX = 300;
export const DISABLED_ACTION_DEFAULT_LABEL = "Continue";

/**
 * Accepts only an in-app path ("/earn") or a full https:// address.
 * Anything else (javascript:, data:, http:, protocol-relative, credentials) becomes "".
 */
export function normalizeDisabledRedirect(value: unknown): string {
  if (typeof value !== "string") return "";
  const url = value.trim();
  if (!url || url.length > DISABLED_ACTION_URL_MAX || /[\s\\<>"'`]/.test(url)) return "";
  if (url.startsWith("/")) return url.startsWith("//") ? "" : url;
  if (!/^https:\/\//i.test(url)) return "";
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || !parsed.hostname.includes(".") || parsed.username || parsed.password) return "";
    return parsed.toString();
  } catch {
    return "";
  }
}

export function isExternalRedirect(url: string): boolean {
  return /^https:\/\//i.test(url);
}

/** Drops unknown features, unsafe destinations and empty entries. */
export function normalizeDisabledActions(value: unknown): DisabledFeatureActions {
  const out: DisabledFeatureActions = {};
  if (!value || typeof value !== "object") return out;
  const source = value as Record<string, unknown>;
  for (const key of DISABLED_FEATURE_KEYS) {
    const entry = source[key];
    if (!entry || typeof entry !== "object") continue;
    const raw = entry as Record<string, unknown>;
    const url = normalizeDisabledRedirect(raw["url"]);
    const label = typeof raw["label"] === "string" ? raw["label"].trim().slice(0, DISABLED_ACTION_LABEL_MAX) : "";
    if (url || label) out[key] = { label, url };
  }
  return out;
}

/** The button to render for a disabled feature, or null when no safe destination is set. */
export function disabledFeatureAction(
  actions: DisabledFeatureActions | undefined,
  key: DisabledFeatureKey | undefined,
): { label: string; url: string; external: boolean } | null {
  const entry = key ? actions?.[key] : undefined;
  const url = normalizeDisabledRedirect(entry?.url);
  if (!url) return null;
  return { label: entry?.label.trim() || DISABLED_ACTION_DEFAULT_LABEL, url, external: isExternalRedirect(url) };
}
