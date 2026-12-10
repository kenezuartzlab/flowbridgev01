import type { DisabledMessageStyle, FlagSettings } from "./appConfig";

export interface DisabledFeatureMessage {
  badge: string;
  title: string;
  body: string;
}

/** Visitor-facing copy for an Ops-disabled feature. Custom text replaces only the body. */
export function getDisabledFeatureMessage(
  feature: string,
  flags: Pick<FlagSettings, "disabledMessageStyle" | "disabledMessageCustom">,
): DisabledFeatureMessage {
  const style: DisabledMessageStyle = flags.disabledMessageStyle;
  const custom = flags.disabledMessageCustom.trim();
  const messages: Record<DisabledMessageStyle, DisabledFeatureMessage> = {
    maintenance: {
      badge: "Under maintenance",
      title: `${feature} is under maintenance`,
      body: "This feature is temporarily unavailable while we perform maintenance. Please check back soon.",
    },
    updating: {
      badge: "Update in progress",
      title: `We’re updating ${feature}`,
      body: "We’re making a few improvements. This feature will be available again shortly.",
    },
    unavailable: {
      badge: "Temporarily unavailable",
      title: `${feature} is temporarily unavailable`,
      body: "This feature is unavailable right now. Please try again later.",
    },
    friendly: {
      badge: "We’ll be back soon",
      title: `A little pause for ${feature}`,
      body: `We’re giving ${feature} a little care to make your experience better. Thanks for bearing with us — please check back soon.`,
    },
  };
  const selected = messages[style] ?? messages.maintenance;
  return custom ? { ...selected, body: custom } : selected;
}
