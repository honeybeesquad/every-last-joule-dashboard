/**
 * The EIA's newest hour is a day old or more. Until December 2026 the loaders
 * asked for the 30 days up to now, so a "30-day total" of 12 US rows with a loss
 * held 29 days: 3 to 4% too little, while the hourly averages were right.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { run as runErcot } from "../src/data/ercot.json";
import { buildEiaIsoRegionPerFuel, fetchEiaOutput, type EiaIsoConfig } from "../src/lib/eia-iso.js";
import { resetFetchDeadlineForTests } from "../src/lib/fetch.js";
import type { RegionData } from "../src/lib/types.js";

const HOUR = 3_600_000;
const NOW = Date.parse("2026-12-26T09:30:00Z");
/**
 * What the EIA sends of a fuel: MWh in each hour, up to the newest one, usually
 * about 30 hours before NOW. From `zeros[0]` up to `zeros[1]` it sends zeros.
 */
let feeds: Record<string, { mwh: number; newest: string; down?: boolean; zeros?: [string, string] }>;
const config: EiaIsoConfig = { regionId: "test", respondent: "TEST", displayName: "Test", windRate: 0.05, solarRate: 0.02 };
const hoursOf = (stamp: string) => Date.parse(`${stamp}:00:00Z`);

beforeEach(() => {
  feeds = { WND: { mwh: 1000, newest: "2026-12-25T03" }, SUN: { mwh: 500, newest: "2026-12-25T03" } };
  resetFetchDeadlineForTests();
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  vi.stubEnv("EIA_API_KEY", "test-dummy");
  vi.stubEnv("LOADER_FETCH_RETRIES", "0");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubGlobal("fetch", async (url: string) => {
    const params = new URL(url).searchParams;
    const fueltype = params.get("facets[fueltype][]")!;
    const { mwh, newest, down, zeros = ["2026-01-01T00", "2026-01-01T00"] } = feeds[fueltype];
    if (down) return new Response("", { status: 500 });
    const start = hoursOf(params.get("start")!);
    const end = Math.min(hoursOf(params.get("end")!), hoursOf(newest));
    const data = Array.from({ length: (end - start) / HOUR + 1 }, (_, i) => {
      const period = new Date(start + i * HOUR).toISOString().slice(0, 13);
      const value = String(period >= zeros[0] && period < zeros[1] ? 0 : mwh);
      return { period, respondent: params.get("facets[respondent][]"), fueltype, value };
    });
    return Response.json({ response: { total: data.length, data } });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const GWh = (twh: number | undefined) => (twh ?? 0) * 1000;
const hoursAddUp = ({ profile }: RegionData) => profile.reduce((total, gw) => total + gw, 0) * 30;

describe("the 30 days of a row from the EIA", () => {
  it("are the 720 hours up to its newest one", async () => {
    const { wind, solar } = await buildEiaIsoRegionPerFuel(config).run();
    expect(wind.lastUpdated).toBe("2026-12-25T02:00:00.000Z");
    expect(GWh(wind.generationTotalTWh)).toBeCloseTo(720, 6);
    expect(GWh(wind.totalTWh)).toBeCloseTo(720 * 0.05, 6);
    expect(GWh(solar.totalTWh)).toBeCloseTo(360 * 0.02, 6);
    for (const row of [wind, solar]) expect(hoursAddUp(row)).toBeCloseTo(GWh(row.totalTWh), 6);
  });

  it("hold for Texas and for the output beside a measured loss", async () => {
    const texas = await runErcot();
    expect(GWh(texas["ercot-west-wind"].totalTWh)).toBeCloseTo(720 * 0.047 * 0.66, 6);
    expect(GWh(texas["ercot-east-solar"].totalTWh)).toBeCloseTo(360 * 0.06 * 0.34, 6);
    for (const row of Object.values(texas)) expect(hoursAddUp(row)).toBeCloseTo(GWh(row.totalTWh), 6);

    const { wind, solar } = await fetchEiaOutput("TEST");
    expect([wind.length, solar.length]).toEqual([720, 720]);
    expect(wind[0].utcTimestamp).toBe("2026-11-25T03:00:00.000Z");
  });

  it("are still those of a feed whose newest hour is three days old", async () => {
    feeds.SUN.newest = "2026-12-23T10";
    expect((await fetchEiaOutput("TEST")).solar).toHaveLength(720);
  });
});

describe("days that the EIA fills with zeros", () => {
  // An hour is stamped with its end, so 24 December runs from "2026-12-24T01" to "2026-12-25T00".
  const newest = "2026-12-25T03";

  it("end the window of a large fleet, which stays 30 days long", async () => {
    feeds.SUN = { mwh: 500, newest, zeros: ["2026-12-23T01", "2026-12-26T00"] };
    const { solar } = await buildEiaIsoRegionPerFuel(config).run();
    expect(solar.lastUpdated).toBe("2026-12-22T23:00:00.000Z");
    expect(GWh(solar.generationTotalTWh)).toBeCloseTo(360, 6);
    expect(hoursAddUp(solar)).toBeCloseTo(GWh(solar.totalTWh), 6);
  });

  it("are missing from the window, and make neither the hours nor the total smaller", async () => {
    feeds.SUN = { mwh: 500, newest, zeros: ["2026-12-10T01", "2026-12-12T01"] };
    const { solar } = await buildEiaIsoRegionPerFuel(config).run();
    expect(solar.lastUpdated).toBe("2026-12-25T02:00:00.000Z");
    expect(solar.generationProfile).toEqual(Array(24).fill(0.5));
    expect(GWh(solar.generationTotalTWh)).toBeCloseTo(360, 6);
    expect(GWh(solar.totalTWh)).toBeCloseTo(360 * 0.02, 6);
  });

  it("count as they are for a small fleet, which can have such a day", async () => {
    feeds.SUN = { mwh: 5, newest, zeros: ["2026-12-10T01", "2026-12-12T01"] };
    const { solar } = await buildEiaIsoRegionPerFuel({ ...config, wasteMode: "unpublished" }).run();
    expect(GWh(solar.generationTotalTWh)).toBeCloseTo(28 * 24 * 0.005, 9);
  });
});

describe("a fuel that the EIA does not send", () => {
  it.each([
    ["no hour from the last four days", { mwh: 500, newest: "2026-12-12T03" }],
    ["no answer", { mwh: 500, newest: "2026-12-25T03", down: true }],
    ["only zeros", { mwh: 0, newest: "2026-12-25T03" }],
    ["zeros for five days now", { mwh: 500, newest: "2026-12-25T03", zeros: ["2026-12-20T07", "2026-12-26T00"] as [string, string] }],
    ["four days of zeros in the last 30", { mwh: 500, newest: "2026-12-25T03", zeros: ["2026-12-10T01", "2026-12-14T01"] as [string, string] }],
  ])("keeps its last good figures, and the other fuel stays fresh: %s", async (_case, solar) => {
    feeds.SUN = solar;
    const texas = await runErcot();
    for (const id of ["ercot-west-solar", "ercot-east-solar"] as const) {
      expect(["cached", "degraded"]).toContain(texas[id].sourceStatus);
      expect(texas[id].totalTWh).toBeGreaterThan(0);
    }
    expect(texas["ercot-west-wind"].sourceStatus).toBeUndefined();
    expect(GWh(texas["ercot-west-wind"].generationTotalTWh)).toBeCloseTo(720 * 0.66, 6);
    // Wind's share of the loss cannot be told without the solar.
    expect(texas["ercot-west-wind"].sourceNote).not.toContain("observed 30d share");
  });

  it("may be a small fleet that stood still", async () => {
    feeds.SUN.zerosFrom = "2026-12-20T04";
    const { solar } = await buildEiaIsoRegionPerFuel({ ...config, wasteMode: "unpublished" }).run();
    expect(GWh(solar.generationTotalTWh)).toBeCloseTo(300, 6);
  });

  it("is an error when the other one is not there either", async () => {
    feeds.WND.newest = "2026-12-12T03";
    feeds.SUN.newest = "2026-12-12T03";
    await expect(fetchEiaOutput("TEST")).resolves.toEqual({ wind: [], solar: [] });
    await expect(buildEiaIsoRegionPerFuel(config).run()).rejects.toThrow("gave no current wind or solar output");
    feeds.SUN.down = true;
    await expect(buildEiaIsoRegionPerFuel(config).run()).rejects.toThrow("HTTP 500");
  });
});
