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
/** The hour that the EIA's newest row of a fuel ends, usually about 30 hours before NOW. */
let newest: Record<string, number>;
const config: EiaIsoConfig = { regionId: "test", respondent: "TEST", displayName: "Test", windRate: 0.05, solarRate: 0.02 };
const hoursOf = (stamp: string) => Date.parse(`${stamp}:00:00Z`);

beforeEach(() => {
  newest = { WND: hoursOf("2026-12-25T03"), SUN: hoursOf("2026-12-25T03") };
  resetFetchDeadlineForTests();
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  vi.stubEnv("EIA_API_KEY", "test-dummy");
  // 1,000 MWh of wind and 500 of solar in each hour that was asked for and that the EIA has.
  vi.stubGlobal("fetch", async (url: string) => {
    const params = new URL(url).searchParams;
    const fueltype = params.get("facets[fueltype][]")!;
    const start = hoursOf(params.get("start")!);
    const end = Math.min(hoursOf(params.get("end")!), newest[fueltype]);
    const data = Array.from({ length: (end - start) / HOUR + 1 }, (_, i) => ({
      period: new Date(start + i * HOUR).toISOString().slice(0, 13),
      respondent: params.get("facets[respondent][]"),
      fueltype,
      value: fueltype === "WND" ? "1000" : "500",
    }));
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

  it("are none for a fuel whose newest hour is over four days old, and the other fuel stays", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    newest.SUN = hoursOf("2026-12-23T03");
    expect((await fetchEiaOutput("TEST")).solar).toHaveLength(720);
    newest.SUN = hoursOf("2026-12-12T03");
    const { wind, solar } = await fetchEiaOutput("TEST");
    expect([wind.length, solar.length]).toEqual([720, 0]);

    // Texas keeps the last good figures of its solar, which read `degraded` once they are a day old.
    const texas = await runErcot();
    expect(GWh(texas["ercot-west-wind"].generationTotalTWh)).toBeCloseTo(720 * 0.66, 6);
    expect(texas["ercot-west-wind"].sourceNote).not.toContain("100%");
    expect(["cached", "degraded"]).toContain(texas["ercot-west-solar"].sourceStatus);
    expect(texas["ercot-west-solar"].totalTWh).toBeGreaterThan(0);
  });

  it("are an error for a grid that has stopped sending both", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    newest = { WND: hoursOf("2026-12-12T03"), SUN: hoursOf("2026-12-12T03") };
    await expect(buildEiaIsoRegionPerFuel(config).run()).rejects.toThrow("returned no wind or solar rows");
  });
});
