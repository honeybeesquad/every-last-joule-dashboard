import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildWaSwisOutput, parseFacilityScada } from "../../src/data/wa-swis-output.json";

const sample = readFileSync(new URL("../fixtures/wem-scada-sample.json", import.meta.url), "utf8");
const file = (intervals: object[]) => JSON.stringify({ data: { facilityScadaDispatchIntervals: intervals } });

describe("AEMO's file of a day", () => {
  it("turns the energy of five minutes into output, in UTC, for each fuel", () => {
    const { wind, solar } = parseFacilityScada(sample);
    // 08:00 in Perth is midnight UTC. 0.2 MWh in five minutes is 2.4 MW.
    expect(wind.map(({ utcTimestamp }) => utcTimestamp)).toEqual(["2026-04-24T00:00:00.000Z", "2026-04-24T00:05:00.000Z"]);
    expect(wind[0].mw).toBeCloseTo(2.4, 9);
    expect(wind[1].mw).toBeCloseTo(3, 9);
    expect(solar[0].mw).toBeCloseTo(20.4, 9);
    expect(solar[1].mw).toBeCloseTo(21.6, 9);
  });

  it("knows a wind or solar farm by its code, a new one too, and no other plant", () => {
    const dispatchInterval = "2026-12-20T12:00:00+08:00";
    const { wind, solar } = parseFacilityScada(file([
      ...["ALINTA_WWF", "BLAIRFOX_WESTHILLS_WF3", "NEW_FARM_WF1"].map((code) => ({ dispatchInterval, code, quantity: 1 })),
      ...["MERSOLAR_PV1", "NAMKKN_MERR_SG1"].map((code) => ({ dispatchInterval, code, quantity: 0.5 })),
      ...["COLLIE_G1", "COLLIE_BESS2", "TESLA_KEMERTON_G1"].map((code) => ({ dispatchInterval, code, quantity: 20 })),
    ]));
    expect(wind).toEqual([{ utcTimestamp: "2026-12-20T04:00:00.000Z", mw: 36 }]);
    expect(solar).toEqual([{ utcTimestamp: "2026-12-20T04:00:00.000Z", mw: 12 }]);
  });

  it("counts a night as hours without output, not as hours without data", () => {
    const { solar } = parseFacilityScada(file([
      { dispatchInterval: "2026-12-20T23:00:00+08:00", code: "COLLIE_G1", quantity: 20 },
      { dispatchInterval: "2026-12-20T23:05:00+08:00", code: "GREENOUGH_RIVER_PV1", quantity: -0.01 },
    ]));
    expect(solar.map(({ mw }) => mw)).toEqual([0, 0]);
  });
});

/** Whole days up to 23 December, every five minutes: 600 MW of wind, and 120 MW of sun from 00:00 to 10:00 UTC. */
function days(count: number) {
  return Array.from({ length: count }, (_, day) => {
    const midnight = Date.parse("2026-12-23T00:00:00Z") - (count - 1 - day) * 86_400_000;
    const starts = Array.from({ length: 288 }, (_, i) => new Date(midnight + i * 300_000).toISOString());
    return {
      wind: starts.map((utcTimestamp) => ({ utcTimestamp, mw: 600 })),
      solar: starts.map((utcTimestamp) => ({ utcTimestamp, mw: utcTimestamp.slice(11, 13) < "10" ? 120 : 0 })),
    };
  });
}

describe("buildWaSwisOutput", () => {
  const now = new Date("2026-12-25T06:30:00Z");

  it("totals 30 days of output, and claims no waste", () => {
    const { "wa-swis-wind": wind, "wa-swis-solar": solar } = buildWaSwisOutput(days(31), now);
    for (const region of [wind, solar]) {
      expect(region).toMatchObject({
        wasteStatus: "unpublished", totalTWh: 0, peakGW: 0, confidenceTier: "T3-modelled", sourceStatus: "cached",
        lastUpdated: "2026-12-23T23:00:00.000Z",
        // The time of the fetch. A failed one three hours later must not call this record two days old.
        lastSuccessAt: now.toISOString(),
      });
      expect(region.sourceNote).toMatch(/Waste unpublished/);
    }
    // 720 hours of 0.6 GW, and 30 days with ten hours of 0.12 GW.
    expect(wind.generationTotalTWh).toBeCloseTo(0.432, 9);
    expect(solar.generationTotalTWh).toBeCloseTo(0.036, 9);
    expect(solar.generationProfile!.map((gw) => Number(gw.toFixed(6)))).toEqual([...Array(10).fill(0.12), ...Array(14).fill(0)]);
  });

  it("stops, so that the last good copy is served, when too many days are missing", () => {
    expect(() => buildWaSwisOutput(days(20), now)).toThrow(/AEMO WEM wind: 480 hours of data in 30 days/);
  });

  describe("when AEMO changes its codes or columns", () => {
    const wind = { code: "ALBANY_WF1", quantity: 1 };
    const solar = { code: "MERSOLAR_PV1", quantity: 1 };
    /** Thirty daily files up to 23 December, with the plants that `plants` gives for the day in every hour. Day 0 is the newest. */
    const month = (plants: (day: number) => object[]) => Array.from({ length: 30 }, (_, day) => parseFacilityScada(file(
      Array.from({ length: 24 }, (_, hour) => new Date(Date.parse("2026-12-23T23:00:00Z") - (day * 24 + hour) * 3_600_000).toISOString())
        .flatMap((dispatchInterval) => plants(day).map((plant) => ({ dispatchInterval, ...plant }))),
    )));

    it("does not serve a month of zeros", () => {
      expect(buildWaSwisOutput(month(() => [wind, solar]), now)["wa-swis-wind"].generationTotalTWh).toBeCloseTo(0.00864, 9);
      expect(() => buildWaSwisOutput(month(() => [{ ...wind, code: "ALBANY-WIND" }, solar]), now)).toThrow("AEMO WEM wind: 0 hours of data");
      expect(() => buildWaSwisOutput(month(() => [wind, { ...solar, code: "MERREDIN-SOLAR" }]), now)).toThrow("AEMO WEM solar: 0 hours of data");
      expect(() => buildWaSwisOutput(month(() => [{ code: "ALBANY_WF1", energyMWh: 1 }]), now)).toThrow("AEMO WEM wind: 0 hours of data");
    });

    it("takes the changed days as missing, so that the output does not shrink day by day", () => {
      const changedFor = (days: number) => month((day) => (day < days ? [{ ...wind, code: "ALBANY-WIND" }, solar] : [wind, solar]));
      // Two days are missing. The others still have 12 MW of wind in every hour.
      for (const gw of buildWaSwisOutput(changedFor(2), now)["wa-swis-wind"].generationProfile!) expect(gw).toBeCloseTo(0.012, 9);
      expect(() => buildWaSwisOutput(changedFor(3), now)).toThrow("AEMO WEM wind: 648 hours of data in 30 days");
    });
  });

  it("says so when the files have stopped", () => {
    expect(buildWaSwisOutput(days(31), new Date("2026-12-29T00:00:00Z"))["wa-swis-wind"])
      .toMatchObject({ sourceStatus: "degraded", lastSuccessAt: "2026-12-23T23:00:00.000Z" });
  });
});
