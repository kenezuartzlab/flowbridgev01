import { describe, expect, it } from "vitest";
import vm from "node:vm";
import { EARLY_CONFIG_BOOTSTRAP, EARLY_CONFIG_KEY } from "./earlyConfig";
import { getBannerSurface, mergeAppConfig } from "./appConfig";

const IMG = "/api/banner-image/532956a9-657d-489e-aa6a-5385423e9a7c/a.png";

async function run(config: unknown, opts: { path?: string; search?: string; narrow?: boolean; ok?: boolean } = {}) {
  const links: Array<Record<string, string>> = [];
  const requested: string[] = [];
  const win: Record<string, unknown> = {
    matchMedia: () => ({ matches: opts.narrow ?? false }),
  };
  const sandbox = {
    window: win,
    location: { pathname: opts.path ?? "/", search: opts.search ?? "" },
    fetch: (url: string) => {
      requested.push(url);
      return Promise.resolve({ ok: opts.ok ?? true, json: () => Promise.resolve(config) });
    },
    document: {
      createElement: () => {
        const el: Record<string, unknown> = { attrs: {} };
        el["setAttribute"] = (k: string, v: string) => { (el["attrs"] as Record<string, string>)[k] = v; };
        return el;
      },
      head: { appendChild: (el: Record<string, string>) => links.push(el) },
    },
    Date, Array, RegExp, isFinite, Promise,
  };
  vm.runInNewContext(EARLY_CONFIG_BOOTSTRAP, sandbox);
  const json = await (win[EARLY_CONFIG_KEY] as Promise<unknown>);
  await new Promise((r) => setTimeout(r, 0));
  return { links, requested, json };
}

const slide = (id: string, imageUrl: string, extra: Record<string, unknown> = {}) => ({
  id, title: id, imageUrl, layout: "full", isActive: true, ...extra,
});

describe("early config bootstrap", () => {
  it("requests the public config once and exposes the result", async () => {
    const cfg = { flags: {}, banners: { swap: { slides: [] } } };
    const { requested, json, links } = await run(cfg);
    expect(requested).toEqual(["/api/config"]);
    expect(json).toBe(cfg);
    expect(links).toHaveLength(0);
  });

  it("preloads the same first Swap picture the app renders", async () => {
    const cfg = {
      flags: { showBanners: true },
      banners: {
        swap: {
          intervalMs: 4000,
          slides: [
            slide("off", "/api/banner-image/off.png", { isActive: false }),
            slide("draft", "/api/banner-image/draft.png", { promotion: { status: "draft" } }),
            slide("ended", "/api/banner-image/ended.png", { schedule: { endAt: "2001-01-01T00:00:00Z" } }),
            slide("low", "/api/banner-image/low.png", { promotion: { status: "published" } }),
            slide("top", IMG, { promotion: { status: "published", priority: 5 } }),
          ],
        },
      },
    };
    const { links } = await run(cfg);
    const first = getBannerSurface(mergeAppConfig(cfg), "swap").slides[0];
    expect(first?.imageUrl).toBe(IMG);
    expect(links).toHaveLength(1);
    expect(links[0]).toMatchObject({ rel: "preload", as: "image", href: IMG, attrs: { fetchpriority: "high" } });
  });

  it("uses the phone artwork on narrow screens", async () => {
    const mobile = "/api/banner-image/mobile.png";
    const cfg = { flags: {}, banners: { swap: { slides: [slide("a", IMG, { promotion: { mobileImageUrl: mobile } })] } } };
    expect((await run(cfg, { narrow: true })).links[0]?.["href"]).toBe(mobile);
    expect((await run(cfg, { narrow: false })).links[0]?.["href"]).toBe(IMG);
  });

  it.each([
    ["banners switched off", { flags: { showBanners: false }, banners: { swap: { slides: [slide("a", IMG)] } } }, {}],
    ["an outside picture address", { flags: {}, banners: { swap: { slides: [slide("a", "https://example.com/x.png")] } } }, {}],
    ["a page other than Trade", { flags: {}, banners: { swap: { slides: [slide("a", IMG)] } } }, { path: "/earn" }],
    ["a link that opens another tab", { flags: {}, banners: { swap: { slides: [slide("a", IMG)] } } }, { search: "?tab=bridge" }],
    ["a failed config response", { flags: {}, banners: { swap: { slides: [slide("a", IMG)] } } }, { ok: false }],
  ])("preloads nothing for %s", async (_name, cfg, opts) => {
    expect((await run(cfg, opts)).links).toHaveLength(0);
  });
});
