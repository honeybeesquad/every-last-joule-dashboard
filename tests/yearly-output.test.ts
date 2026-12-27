import { existsSync, readFileSync, rmSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { buildAllStatics } from "../src/data/statics.json";
import { markerOutput, nationalOutput } from "../src/lib/national-generation";
import { REGIONS } from "../src/lib/regions";
import { withFallback } from "../src/lib/resilient";
import { TSO_GRID_MARKER_IDS } from "../src/lib/tso-grid-markers";
import type { RegionData } from "../src/lib/types";
import { UNPUBLISHED_WASTE_IDS } from "../src/lib/unpublished-waste";
import { unpublishedEmptyRegion } from "../src/lib/waste-status";
import { FLEETS_WITH_LOSS, FLEETS_WITHOUT_FEED, withYearlyOutput } from "../src/lib/yearly-output";

const loss = (regionId: string, over: Partial<RegionData> = {}): RegionData => ({
  regionId,
  profile: Array(24).fill(0.1),
  latestProfile: null,
  peakGW: 0.1,
  totalTWh: 0.072,
  lastUpdated: "2026-12-25",
  lastSuccessAt: "2026-12-25T00:00:00.000Z",
  ...over,
});

const outputOf = (id: string) => withYearlyOutput(loss(id)).annualGeneration;

describe("the yearly output of a row without a series", () => {
  it("is known, and recent, for every row in the lists", () => {
    // Orkney's loss is of 2019 too, and of the same turbines.
    const older: Record<string, number> = { "orkney-wind": 2019 };
    for (const id of [...Object.keys(FLEETS_WITH_LOSS), ...Object.keys(FLEETS_WITHOUT_FEED)]) {
      expect(outputOf(id)?.twh, id).toBeGreaterThan(0);
      expect(outputOf(id)?.year, id).toBeGreaterThanOrEqual(older[id] ?? 2023);
    }
  });

  it("stands in one list for rows with a loss and in the other for rows without: a grid marker brings its own", () => {
    expect(Object.keys(FLEETS_WITH_LOSS).filter((id) => UNPUBLISHED_WASTE_IDS.has(id))).toEqual([]);
    expect(Object.keys(FLEETS_WITHOUT_FEED).filter((id) => !UNPUBLISHED_WASTE_IDS.has(id))).toEqual([]);
    expect(Object.keys(FLEETS_WITHOUT_FEED).filter((id) => TSO_GRID_MARKER_IDS.has(id))).toEqual([]);
  });

  it("is the country's for a whole fleet, and its own for a part of one", () => {
    expect(outputOf("iceland")).toEqual(nationalOutput("ISL", "hydro"));
    expect(outputOf("gb-scotland-wind")).toEqual({ twh: 25.16, year: 2025, partOfCountry: true });
    const { twh, fuels } = outputOf("honduras")!;
    expect(twh).toBeCloseTo(nationalOutput("HND", "solar")!.twh + nationalOutput("HND", "wind")!.twh, 2);
    expect(fuels).toEqual(["wind", "solar"]);
  });

  it("says so when it is of a part of the country only", () => {
    // Otherwise the page would call Scotland's wind the national output.
    const own = Object.entries({ ...FLEETS_WITH_LOSS, ...FLEETS_WITHOUT_FEED })
      .flatMap(([id, { annualGeneration }]) => (annualGeneration ? [{ id, annualGeneration }] : []));
    expect(own.length).toBeGreaterThan(10);
    for (const { id, annualGeneration: { twh, year, partOfCountry, fuels } } of own) {
      expect(partOfCountry, id).toBe(true);
      const country = markerOutput({ fuels }, REGIONS.find((r) => r.id === id)!)!;
      // Cabo Verde's four wind farms made more in 2025 than all of the country's did in 2024.
      if (country.year === year) expect(twh, id).toBeLessThan(country.twh);
    }
  });

  it("gives way to a series of the output", () => {
    const measured = loss("chile-wind", { generationTotalTWh: 0.9 });
    expect(withYearlyOutput(measured)).toBe(measured);
  });

  it("takes the place of a series of zeros, which says that there is no output to show", () => {
    const empty = unpublishedEmptyRegion("malta", "No output.");
    expect(withYearlyOutput(empty).annualGeneration).toEqual(nationalOutput("MLT", "solar"));
    const measured = { ...empty, generationTotalTWh: 0.02 };
    expect(withYearlyOutput(measured)).toBe(measured);
  });

  it("leaves other rows alone", () => {
    expect(outputOf("caiso-wind")).toBeUndefined();
    expect(outputOf("no-such-region")).toBeUndefined();
  });

  it("is on every row with one published figure a year", () => {
    for (const [id, record] of Object.entries(buildAllStatics())) {
      expect(record.annualGeneration, id).toEqual(outputOf(id));
      expect(record.annualGeneration, id).toBeDefined();
    }
  });
});

describe("a loader's record", () => {
  const cacheName = "test-yearly-output";
  const copy = new URL(`../data/snapshots/last-good/${cacheName}.json`, import.meta.url);
  const twoRows = { wind: loss("gb-scotland-wind"), hydro: loss("caiso-hydro") };
  afterEach(() => rmSync(copy, { force: true }));

  it("gets the yearly output from the source, in a map of several rows too", async () => {
    const served = await withFallback(cacheName, async () => twoRows);
    expect(served.wind.annualGeneration).toEqual(outputOf("gb-scotland-wind"));
    expect(served.hydro.annualGeneration).toBeUndefined();
    expect(JSON.parse(readFileSync(copy, "utf-8")).wind.annualGeneration).toEqual(outputOf("gb-scotland-wind"));
  });

  it("gets it on an earlier copy that has none or an older one", async () => {
    await withFallback(cacheName, async () => ({ ...twoRows, wind: loss("gb-scotland-wind", { annualGeneration: { twh: 1, year: 2020 } }) }));
    expect(existsSync(copy)).toBe(true);
    const served = await withFallback<typeof twoRows>(cacheName, async () => { throw new Error("no answer"); });
    expect(served.wind.annualGeneration).toEqual(outputOf("gb-scotland-wind"));
  });
});
