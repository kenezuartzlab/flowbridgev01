import { describe, expect, it } from "vitest";
import { DEFAULT_APP_CONFIG, mergeAppConfig } from "./appConfig";
import { getDisabledFeatureMessage } from "./featureMessages";
import { isPublicFeatureEnabled, type PublicFeatureFlag } from "@/components/layout/FeatureAvailability";

const flags = DEFAULT_APP_CONFIG.flags;

describe("disabled feature messages", () => {
  it("uses the maintenance choice", () => {
    const message = getDisabledFeatureMessage("Swap", { ...flags, disabledMessageStyle: "maintenance" });
    expect(message.title).toBe("Swap is under maintenance");
    expect(message.body).toContain("temporarily unavailable");
  });

  it("uses the updating choice", () => {
    const message = getDisabledFeatureMessage("Bridge", { ...flags, disabledMessageStyle: "updating" });
    expect(message.title).toBe("We’re updating Bridge");
    expect(message.body).toContain("available again shortly");
  });

  it("uses the temporarily unavailable choice", () => {
    const message = getDisabledFeatureMessage("Markets", { ...flags, disabledMessageStyle: "unavailable" });
    expect(message.badge).toBe("Temporarily unavailable");
    expect(message.title).toBe("Markets is temporarily unavailable");
  });

  it("offers a warm friendly choice", () => {
    const message = getDisabledFeatureMessage("Flow AI", { ...flags, disabledMessageStyle: "friendly" });
    expect(message.title).toBe("A little pause for Flow AI");
    expect(message.body).toContain("Thanks for bearing with us");
  });

  it("lets Ops replace the body with a custom friendly message", () => {
    const message = getDisabledFeatureMessage("Games", {
      ...flags,
      disabledMessageStyle: "friendly",
      disabledMessageCustom: "  We’re tidying up the arcade. Thanks for your patience!  ",
    });
    expect(message.body).toBe("We’re tidying up the arcade. Thanks for your patience!");
    expect(message.title).toBe("A little pause for Games");
  });

  it.each([
    "showMarkets",
    "showPartners",
    "showGames",
    "showAssistant",
    "showActivity",
    "swapEnabled",
    "bridgeEnabled",
  ] as PublicFeatureFlag[])("disables %s only when Ops switches it off", (flag) => {
    expect(isPublicFeatureEnabled({ ...flags, [flag]: false }, flag)).toBe(false);
    expect(isPublicFeatureEnabled({ ...flags, [flag]: true }, flag)).toBe(true);
  });

  it("preserves valid Ops choices and rejects an unknown stored style", () => {
    expect(mergeAppConfig({ flags: { disabledMessageStyle: "updating", disabledMessageCustom: "Back shortly" } }).flags)
      .toMatchObject({ disabledMessageStyle: "updating", disabledMessageCustom: "Back shortly" });
    expect(mergeAppConfig({ flags: { disabledMessageStyle: "unexpected" } }).flags.disabledMessageStyle)
      .toBe(DEFAULT_APP_CONFIG.flags.disabledMessageStyle);
  });
});
