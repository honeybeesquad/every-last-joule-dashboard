// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  hasShareSheet, hhmm, imageFilename, intentLinks, mountSaveImage, mountShare, openSharedPanel, shareText, shareUrl,
} from "../src/components/share.js";
import { composePost, wrapLines } from "../src/components/share-image.js";
import { REGIONS } from "../src/lib/regions.js";

// Share this and Save image on the C2 home page
// (docs/superpowers/plans/2026-12-17-c2-redesign.md, PR 2).

describe("shareText", () => {
  // On the page the hour stands above the percentage. The sentence travels
  // without it, and the figure runs from 177% to 382% over the day.
  it("gives the hero's figure with its hour, not as the whole day's", () => {
    expect(shareText("coverage", { pct: "382%", hour: 5 })).toBe(
      "382% of the Bitcoin network could run on renewable energy that grids wasted at 05:00 UTC on an average day.");
    expect(shareText("coverage", { pct: "253%", hour: 9.5, mode: "last24h" })).toBe(
      "253% of the Bitcoin network could run on renewable energy that grids wasted at 09:30 UTC, by the latest figures for each.");
  });

  it("says which hour and which time window the GW figure is", () => {
    expect(shareText("now", { gw: "39.7", hour: 9 })).toBe(
      "At 09:00 UTC: 39.7 GW of renewable electricity turned away, on the 30-day average for this hour.");
    expect(shareText("now", { gw: "41.2", hour: 9.5, mode: "last24h" })).toBe(
      "At 09:30 UTC: 41.2 GW of renewable electricity turned away at this hour, on the latest full day for grids that "
      + "publish one and the 30-day average for the rest.");
  });

  it("doesn't call the latest-day window an average day, or the last 24 hours", () => {
    for (const kind of ["coverage", "now"] as const) {
      const text = shareText(kind, { pct: "253%", gw: "41.2", hour: 9, mode: "last24h" });
      expect(text).not.toMatch(/average day|24 hours/);
    }
  });

  it("names up to three of the largest regions, and says which are estimates", () => {
    const rows = [{ name: "Xinjiang Solar", value: "3.3 GW", estimated: true }, { name: "Inner Mongolia Wind", value: "2.7 GW", estimated: true },
      { name: "SPP Wind", value: "1.9 GW" }, { name: "Paraguay", value: "1.6 GW" }];
    expect(shareText("largest", { hour: 9, rows })).toBe(
      "Largest curtailment at 09:00 UTC, on the 30-day average: Xinjiang Solar 3.3 GW (est.), Inner Mongolia Wind 2.7 GW (est.), SPP Wind 1.9 GW.");
    expect(shareText("largest", { hour: 9, rows, mode: "last24h" })).toMatch(
      /^Largest curtailment at 09:00 UTC, by the latest figures for each grid: Xinjiang/);
    expect(shareText("largest", { hour: 9, rows: [] })).toBe("Renewable curtailment by region at 09:00 UTC.");
  });

  it("shares the list by share of generation when that is what it shows, without an hour", () => {
    const rows = [{ name: "Kyushu Solar", value: "1.2%" }, { name: "Hokkaido Solar", value: "0.02%", stale: true }];
    expect(shareText("largest", { hour: 9, rows, rankedByShare: 11 })).toBe(
      "Largest curtailment as a share of generation over the last 30 days, among the 11 regions Every Last Joule can "
      + "measure it for: Kyushu Solar 1.2%, Hokkaido Solar 0.02% (stale).");
    expect(shareText("largest", { hour: 9, rows: rows.slice(0, 1), rankedByShare: 1 })).toContain(
      "over the last 30 days, in the one region Every Last Joule can measure it for: Kyushu Solar 1.2%.");
  });

  // A stale feed's last figures can be months old, and the page tags its rows.
  it("carries the page's Stale tag", () => {
    const rows = [{ name: "Victoria Wind", value: "1.9 GW", stale: true }, { name: "Xinjiang Solar", value: "1.2 GW", estimated: true, stale: true }];
    expect(shareText("largest", { hour: 23, rows, mode: "last24h" })).toBe(
      "Largest curtailment at 23:00 UTC, by the latest figures for each grid: Victoria Wind 1.9 GW (stale), Xinjiang Solar 1.2 GW (est., stale).");
  });

  it("fits a post on X with its link, by naming fewer regions where their names are long", () => {
    const LINK = 24; // X counts any link as 23, and a space goes before it
    const rows = [...REGIONS].sort((a, b) => b.name.length - a.name.length).slice(0, 3)
      .map((region) => ({ name: region.name, value: "88.8 GW", estimated: true, stale: true }));
    for (const mode of ["avg30d", "last24h"]) {
      for (const kind of ["coverage", "now", "largest"] as const) {
        for (const rankedByShare of [0, 22]) {
          const text = shareText(kind, { pct: "888%", gw: "88.8", hour: 23.9, mode, rows, rankedByShare });
          expect(text.length + LINK, text).toBeLessThanOrEqual(280);
          if (kind === "largest") expect(text).toContain(rows[0].name);
        }
      }
    }
  });
});

