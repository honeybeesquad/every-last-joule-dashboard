// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountRegionTooltip } from "../src/components/region-tooltip.js";

// The card is placed by its own measured size, inside the window, above the
// explorer's play bar when it fits there, and again when the window changes
// (audit of 2026-12-23: cards ran up to 69px off the bottom of the screen).

const setWindow = (width: number, height: number) => {
  Object.defineProperty(window, "innerWidth", { value: width, configurable: true });
  Object.defineProperty(window, "innerHeight", { value: height, configurable: true });
};

let cardResized = () => {};
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  vi.stubGlobal("ResizeObserver", class {
    constructor(callback: () => void) { cardResized = callback; }
    observe() {}
  });
});
afterEach(() => { document.body.innerHTML = ""; vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function setup(cardHeight: number) {
  const region = { id: "spp-wind", name: "SPP Wind", country: "USA", lat: 35, lon: -98, fuel: "wind" };
  const clock = { hour: 9, subscribe: () => () => {} };
  const tooltip = mountRegionTooltip({ clock, regionData: {}, getMode: () => "avg30d", regions: [region] });
  Object.defineProperty(tooltip.element, "offsetWidth", { value: 280, configurable: true });
  Object.defineProperty(tooltip.element, "offsetHeight", { value: cardHeight });
  const box = () => ({ left: parseFloat(tooltip.element.style.left), top: parseFloat(tooltip.element.style.top) });
  return { tooltip, region, box };
}

describe("where the region card goes", () => {
  it("uses the card's real height, so a tall one still ends inside the window", () => {
    setWindow(1366, 633);
    const { tooltip, region, box } = setup(322);
    tooltip.show(region, { clientX: 900, clientY: 610 });
    expect(box()).toEqual({ left: 914, top: 633 - 8 - 322 });
  });

  it("stays above the explorer's play bar when it fits there, and only then", () => {
    setWindow(390, 664);
    document.body.innerHTML = `<div class="is-exploring"><div class="explorer-bar"></div></div>`;
    document.querySelector(".explorer-bar")!.getBoundingClientRect = () => ({ top: 594 }) as DOMRect;
    const { tooltip, region, box } = setup(300);
    tooltip.show(region, { clientX: 195, clientY: 280 });
    expect(box().top + 300).toBeLessThanOrEqual(594 - 8);
    setWindow(844, 340);
    document.querySelector(".explorer-bar")!.getBoundingClientRect = () => ({ top: 270 }) as DOMRect;
    tooltip.show(region, { clientX: 450, clientY: 300 });
    expect(box()).toEqual({ left: 8, top: 20 });
  });

  // The side of the globe is only free in a wide window: at 320x454 a card put
  // there covered the pillar that was tapped.
  it("goes over or under the pillar in a small upright window, however low it is", () => {
    setWindow(320, 454);
    document.body.innerHTML = `<div class="is-exploring"><div class="explorer-bar"></div></div>`;
    document.querySelector(".explorer-bar")!.getBoundingClientRect = () => ({ top: 390 }) as DOMRect;
    const { tooltip, region, box } = setup(180);
    tooltip.show(region, { clientX: 200, clientY: 150 });
    expect(box().top).toBeGreaterThan(150);
  });

  // An iPhone SE: above the play bar there is no room for a card clear of a
  // pillar near the middle of the globe, and there is over it.
  it("goes over the play bar when only that keeps the tapped pillar in view", () => {
    setWindow(375, 553);
    document.body.innerHTML = `<div class="is-exploring"><div class="explorer-bar"></div></div>`;
    document.querySelector(".explorer-bar")!.getBoundingClientRect = () => ({ top: 489 }) as DOMRect;
    const { tooltip, region, box } = setup(240);
    tooltip.show(region, { clientX: 190, clientY: 245 });
    expect(box().top).toBe(259);
    // Near the bottom it goes over the pillar, and the bar stays clear.
    tooltip.show(region, { clientX: 190, clientY: 400 });
    expect(box().top).toBe(146);
  });

  it("moves back inside when the phone is turned", () => {
    setWindow(390, 664);
    const { tooltip, region, box } = setup(240);
    tooltip.show(region, { clientX: 200, clientY: 380 });
    expect(box().top).toBe(394);
    setWindow(664, 390);
    window.dispatchEvent(new Event("resize"));
    expect(box().top + 240).toBeLessThanOrEqual(390 - 8);
  });

  it("is placed again when its own width changes, as it does on a sideways phone", () => {
    setWindow(700, 600);
    const { tooltip, region, box } = setup(240);
    tooltip.show(region, { clientX: 300, clientY: 300 });
    expect(box().left).toBe(314);
    setWindow(600, 600);
    window.dispatchEvent(new Event("resize"));
    expect(box().left + 280).toBeLessThanOrEqual(592);
    Object.defineProperty(tooltip.element, "offsetWidth", { value: 300, configurable: true });
    cardResized();
    expect(box().left + 300).toBeLessThanOrEqual(592);
  });
});
