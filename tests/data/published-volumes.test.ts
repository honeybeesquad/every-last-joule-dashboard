import { describe, expect, it } from "vitest";
import { buildPublishedRegion, buildPublishedVolumes, PUBLISHED } from "../../src/data/published-volumes.json.js";
import { REGIONS } from "../../src/lib/regions.js";

const CHRISTMAS = new Date("2026-12-25T01:30:00Z");

describe("waste reported by the month or quarter", () => {
  it("is an even share of the latest volume for that time of year", () => {
    // 25 November to 24 December, all in the fourth quarter.
    const { "alberta-wind": wind } = buildPublishedVolumes(CHRISTMAS);
    expect(wind.totalTWh).toBeCloseTo(((715.4 / 92) * 30) / 1000, 12);
    expect(wind.lastUpdated).toBe("2025-12-31T00:00:00.000Z");
    expect(wind.sourceNote).toContain("An estimate for the last 30 days, at the rate of 2025-Q4.");
  });

  it("changes over with the month, day by day", () => {
    // 11 May to 9 June: 21 days of May and 9 of June.
    const { "ontario-hydro": ontario } = buildPublishedVolumes(new Date("2026-06-10T12:00:00Z"));
    expect(ontario.totalTWh).toBeCloseTo(((398 / 31) * 21 + (84 / 30) * 9) / 1000, 12);
    expect(ontario.sourceNote).toContain("at the rate of 2025-05 and 2025-06.");
  });

  it("moves to a newer volume as soon as there is one", () => {
    const gwh = { "2025-H1": 0, "2025-Q3": 0, "2025-10": 31, "2025-11": 60, "2025-12": 31, "2026-11": 120 };
    const region = buildPublishedRegion("x", { gwh, note: "" }, CHRISTMAS);
    // Six days of November at 4 GWh a day, and 24 of December at 1.
    expect(region.totalTWh).toBeCloseTo((6 * 4 + 24) / 1000, 12);
    expect(region.sourceNote).toContain("at the rate of 2026-11 and 2025-12.");
    expect(region.lastUpdated).toBe("2026-11-30T00:00:00.000Z");
    expect(region.annualWasteTWh).toBeCloseTo((31 + 120 + 31) / 1000, 12);
  });

  it("may be a half year's", () => {
    // 16 May to 14 June, in a half year of 181 days.
    const { "south-korea-solar": korea } = buildPublishedVolumes(new Date("2026-06-15T12:00:00Z"));
    expect(korea.totalTWh).toBeCloseTo(((77.664 / 181) * 30) / 1000, 12);
    expect(korea.sourceNote).toContain("at the rate of 2026-H1.");
    expect(korea.lastUpdated).toBe("2026-06-30T00:00:00.000Z");
  });

  it("is refused for a time of year without a volume", () => {
    expect(() => buildPublishedRegion("x", { gwh: { "2026-Q3": 1 }, note: "" }, CHRISTMAS)).toThrow("month 11");
  });
});

describe("every region in the table", () => {
  it("is on the map and has a volume for the whole year", () => {
    for (const id of Object.keys(PUBLISHED)) expect(REGIONS.find((r) => r.id === id)?.tier, id).toBe("estimated");
    for (let month = 0; month < 12; month++) {
      for (const region of Object.values(buildPublishedVolumes(new Date(Date.UTC(2027, month, 15))))) {
        const fromProfile = (region.profile.reduce((sum, gw) => sum + gw, 0) * 30) / 1000;
        expect(fromProfile, region.regionId).toBeCloseTo(region.totalTWh, 12);
      }
    }
  });

  it("states its year, the same on any day", () => {
    const years = (now: Date) =>
      Object.fromEntries(Object.values(buildPublishedVolumes(now)).map((r) => [r.regionId, Math.round(r.annualWasteTWh! * 1e5) / 100]));
    expect(years(CHRISTMAS)).toEqual({
      "alberta-wind": 2112.5, "alberta-solar": 63.5, kenya: 392.32, "ontario-hydro": 698,
      "south-korea-solar": 78.66, "south-korea-wind": 8.41, jeju: 0, "pakistan-wind": 519,
    });
    expect(years(new Date("2027-05-15T00:00:00Z"))).toEqual(years(CHRISTMAS));
  });

  it("loses Kenya's steam at night and Alberta's solar output by day", () => {
    const { kenya, "alberta-solar": solar } = buildPublishedVolumes(CHRISTMAS);
    const hours = (profile: number[]) => profile.flatMap((gw, hour) => (gw > 0 ? [hour] : []));
    expect(hours(kenya.profile)).toEqual([0, 1, 21, 22, 23]);
    expect(solar.profile.indexOf(solar.peakGW)).toBe(19);
    expect(solar.profile[7]).toBe(0);
  });
});
