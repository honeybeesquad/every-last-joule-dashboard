// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountRegionTooltip } from "../src/components/region-tooltip.js";
import { UNKNOWN_TIME } from "../src/lib/freshness.js";

// A card shows what a grid loses, what it makes, or both. Until December 2026
// the card of a grid without a waste figure read "Gen now 0.00 GW", because the
// live update wrote its waste into the cell for its output.

type Row = Record<string, unknown>;
const FLAT = (gw: number) => Array(24).fill(gw);
const waste: Row = { profile: FLAT(1), peakGW: 1.5, totalTWh: 0.72 };
const none: Row = { profile: FLAT(0), peakGW: 0, totalTWh: 0, wasteStatus: "unpublished" };
const output: Row = { generationProfile: FLAT(4), generationTotalTWh: 2.88 };
const noOutput: Row = { generationProfile: FLAT(0), generationTotalTWh: 0 };

function setup(rows: Row[], tick: { hour: number; run?: () => void } = { hour: 9 }, kind = "wind", tier = "live") {
  const regions = rows.map(({ source = "A source" }, i) => ({
    id: `r${i}`, name: `Region ${i}`, country: "NZL", lat: -43, lon: 172, kind: i ? "solar" : kind,
    tier, source, sourceUrl: "https://example.test/",
  }));
  const clock = { get hour() { return tick.hour; }, subscribe: (run: () => void) => { tick.run = run; return () => {}; } };
  // A row that is `missing` has no record, as when its data file did not load.
  const regionData = Object.fromEntries(
    rows.flatMap((row, i) => (row.missing ? [] : [[`r${i}`, { regionId: `r${i}`, lastUpdated: "2026-12-24T00:00:00Z", ...row }]])),
  );
  const tooltip = mountRegionTooltip({ clock, regionData, getMode: () => "avg30d", regions });
  tooltip.show(regions.length > 1 ? regions : regions[0], { clientX: 10, clientY: 10 });
  return document.querySelector<HTMLElement>(".region-tooltip")!;
}

const stats = (card: HTMLElement) => Object.fromEntries(
  [...card.querySelectorAll(".region-tooltip-stat")].map((s) => [...s.children].map((c) => c.textContent)),
);

