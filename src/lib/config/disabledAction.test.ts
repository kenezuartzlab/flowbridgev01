import { describe, expect, it } from "vitest";
import { disabledFeatureAction, normalizeDisabledActions, normalizeDisabledRedirect } from "./disabledAction";
import { DEFAULT_APP_CONFIG, mergeAppConfig } from "./appConfig";

describe("disabled feature redirect", () => {
  it("accepts in-app paths and https sites only", () => {
    expect(normalizeDisabledRedirect("/earn")).toBe("/earn");
    expect(normalizeDisabledRedirect(" https://bridge.botchain.ai/ ")).toBe("https://bridge.botchain.ai/");
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "http://example.com", "//evil.example", "example.com", "https://user:pw@example.com", "https://localhost", "/a b", ""]) {
      expect(normalizeDisabledRedirect(bad)).toBe("");
    }
  });

  it("shows no button without a destination and a default label without a custom one", () => {
    expect(disabledFeatureAction({}, "bridgeEnabled")).toBeNull();
    expect(disabledFeatureAction({ bridgeEnabled: { label: "Only a label", url: "" } }, "bridgeEnabled")).toBeNull();
    expect(disabledFeatureAction({ bridgeEnabled: { label: "", url: "/earn" } }, "bridgeEnabled"))
      .toEqual({ label: "Continue", url: "/earn", external: false });
    expect(disabledFeatureAction({ bridgeEnabled: { label: "Use the official bridge", url: "https://bridge.botchain.ai/" } }, "bridgeEnabled"))
      .toEqual({ label: "Use the official bridge", url: "https://bridge.botchain.ai/", external: true });
  });

  it("keeps each feature's button separate", () => {
    const actions = { bridgeEnabled: { label: "Go", url: "/earn" } };
    expect(disabledFeatureAction(actions, "swapEnabled")).toBeNull();
  });

  it("drops unknown features and unsafe destinations when settings load", () => {
    expect(normalizeDisabledActions({ bridgeEnabled: { label: " Go ", url: "javascript:1" }, other: { label: "x", url: "/x" }, showGames: { label: "Play elsewhere", url: "/earn" } }))
      .toEqual({ bridgeEnabled: { label: "Go", url: "" }, showGames: { label: "Play elsewhere", url: "/earn" } });
    expect(DEFAULT_APP_CONFIG.flags.disabledActions).toEqual({});
    expect(mergeAppConfig({ flags: { disabledActions: { swapEnabled: { label: "Trade later", url: "https://example.com/x" } } } }).flags.disabledActions)
      .toEqual({ swapEnabled: { label: "Trade later", url: "https://example.com/x" } });
  });
});