describe("links and file names", () => {
  it("links to the page, or to a panel, without the query string", () => {
    const loc = { origin: "https://everylastjoule.com", pathname: "/", search: "?utm=x" };
    expect(shareUrl(loc)).toBe("https://everylastjoule.com/");
    expect(shareUrl(loc, "now")).toBe("https://everylastjoule.com/#now");
  });

  it("encodes the text and URL for X and LinkedIn", () => {
    const links = intentLinks({ text: "252% & rising", url: "https://everylastjoule.com/#now" });
    expect(links.x).toBe("https://twitter.com/intent/tweet?text=252%25%20%26%20rising&url=https%3A%2F%2Feverylastjoule.com%2F%23now");
    expect(links.linkedin).toBe("https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Feverylastjoule.com%2F%23now");
  });

  it("names the saved image by figure, date and hour", () => {
    expect(imageFilename({ pct: "252%", date: new Date(2026, 11, 16, 9, 1), hour: 9 }))
      .toBe("every-last-joule-252pct-0900utc-saved-2026-12-16.png");
    // The local day, like the stamp: a New Zealand morning is still the day before in UTC.
    expect(imageFilename({ pct: "252%", date: new Date(2026, 11, 17, 0, 30), hour: 9 })).toContain("-saved-2026-12-17.png");
    expect(hhmm(23.99)).toBe("23:59");
  });
});

describe("openSharedPanel", () => {
  it("goes to the panel a shared link names, once it is drawn", () => {
    document.body.innerHTML = `<section id="now"></section>`;
    const scroll = vi.fn();
    document.getElementById("now")!.scrollIntoView = scroll;
    expect(openSharedPanel("#now")).toBe(document.getElementById("now"));
    expect(scroll).toHaveBeenCalledTimes(1);
  });

  it("stays at the top without an anchor, or with one the page doesn't have", () => {
    document.body.innerHTML = "";
    for (const hash of ["", "#", "#nowhere", "#%E0%A4%A", "#a b<i>"]) expect(openSharedPanel(hash)).toBeNull();
  });
});

describe("wrapLines", () => {
  const measure = (t: string) => t.length * 10;
  it("wraps greedily by width and never drops a word", () => {
    expect(wrapLines("of the Bitcoin network could run", 120, measure)).toEqual(["of the", "Bitcoin", "network", "could run"]);
    expect(wrapLines("averylongwordthatdoesnotfit ok", 50, measure)).toEqual(["averylongwordthatdoesnotfit", "ok"]);
    expect(wrapLines("", 50, measure)).toEqual([]);
  });
});

describe("composePost", () => {
  afterEach(() => { vi.restoreAllMocks(); Reflect.deleteProperty(document, "fonts"); });

  // The page draws the globe for the image and carries on playing; a first
  // save waits for the fonts, and the globe would have moved on by then.
  it("copies the globe before it waits for anything", async () => {
    const drawImage = vi.fn();
    const context = new Proxy({} as Record<string | symbol, unknown>, {
      get: (store, name) => name === "drawImage" ? drawImage : name === "measureText" ? () => ({ width: 100 }) : store[name] ?? (() => {}),
    });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as never);
    let loaded = () => {};
    const load = () => new Promise<void>((resolve) => { loaded = resolve; });
    Object.defineProperty(document, "fonts", { value: { load }, configurable: true });
    const globe = Object.assign(document.createElement("canvas"), { width: 600, height: 600 });
    void composePost({ pct: "252%", stamp: "24 Dec 2026", lead: "of the network", gw: "39.7", gwWords: "turned away", globe });
    expect(drawImage).toHaveBeenCalledTimes(1);
    expect(drawImage.mock.calls[0][0]).toBe(globe);
    loaded();
  });
});