beforeEach(() => {
  // jsdom has no 2d context. What the curve looks like is not tested here.
  const context = new Proxy({}, { get: () => () => ({ addColorStop() {} }) });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as unknown as RenderingContext);
  // The card updates its figures in the frame after it opens: run that at once.
  vi.stubGlobal("requestAnimationFrame", (run: () => void) => { run(); return 0; });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("the figures on a region's card", () => {
  it("has both the waste and the output of a grid that publishes them", () => {
    expect(stats(setup([{ ...waste, ...output }]))).toEqual({
      "Waste now": "1.00 GW", "24h peak": "1.50 GW", "30d waste": "0.72 TWh", "Gen now": "4.00 GW", "Gen 30d": "2.88 TWh",
    });
  });

  it("writes a small loss in a unit that shows it, and keeps the unit through the day", () => {
    // Romania's solar in December 2026: the card read "0.00 GW" and "0.00 TWh".
    const profile = Array.from({ length: 24 }, (_, hour) => (hour === 9 ? 0.0001 : 0));
    const tick: { hour: number; run?: () => void } = { hour: 9 };
    const small = { profile, peakGW: 0.0001, totalTWh: 0.000016, generationProfile: FLAT(0.052), generationTotalTWh: 0.0374 };
    const card = setup([small], tick);
    expect(stats(card)).toEqual({
      "Waste now": "100 kW", "24h peak": "100 kW", "30d waste": "16 MWh", "Gen now": "52 MW", "Gen 30d": "37 GWh",
    });
    tick.hour = 20;
    tick.run?.();
    expect(stats(card)["Waste now"]).toBe("0 kW");
  });

  it("has the output, not zero, of a grid without a waste figure", () => {
    const card = setup([{ ...none, ...output }]);
    expect(stats(card)).toEqual({ "Gen now": "4.00 GW", "Gen 30d": "2.88 TWh" });
    expect(card.textContent).toContain("No curtailment or spill figure collected. Missing ≠ zero.");
  });

  it("draws no waste curve for a grid without a waste figure", () => {
    expect(setup([{ ...none, ...output }]).querySelector("canvas")).toBeNull();
    document.body.innerHTML = "";
    expect(setup([waste]).querySelector("canvas")).not.toBeNull();
  });

  it("dates the output of a grid without a waste figure, and warns when its feed fails", () => {
    const badge = (row: Row) => {
      document.body.innerHTML = "";
      return setup([row]).querySelector("[class^=region-tooltip-freshness]")?.textContent;
    };
    expect(badge({ ...none, ...output })).toBe("◆ output to 2026-12-24");
    expect(badge({ ...none, ...output, sourceStatus: "degraded" })).toMatch(/^⚠ degraded · /);
    // Its feed failed and there is no earlier copy: not "20812d ago".
    expect(badge({ ...none, ...noOutput, sourceStatus: "degraded", lastUpdated: UNKNOWN_TIME, lastSuccessAt: UNKNOWN_TIME })).toBe("⚠ degraded");
    // A marker has neither a feed nor a model, so there is nothing to date.
    expect(badge({ ...none, ...noOutput, sourceStatus: "cached" })).toBeUndefined();
    expect(badge(waste)).toMatch(/^● live · /);
  });

  it.each([
    ["anchored", "live", "◆ anchored · 2026"],
    ["estimated", "cached", "◆ modeled · 2026"],
  ])("warns when the feed under an %s figure fails", (tier, status, usual) => {
    const badge = (row: Row) => {
      document.body.innerHTML = "";
      return setup([row], undefined, "wind", tier).querySelector("[class^=region-tooltip-freshness]")?.textContent;
    };
    expect(badge({ ...waste, sourceStatus: status })).toBe(usual);
    expect(badge({ ...waste, sourceStatus: "degraded" })).toMatch(/^⚠ degraded · /);
  });

  it("has the output of a year where only that is known, beside a loss too", () => {
    expect(stats(setup([{ ...none, ...noOutput, annualGeneration: { twh: 237.04, year: 2024 } }]))).toEqual({ "Gen 2024": "237.0 TWh" });
    document.body.innerHTML = "";
    expect(stats(setup([{ ...none, ...noOutput, annualGeneration: { twh: 0.13, year: 2024 } }]))).toEqual({ "Gen 2024": "130 GWh" });
    document.body.innerHTML = "";
    const title = (card: Element) =>
      [...card.querySelectorAll(".region-tooltip-stat")].find((el) => el.textContent?.startsWith("Gen 20"))!.getAttribute("title");
    const scotland = setup([{ ...waste, annualGeneration: { twh: 25.16, year: 2025, partOfCountry: true } }]);
    expect(stats(scotland)).toEqual({ "Waste now": "1.00 GW", "24h peak": "1.50 GW", "30d waste": "0.72 TWh", "Gen 2025": "25.2 TWh" });
    expect(title(scotland)).toBe("The region's output of wind power in 2025");
    // The loss is of both fuels, though the row is drawn as solar.
    document.body.innerHTML = "";
    const honduras = setup([{ ...waste, annualGeneration: { twh: 1.93, year: 2024, fuels: ["wind", "solar"] } }], { hour: 9 }, "solar");
    expect(title(honduras)).toBe("The country's output of wind and solar power in 2024");
    // A mixed row whose record names no fuels still opens its card.
    document.body.innerHTML = "";
    const unnamed = setup([{ ...none, ...noOutput, annualGeneration: { twh: 0.34, year: 2025 } }], { hour: 9 }, "mixed");
    expect(title(unnamed)).toBe("The country's output of renewable power in 2025");
  });

  it("has a note only for what the source line does not say", () => {
    const note = (sourceNote: string) => {
      document.body.innerHTML = "";
      return setup([{ ...waste, sourceNote }]).querySelector(".region-tooltip-note")?.textContent;
    };
    expect(note("A source")).toBeUndefined();
    expect(note("A source. The feed has no output.")).toBe("The feed has no output.");
    expect(note("Another text")).toBe("Another text");
  });

  it("calls geothermal by its name, although it is drawn as hydro", () => {
    const card = setup([{ ...none, ...noOutput, annualGeneration: { twh: 17.52, year: 2024 } }], { hour: 9 }, "geo");
    expect(card.textContent).toContain("Geothermal");
    expect(card.textContent).not.toContain("Hydro");
  });

  it.each(["live", "anchored", "estimated"])("says that there is no data where a record did not load (%s)", (tier) => {
    const card = setup([{ missing: true }], undefined, "wind", tier);
    expect(stats(card)).toEqual({});
    expect(card.querySelector("[class^=region-tooltip-freshness]")!.textContent).toBe("⚠ no data");
  });

  it("has no figure at all where nothing is collected", () => {
    expect(stats(setup([{ ...none, ...noOutput }]))).toEqual({});
  });

  it("keeps each figure in its own cell as the clock moves", () => {
    const tick: { hour: number; run?: () => void } = { hour: 0 };
    const ramp = Array.from({ length: 24 }, (_, h) => h);
    const card = setup([{ ...waste, profile: ramp, ...output, generationProfile: ramp.map((h) => 10 * h) }], tick);
    tick.hour = 6;
    tick.run!();
    expect(stats(card)).toMatchObject({ "Waste now": "6.00 GW", "Gen now": "60.00 GW" });
  });

  it("names the source of the figures on a shared card, not that of a row without any", () => {
    // Eleven US grids have a row for wind that only says that they have no wind farm.
    const nothing = { ...none, ...noOutput, source: "No wind farm" };
    const source = (rows: Row[]) => {
      document.body.innerHTML = "";
      return setup(rows).querySelector(".region-tooltip-footer a")!.textContent;
    };
    expect(source([nothing, { ...none, ...output, source: "Hourly solar output" }])).toBe("Hourly solar output");
    expect(source([{ ...waste, source: "The wind's loss" }, { ...waste, ...output, source: "The sun's" }])).toBe("The wind's loss");
    expect(source([nothing, { ...nothing, source: "No solar farm" }])).toBe("No wind farm");
  });

  it("says on a shared card that a feed failed, whichever row it is", () => {
    const footer = (rows: Row[]) => {
      document.body.innerHTML = "";
      return setup(rows).querySelector(".region-tooltip-footer")!.textContent!.replace(/\s+/g, " ").trim();
    };
    const working = { ...none, ...output, sourceStatus: "live", source: "Hourly wind output" };
    const failed = { ...none, sourceStatus: "degraded", lastSuccessAt: UNKNOWN_TIME, source: "Hourly solar output" };
    expect(footer([failed, working])).toBe("Hourly wind output ⚠ degraded");
    expect(footer([working, failed])).toBe("Hourly wind output ⚠ degraded");
    // Without any figures, the line is that of the feed that failed.
    expect(footer([{ ...none, ...noOutput, source: "No wind farm" }, failed])).toBe("Hourly solar output ⚠ degraded");
    expect(footer([{ missing: true, source: "Guatemala's grid operator" }, { ...none, ...noOutput }])).toBe("Guatemala's grid operator ⚠ no data");
    expect(footer([working, { missing: true }])).toBe("Hourly wind output ◆ output to 2026-12-24");
  });

  it("has the name of the first row on a shared card", () => {
    const card = setup([{ missing: true }, { ...none, ...output }]);
    expect(card.querySelector(".region-tooltip-name")!.textContent).toBe("Region 0");
  });

  it("adds up the regions of a shared card", () => {
    const card = setup([{ ...waste, ...output }, { ...waste, ...output }]);
    expect(stats(card)).toMatchObject({ "Waste now": "2.00 GW", "30d waste": "1.44 TWh", "Gen now": "8.00 GW", "Gen 30d": "5.76 TWh" });
  });
});
