import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { buildDenmarkOutput, parseEnerginetPayload } from "../../src/data/denmark-output.json";

const __dirname = dirname(fileURLToPath(import.meta.url));
const payload = readFileSync(join(__dirname, "../fixtures/denmark-sample.json"), "utf8");
const REGION_IDS = ["denmark-west-wind", "denmark-west-solar", "denmark-east-wind", "denmark-east-solar"];

describe("denmark parser", () => {
  it("keeps the price areas and the fuels apart", () => {
    const series = parseEnerginetPayload(payload);
    expect(Object.keys(series).sort()).toEqual([...REGION_IDS].sort());
    const first = (id: string) => series[id][0];
    expect(first("denmark-west-wind")).toEqual({ utcTimestamp: "2026-04-01T00:00:00.000Z", mw: 10 });
    expect(first("denmark-west-solar").mw).toBe(26);
    expect(first("denmark-east-wind").mw).toBe(10);
    expect(first("denmark-east-solar").mw).toBe(0);
    expect(series["denmark-west-wind"][1].mw).toBe(100);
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

describe("buildDenmarkOutput", () => {
  const now = new Date("2026-12-24T21:00:00Z");

  it("totals 30 days of each region's own output, and claims no waste", () => {
    const regions = buildDenmarkOutput(parseEnerginetPayload(response(50)), now);
    expect(Object.keys(regions)).toEqual(REGION_IDS);
    // 720 h × 2,000 MW, and 30 noons × 500 MW.
    expect(regions["denmark-west-wind"].generationTotalTWh).toBeCloseTo(1.44, 9);
    expect(regions["denmark-west-solar"].generationTotalTWh).toBeCloseTo(0.015, 9);
    expect(regions["denmark-east-wind"].generationTotalTWh).toBeCloseTo(0.072, 9);
    expect(regions["denmark-east-solar"].generationTotalTWh).toBeCloseTo(0.003, 9);
    for (const region of Object.values(regions)) {
      expect(region).toMatchObject({
        wasteStatus: "unpublished", totalTWh: 0, peakGW: 0, lastUpdated: "2026-12-14T23:00:00.000Z", sourceStatus: "cached",
        // The time of the fetch. A failed one three hours later must not call this record ten days old.
        lastSuccessAt: now.toISOString(),
      });
    }
    expect(regions["denmark-west-solar"].generationProfile?.findIndex((gw) => gw > 0)).toBe(12);
  });

  it("stops, so the last good snapshot is served, when the answer holds too few days", () => {
    // Until December 2026 the request reached back 30 days, and these 20 days passed for 30.
    expect(() => buildDenmarkOutput(parseEnerginetPayload(response(20)), now)).toThrow(/480 hours of data in 30 days/);
    expect(() => buildDenmarkOutput({}, now)).toThrow(/0 hours of data/);
  });

  it("does not call the figures current once Energinet is three weeks behind", () => {
    const regions = buildDenmarkOutput(parseEnerginetPayload(response(50)), new Date("2027-01-05T00:00:00Z"));
    expect(regions["denmark-west-wind"]).toMatchObject({ sourceStatus: "degraded", lastSuccessAt: "2026-12-14T23:00:00.000Z" });
  });
});