describe("mountShare", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  function setup() {
    document.body.innerHTML = '<span class="c2-share"><button type="button" data-share="now">Share this</button></span><a id="away" href="#">x</a>';
    const button = document.querySelector("button")!;
    const cleanup = mountShare(button, { payload: () => ({ title: "Every Last Joule", text: "39.7 GW", url: "https://everylastjoule.com/#now" }) });
    return { button, cleanup, menu: () => document.querySelector<HTMLElement>(".c2-share-menu")! };
  }

  it("uses the menu where there is no share sheet, and closes on Escape", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    const { button, menu } = setup();
    expect(menu().hidden).toBe(true);
    button.click();
    expect(menu().hidden).toBe(false);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(menu().querySelector<HTMLAnchorElement>('[data-act="x"]')!.href).toContain("twitter.com/intent/tweet?text=39.7%20GW");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(menu().hidden).toBe(true);
    expect(document.activeElement).toBe(button);
  });

  it("closes when the keyboard moves on past it, and not when the window loses focus", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    const { button, menu } = setup();
    button.click();
    menu().dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: menu().querySelector("a") }));
    menu().dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: null }));
    expect(menu().hidden).toBe(false);
    menu().dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: document.getElementById("away") }));
    expect(menu().hidden).toBe(true);
  });

  it("copies the link and says so", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const { button, menu } = setup();
    button.click();
    menu().querySelector<HTMLButtonElement>('[data-act="copy"]')!.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(writeText).toHaveBeenCalledWith("https://everylastjoule.com/#now");
    expect(menu().querySelector(".c2-share-status")!.textContent).toBe("Link copied.");
  });

  it.each([
    ["refused", "NotAllowedError", false],
    ["closed by the visitor", "AbortError", true],
  ])("when the share sheet is %s (%s), the menu stays hidden: %s", async (_label, name, hidden) => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q === "(pointer: coarse)" }));
    const share = vi.fn().mockRejectedValue(Object.assign(new Error(name), { name }));
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    const { button, menu } = setup();
    button.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(share).toHaveBeenCalledTimes(1);
    expect(menu().hidden).toBe(hidden);
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
  });

  it("opens the share sheet on a touch screen that has one", async () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q === "(pointer: coarse)" }));
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    expect(hasShareSheet()).toBe(true);
    const { button, menu } = setup();
    button.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(share).toHaveBeenCalledWith({ title: "Every Last Joule", text: "39.7 GW", url: "https://everylastjoule.com/#now" });
    expect(menu().hidden).toBe(true);
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
  });
});

describe("mountSaveImage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("downloads the PNG when the share sheet refuses the file", async () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q === "(pointer: coarse)" }));
    const refused = Object.assign(new Error("no activation"), { name: "NotAllowedError" });
    Object.defineProperty(navigator, "share", { value: vi.fn().mockRejectedValue(refused), configurable: true });
    Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true });
    const createObjectURL = vi.fn(() => "blob:test");
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
    const clicks: string[] = [];
    const realClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { clicks.push(this.download); };
    document.body.innerHTML = '<button type="button" id="save-image">Save image</button>';
    const button = document.getElementById("save-image") as HTMLButtonElement;
    const canvas = { toBlob: (cb: (b: Blob) => void) => cb(new Blob(["png"], { type: "image/png" })) };
    mountSaveImage(button, { compose: async () => ({ canvas, filename: "x.png", title: "t", text: "s" }) });
    button.click();
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    HTMLAnchorElement.prototype.click = realClick;
    expect(clicks).toEqual(["x.png"]);
    expect(button.textContent).toBe("Save image");
    expect(button.disabled).toBe(false);
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "canShare", { value: undefined, configurable: true });
  });
});
