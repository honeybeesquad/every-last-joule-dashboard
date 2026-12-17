// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { figureDate, hasShareSheet, hhmm, imageFilename, intentLinks, mountSaveImage, mountShare, shareText, shareUrl } from "../src/components/share.js";
import { wrapLines } from "../src/components/share-image.js";

// Share this and Save image on the C2 home page
// (docs/superpowers/plans/2026-12-17-c2-redesign.md, PR 2).

describe("shareText", () => {
  it("shares the hero's figure in the page's own words", () => {
    expect(shareText("coverage", { pct: "252%" })).toBe(
      "252% of the Bitcoin network could run on renewable energy that grids wasted on an average day.");
  });

  it("says which hour and which time window the GW figure is", () => {
    expect(shareText("now", { gw: "39.7", hour: 9 })).toBe(
      "39.7 GW of renewable electricity turned away at 09:00 UTC, on the 30-day average for that hour.");
    expect(shareText("now", { gw: "41.2", hour: 9.5, mode: "last24h" })).toBe(
      "41.2 GW of renewable electricity turned away at 09:30 UTC, over the last 24 hours.");
  });

  it("names up to three of the largest regions", () => {
    const rows = [{ name: "Xinjiang Solar", value: "3.3" }, { name: "Inner Mongolia Wind", value: "2.7" },
      { name: "SPP Wind", value: "1.9" }, { name: "Paraguay", value: "1.6" }];
    expect(shareText("largest", { hour: 9, rows })).toBe(
      "Largest curtailment at 09:00 UTC: Xinjiang Solar 3.3 GW, Inner Mongolia Wind 2.7 GW, SPP Wind 1.9 GW.");
    expect(shareText("largest", { hour: 9, rows: [] })).toBe("Renewable curtailment by region at 09:00 UTC.");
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
    expect(imageFilename({ pct: "252%", date: new Date("2026-12-16T09:01:00Z"), hour: 9 }))
      .toBe("every-last-joule-252pct-2026-12-16-0900utc.png");
    expect(hhmm(23.99)).toBe("23:59");
  });
});

describe("figureDate", () => {
  const now = new Date("2026-12-17T05:20:00Z");
  it("stamps a 30-day average with the day it was saved", () => {
    expect(figureDate(now, 18, "avg30d")).toBe(now);
  });
  it("puts a later hour in the last-24-hours window on yesterday", () => {
    expect(figureDate(now, 18, "last24h").toISOString().slice(0, 10)).toBe("2026-12-16");
    expect(figureDate(now, 5, "last24h").toISOString().slice(0, 10)).toBe("2026-12-17");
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
