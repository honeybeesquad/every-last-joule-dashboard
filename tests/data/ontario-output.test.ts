import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildOntarioOutput, parseOntarioXml } from "../../src/data/ontario-output.json";

/** IESO's report of 22 April 2026 at 19:15 EST: 45 wind plants and 7 solar plants, hours 1 to 19. */
const report = parseOntarioXml(readFileSync(new URL("../fixtures/ontario-sample.xml", import.meta.url), "utf8"));
const sum = (points: { mw: number }[]) => points.reduce((total, { mw }) => total + mw, 0);

describe("the IESO's report of a day", () => {
  it("adds up all plants of a fuel, hour by hour", () => {
    expect(report.wind).toHaveLength(19);
    expect(report.wind.slice(0, 3).map(({ mw }) => mw)).toEqual([997, 816, 749]);
    expect(report.solar.slice(4, 8).map(({ mw }) => mw)).toEqual([0, 3, 41, 148]);
    expect([sum(report.wind), sum(report.solar)]).toEqual([7_964, 3_415]);
  });

  it("has its hours in Eastern Standard Time, in summer too", () => {
    // Clocks in Ontario showed daylight time on that day.
    expect(report.wind[0].utcTimestamp).toBe("2026-04-22T05:00:00.000Z");
    expect(report.wind.at(-1)!.utcTimestamp).toBe("2026-04-22T23:00:00.000Z");
    // Solar noon in southern Ontario (80 to 83° W) is 17:20 to 17:30 UTC.
    const centre = sum(report.solar.map(({ utcTimestamp, mw }) => ({ mw: mw * (new Date(utcTimestamp).getUTCHours() + 0.5) }))) / sum(report.solar);
    expect(centre).toBeGreaterThan(17);
    expect(centre).toBeLessThan(18);
  });

  it("leaves out an hour without a value, and counts a plant that draws power as zero", () => {
    const { wind, solar } = parseOntarioXml(`<IMODocument><IMODocBody><Date>2026-12-25</Date><Generators>
      <Generator><FuelType>WIND</FuelType><Outputs>
        <Output><Hour>1</Hour><EnergyMW>-2</EnergyMW></Output><Output><Hour>2</Hour><EnergyMW>40</EnergyMW></Output><Output><Hour>3</Hour></Output>
      </Outputs></Generator>
      <Generator><FuelType>NUCLEAR</FuelType><Outputs><Output><Hour>1</Hour><EnergyMW>800</EnergyMW></Output></Outputs></Generator>
    </Generators></IMODocBody></IMODocument>`);
    expect(wind).toEqual([{ utcTimestamp: "2026-12-25T05:00:00.000Z", mw: 0 }, { utcTimestamp: "2026-12-25T06:00:00.000Z", mw: 40 }]);
    expect(solar).toEqual([]);
  });
});

/** Whole days up to 24 December, the oldest first: 1,000 MW of wind, and 200 MW of sun from 14:00 to 20:00 UTC. */
function reports(days: number) {
  return Array.from({ length: days }, (_, day) => {
    const midnight = Date.parse("2026-12-24T05:00:00Z") - (days - 1 - day) * 86_400_000;
    const hours = Array.from({ length: 24 }, (_, hour) => new Date(midnight + hour * 3_600_000).toISOString());
    return {
      wind: hours.map((utcTimestamp) => ({ utcTimestamp, mw: 1_000 })),
      solar: hours.map((utcTimestamp) => ({ utcTimestamp, mw: utcTimestamp.slice(11, 13) >= "14" && utcTimestamp.slice(11, 13) < "20" ? 200 : 0 })),
    };
  });
}

describe("buildOntarioOutput", () => {
  const now = new Date("2026-12-25T06:30:00Z");

  it("totals 30 days of output, and claims no waste", () => {
    const { "ontario-wind": wind, "ontario-solar": solar } = buildOntarioOutput(reports(31), now);
    for (const region of [wind, solar]) {
      expect(region).toMatchObject({
        wasteStatus: "unpublished", totalTWh: 0, peakGW: 0, confidenceTier: "T3-modelled", sourceStatus: "cached",
        lastUpdated: "2026-12-25T04:00:00.000Z",
      });
      expect(region.sourceNote).toMatch(/Waste unpublished/);
    }
    // 720 hours of 1 GW, and 30 days with six hours of 0.2 GW.
    expect(wind.generationTotalTWh).toBeCloseTo(0.72, 9);
    expect(solar.generationTotalTWh).toBeCloseTo(0.036, 9);
    expect(solar.generationProfile!.findIndex((gw) => gw > 0)).toBe(14);
  });

  it("counts an hour once when two reports have it, with the later value", () => {
    const later = reports(1).map(({ wind, solar }) => ({ wind: wind.map((point) => ({ ...point, mw: 2_000 })), solar }));
    const { "ontario-wind": wind } = buildOntarioOutput([...reports(31), ...later], now);
    expect(wind.generationTotalTWh).toBeCloseTo(0.72 + 0.024, 9);
  });

  it("stops, so that the last good copy is served, when too many days are missing", () => {
    expect(() => buildOntarioOutput(reports(20), now)).toThrow(/IESO wind: 480 hours of data in 30 days/);
  });

  it("says so when the reports have stopped", () => {
    expect(buildOntarioOutput(reports(31), new Date("2026-12-28T00:00:00Z"))["ontario-wind"].sourceStatus).toBe("degraded");
  });
});
