import { afterEach, describe, expect, it, vi } from "vitest";
import { buildFranceRegions, FIRST_HALF_2026, loadFrance, parseEco2mix } from "../../src/data/france-negative-prices.json.js";

const HOUR = 3_600_000;
const NOW = new Date("2026-12-25T01:30:00Z");
const START = Date.parse("2026-11-25T00:00:00Z");

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("RTE's output file", () => {
  it("averages the quarter-hours of each hour, and passes over the rows still to come", () => {
    const { wind, solar } = parseEco2mix([
      "\uFEFFdate_heure;eolien;solaire",
      "2026-12-24T11:00:00+00:00;9000;2000",
      "2026-12-24T11:15:00+00:00;9400;2200",
      "2026-12-24T11:30:00+00:00;9600;2100",
      "2026-12-24T11:45:00+00:00;10000;-20",
      "2026-12-24T12:00:00+00:00;8000;0",
      "2026-12-24T12:15:00+00:00;;",
    ].join("\r\n"));
    const eleven = Date.parse("2026-12-24T11:00:00Z");
    expect([...wind]).toEqual([[eleven, 9500], [eleven + HOUR, 8000]]);
    expect([...solar]).toEqual([[eleven, 1575], [eleven + HOUR, 0]]);
  });
});

describe("the loss rates", () => {
  it("give back the volumes that RTE counted", () => {
    const hour = new Map([[START, 1_000]]);
    const window = new Map(Array.from({ length: 720 }, (_, i) => [START + i * HOUR, 0]));
    const price = new Map([...window, [START, -1]]);
    const regions = buildFranceRegions({ wind: new Map([...window, ...hour]), solar: new Map([...window, ...hour]) }, price, NOW);
    for (const fuel of ["wind", "solar"] as const) {
      const { lost, output } = FIRST_HALF_2026[fuel];
      expect(regions[`france-${fuel}`].totalTWh * (output / 0.001)).toBeCloseTo(lost, 12);
    }
  });
});

describe("the loader", () => {
  it("reads the 30 days up to yesterday, from both of RTE's sets and SMARD", async () => {
    const week = Date.parse("2026-11-22T23:00:00Z");
    const asked: URL[] = [];
    vi.stubGlobal("fetch", async (address: string) => {
      const url = new URL(address);
      asked.push(url);
      if (url.hostname === "www.smard.de") {
        const start = Number(/_hour_(\d+)\.json$/.exec(url.pathname)?.[1]);
        return Response.json(url.pathname.endsWith("index_hour.json")
          ? { timestamps: Array.from({ length: 6 }, (_, i) => week + i * 168 * HOUR) }
          : { series: Array.from({ length: 168 }, (_, i) => [start + i * HOUR, start + i * HOUR === START ? -3 : 80]) });
      }
      // November has been checked and has left the first set.
      const [from, to] = url.pathname.includes("eco2mix-national-cons-def") ? [0, 143] : [143, 720];
      const rows = Array.from({ length: to - from }, (_, i) => `${new Date(START + (from + i) * HOUR).toISOString()};4000;1000`);
      return new Response(["date_heure;eolien;solaire", ...rows].join("\n"));
    });

    const { "france-wind": wind, "france-solar": solar } = await loadFrance(NOW);

    const eco2mix = asked.filter((url) => url.hostname === "odre.opendatasoft.com");
    expect(eco2mix.map((url) => url.searchParams.get("where")))
      .toEqual(Array(2).fill("date_heure >= date'2026-11-25' and date_heure < date'2026-12-25'"));
    expect(wind.generationTotalTWh).toBeCloseTo((720 * 4_000) / 1e6, 12);
    expect(wind.totalTWh).toBeCloseTo((4_000 * FIRST_HALF_2026.wind.lost) / FIRST_HALF_2026.wind.output / 1e6, 12);
    expect(solar.totalTWh).toBeCloseTo((1_000 * FIRST_HALF_2026.solar.lost) / FIRST_HALF_2026.solar.output / 1e6, 12);
    expect([wind.annualWasteTWh, solar.annualWasteTWh]).toEqual([1.3, 1.6]);
    expect(wind.sourceNote).toContain("1 of the 720 hours had a negative price.");
    expect(wind).toMatchObject({ lastUpdated: "2026-12-24T23:00:00.000Z", sourceStatus: "live" });
  });
});
