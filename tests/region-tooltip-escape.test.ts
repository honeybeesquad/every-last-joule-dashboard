// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountRegionTooltip } from "../src/components/region-tooltip.js";

// The region card is built with innerHTML. A feed's note can quote an upstream
// server's reply (a loader that falls back says why), and lastUpdated can come
// from a feed too, so every value the card shows must be inserted as text.

const MARKUP = '<img src="x" onerror="window.ran = true"><b>bold</b>';

function setup(data: Record<string, unknown>, region: Record<string, unknown> = {}) {
  const r = {
    id: "test-region", name: "Test Region", country: "NZL", lat: -43, lon: 172, kind: "wind",
    tier: "estimated", source: "A source", sourceUrl: "https://example.test/", ...region,
  };
  const clock = { hour: 9, subscribe: () => () => {} };
  const base = { regionId: "test-region", profile: Array(24).fill(1), peakGW: 1, totalTWh: 1 };
  const tooltip = mountRegionTooltip({
    clock, regionData: { "test-region": { ...base, ...data } }, getMode: () => "avg30d", regions: [r],
  });
  tooltip.show(r, { clientX: 10, clientY: 10 });
  return document.querySelector<HTMLElement>(".region-tooltip")!;
}

beforeEach(() => {
  // The sparkline needs a 2d context, which jsdom does not have.
  vi.stubGlobal("requestAnimationFrame", () => 0);
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("the region card", () => {
  it("shows markup in a feed's note as text", () => {
    const card = setup({ sourceNote: `Fallback: feed unavailable (HTTP 500 ${MARKUP})` });
    const note = card.querySelector<HTMLElement>(".region-tooltip-note")!;
    expect(card.querySelectorAll("img, b")).toHaveLength(0);
    expect(note.textContent).toContain(MARKUP);
    expect(note.title).toContain(MARKUP);
  });

  it("escapes a long note after cutting it, so the cut can't split an entity", () => {
    const card = setup({ sourceNote: `${"x".repeat(106)}<<${MARKUP}` });
    expect(card.querySelector(".region-tooltip-note")!.textContent).toBe(`${"x".repeat(106)}<<…`);
    expect(card.querySelectorAll("img, b")).toHaveLength(0);
  });

  it("shows markup in a feed's dates as text, on every tier", () => {
    for (const tier of ["estimated", "anchored", "live"]) {
      const card = setup({ lastUpdated: `">${MARKUP}`, lastSuccessAt: `">${MARKUP}` }, { tier });
      expect(card.querySelectorAll("img, b"), tier).toHaveLength(0);
      expect(card.querySelector<HTMLElement>("[class^=region-tooltip-freshness]")!.title, tier).toContain(MARKUP);
      document.body.innerHTML = "";
    }
  });

  it("shows markup in the date of a feed that has output only as text", () => {
    const card = setup({ lastUpdated: `">${MARKUP}`, wasteStatus: "unpublished", generationTotalTWh: 1 });
    expect(card.querySelectorAll("img, b")).toHaveLength(0);
    expect(card.querySelector<HTMLElement>("[class^=region-tooltip-freshness]")!.title).toContain(MARKUP);
  });

  it("keeps an ampersand in a region's source readable", () => {
    const card = setup({}, { source: "Power & Water" });
    expect(card.querySelector(".region-tooltip-footer a")!.textContent).toBe("Power & Water");
  });
});
