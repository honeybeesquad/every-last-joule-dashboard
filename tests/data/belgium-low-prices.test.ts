import { describe, expect, it } from "vitest";
import { buildBelgiumRegions, parseEliaCsv } from "../../src/data/belgium-low-prices.json";
import { checkWindow } from "../../scripts/lib/window-ratio";

const WIND_HEADER = "datetime;resolutioncode;offshoreonshore;region;gridconnectiontype;measured;mostrecentforecast";
const SOLAR_HEADER = "datetime;resolutioncode;region;gridconnectiontype;measured_upscaled;monitoredcapacity";

describe("parseEliaCsv", () => {
  it("adds up wind by region and grid", () => {
    const points = parseEliaCsv("wind", [
      WIND_HEADER,
      "2026-12-01T00:15:00+00:00;PT15M;Onshore;Flanders;Dso;300;999",
      "2026-12-01T00:00:00+00:00;PT15M;Offshore;Federal;Elia;1000;999",
      "2026-12-01T00:00:00+00:00;PT15M;Onshore;Flanders;Dso;400;999",
      "2026-12-01T00:00:00+00:00;PT15M;Onshore;Wallonia;Dso;-5;999",
    ].join("\n"));
    expect(points).toEqual([
      { utcTimestamp: "2026-12-01T00:00:00.000Z", mw: 1400 },
      { utcTimestamp: "2026-12-01T00:15:00.000Z", mw: 300 },
    ]);
  });

  it("leaves out a quarter hour that is not fully measured, instead of reading the forecast", () => {
    // The loader used the week ahead's forecast as output until December 2026.
    const points = parseEliaCsv("wind", [
      WIND_HEADER,
      "2026-12-01T00:00:00+00:00;PT15M;Offshore;Federal;Elia;1000;999",
      "2026-12-01T00:00:00+00:00;PT15M;Onshore;Flanders;Dso;;999",
      "2026-12-01T00:15:00+00:00;PT15M;Offshore;Federal;Elia;500;999",
    ].join("\n"));
    expect(points.map((p) => p.utcTimestamp)).toEqual(["2026-12-01T00:15:00.000Z"]);
  });

  it("counts solar once where the country, its regions and its provinces all have rows", () => {
    const provinces = [
      "2026-12-01T12:00:00+00:00;PT15M;Antwerp;Total;300;1",
      "2026-12-01T12:00:00+00:00;PT15M;Namur;Total;200;1",
    ];
    const regions = [
      "2026-12-01T12:00:00+00:00;PT15M;Flanders;Total;300;1",
      "2026-12-01T12:00:00+00:00;PT15M;Wallonia;Total;200;1",
    ];
    const country = "2026-12-01T12:00:00+00:00;PT15M;Belgium;Total;500;1";
    for (const rows of [provinces, [...regions, ...provinces], [country, ...regions, ...provinces]]) {
      expect(parseEliaCsv("solar", [SOLAR_HEADER, ...rows].join("\n")))
        .toEqual([{ utcTimestamp: "2026-12-01T12:00:00.000Z", mw: 500 }]);
    }
  });

  it("does not read a renamed column as zero, and names the columns there are", () => {
    expect(() => parseEliaCsv("solar", `${WIND_HEADER}\n2026-12-01T00:00:00+00:00;PT15M;Onshore;Flanders;Dso;1;1`))
      .toThrow(/ods209: no measured_upscaled column in datetime;resolutioncode;/);
  });
});

describe("buildBelgiumRegions", () => {
  const now = new Date("2026-05-31T12:00:00Z");
  const END = Date.UTC(2026, 4, 31);
  /** `days` days of quarter hours at `mw`, up to the end of 30 May. */
  const quarterHours = (mw: number, days = 44) => Array.from({ length: days * 96 }, (_, i) => ({
    utcTimestamp: new Date(END - (days * 96 - i) * 900_000).toISOString(),
    mw,
  }));
  /** 44 days of hourly prices, zero from noon to 14:00 UTC on the last ten days. */
  const prices = new Map(Array.from({ length: 44 * 24 }, (_, i) => {
    const ms = END - (44 * 24 - i) * 3_600_000;
    return [ms, ms >= END - 10 * 86_400_000 && [12, 13].includes(new Date(ms).getUTCHours()) ? 0 : 50];
  }));

  it("loses 75 MWh in an hour with a price of zero or below, shared by the output in it", () => {
    const { "belgium-wind": wind, "belgium-solar": solar } =
      buildBelgiumRegions({ wind: quarterHours(300), solar: quarterHours(900) }, prices, now);
    const lost = (20 * 17_000) / 228 / 1e6;
    expect(wind.totalTWh).toBeCloseTo(lost / 4, 12);
    expect(solar.totalTWh).toBeCloseTo((lost * 3) / 4, 12);
    expect(solar.profile.findIndex((gw) => gw > 0)).toBe(12);
    expect(checkWindow({ ...solar })).toEqual({ status: "ok", days: expect.closeTo(30, 6) });
    expect(solar.sourceNote).toMatch(/^20 of the 720 hours had a price of zero or below\. The two Belgian rows count 75 MWh/);
    expect(solar).toMatchObject({ sourceStatus: "live", lastUpdated: "2026-05-30T23:00:00.000Z", annualWasteTWh: 0.044 });
  });

  it("gives the output beside it, which the two rows do not take a rate from", () => {
    const { "belgium-wind": wind } = buildBelgiumRegions({ wind: quarterHours(300), solar: quarterHours(900) }, prices, now);
    expect(wind.generationTotalTWh).toBeCloseTo((720 * 300) / 1e6, 12);
    expect(wind.generationProfile).toEqual(Array(24).fill(expect.closeTo(0.3, 12)));
    expect(wind.generationBasis).toBe("anchor-implied");
  });

  it("loses nothing in an hour without any output", () => {
    const regions = buildBelgiumRegions({ wind: quarterHours(0), solar: quarterHours(0) }, prices, now);
    expect(Object.values(regions).map((region) => region.totalTWh)).toEqual([0, 0]);
  });

  it("stops, so the last good snapshot is served, when Elia's answer is short or empty", () => {
    expect(() => buildBelgiumRegions({ wind: quarterHours(300, 7), solar: quarterHours(900) }, prices, now))
      .toThrow(/168 hours of data in 30 days/);
    // What the discontinued solar set answered from 26 October 2026, which passed for a live zero.
    expect(() => buildBelgiumRegions({ wind: quarterHours(300), solar: parseEliaCsv("solar", SOLAR_HEADER) }, prices, now))
      .toThrow(/0 hours of data/);
  });

  it("does not call the figures live once a feed is four days behind", () => {
    const late = buildBelgiumRegions(
      { wind: quarterHours(300), solar: quarterHours(900) }, prices, new Date("2026-06-04T12:00:00Z"),
    );
    expect(late["belgium-solar"].sourceStatus).toBe("degraded");
  });
});
