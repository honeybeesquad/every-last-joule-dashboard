import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { buildDenmarkRegions, fromNationalSnapshot, parseEnerginetPayload } from "../../src/data/denmark.json";
import type { RegionData } from "../../src/lib/types";
import { checkWindow } from "../../scripts/lib/window-ratio";

const __dirname = dirname(fileURLToPath(import.meta.url));
const payload = readFileSync(join(__dirname, "../fixtures/denmark-sample.json"), "utf8");
const REGION_IDS = ["denmark-west-wind", "denmark-west-solar", "denmark-east-wind", "denmark-east-solar"];

describe("denmark parser", () => {
  it("keeps the price areas and the fuels apart, and applies 4%", () => {
    const series = parseEnerginetPayload(payload);
    expect(Object.keys(series).sort()).toEqual([...REGION_IDS].sort());
    const first = (id: string) => series[id][0];
    expect(first("denmark-west-wind")).toEqual({ utcTimestamp: "2026-04-01T00:00:00.000Z", mw: expect.closeTo(0.4, 9) });
    expect(first("denmark-west-solar").mw).toBeCloseTo(1.04, 9);
    expect(first("denmark-east-wind").mw).toBeCloseTo(0.4, 9);
    expect(first("denmark-east-solar").mw).toBe(0);
    expect(series["denmark-west-wind"][1].mw).toBeCloseTo(4, 9);
  });

  it("does not read a renamed column as zero", () => {
    expect(() => parseEnerginetPayload(payload.replaceAll("SolarPowerGe40kW_MWh", "SolarPowerGe40kWMWh")))
      .toThrow(/no SolarPowerGe40kW_MWh column/);
  });
});

/** `days` days of hours up to 23:00 UTC on 14 December, newest first as the API sorts them. */
function response(days: number): string {
  const newest = Date.UTC(2026, 11, 14, 23);
  const template = (JSON.parse(payload) as { records: Record<string, unknown>[] }).records[0];
  const zero = Object.fromEntries(Object.keys(template).map((column) => [column, 0]));
  const records = Array.from({ length: days * 24 }, (_, ago) => {
    const time = new Date(newest - ago * 3_600_000);
    const HourUTC = time.toISOString().slice(0, 19);
    const sun = time.getUTCHours() === 12 ? 500 : 0;
    return [
      { ...zero, HourUTC, PriceArea: "DK1", OnshoreWindGe50kW_MWh: 2_000, SolarPowerGe40kW_MWh: sun },
      { ...zero, HourUTC, PriceArea: "DK2", OffshoreWindGe100MW_MWh: 100, SolarPowerLt10kW_MWh: sun / 5 },
    ];
  }).flat();
  return JSON.stringify({ records });
}

describe("buildDenmarkRegions", () => {
  const now = new Date("2026-12-24T21:00:00Z");

  it("totals 30 days of each region's own output", () => {
    const regions = buildDenmarkRegions(parseEnerginetPayload(response(50)), now);
    expect(Object.keys(regions)).toEqual(REGION_IDS);
    // 720 h × 2,000 MW × 4%, and 30 noons × 500 MW × 4%.
    expect(regions["denmark-west-wind"].totalTWh).toBeCloseTo(0.0576, 9);
    expect(regions["denmark-west-solar"].totalTWh).toBeCloseTo(0.0006, 9);
    expect(regions["denmark-east-wind"].totalTWh).toBeCloseTo(0.00288, 9);
    expect(regions["denmark-east-solar"].totalTWh).toBeCloseTo(0.00012, 9);
    for (const region of Object.values(regions)) {
      expect(checkWindow({ ...region })).toEqual({ status: "ok", days: expect.closeTo(30, 6) });
      expect(region).toMatchObject({ lastUpdated: "2026-12-14T23:00:00.000Z", sourceStatus: "live" });
    }
    expect(regions["denmark-west-solar"].profile.findIndex((gw) => gw > 0)).toBe(12);
  });

  it("stops, so the last good snapshot is served, when the answer holds too few days", () => {
    // Until December 2026 the request reached back 30 days, and these 20 days passed for 30.
    expect(() => buildDenmarkRegions(parseEnerginetPayload(response(20)), now)).toThrow(/480 hours of data in 30 days/);
    expect(() => buildDenmarkRegions({}, now)).toThrow(/0 hours of data/);
  });

  it("does not call the figures live once Energinet is three weeks behind", () => {
    const regions = buildDenmarkRegions(parseEnerginetPayload(response(50)), new Date("2027-01-05T00:00:00Z"));
    expect(regions["denmark-west-wind"].sourceStatus).toBe("degraded");
  });
});

describe("fromNationalSnapshot", () => {
  it("divides a national record from before the split, and passes on a new one", () => {
    const national = {
      regionId: "denmark", profile: Array(24).fill(0.1), latestProfile: null, totalTWh: 0.056, peakGW: 0.1,
      lastUpdated: "2026-12-14T23:00:00.000Z", fuelShare: { wind: 0.9, solar: 0.1 },
    } as unknown as RegionData;
    const regions = fromNationalSnapshot(national);
    expect(Object.keys(regions)).toEqual(REGION_IDS);
    expect(regions["denmark-west-wind"]).toMatchObject({ regionId: "denmark-west-wind", totalTWh: expect.closeTo(0.0378, 9) });
    expect(regions["denmark-east-solar"].totalTWh).toBeCloseTo(0.0014, 9);
    expect(regions["denmark-east-solar"].fuelShare).toBeUndefined();
    expect(fromNationalSnapshot(regions)).toBe(regions);
  });
});
