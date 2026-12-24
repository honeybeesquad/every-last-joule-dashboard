import { describe, expect, it } from "vitest";
import { buildBelgiumRegion, parseEliaCsv } from "../../src/data/belgium.json";
import { checkWindow } from "../../scripts/lib/window-ratio";

const WIND_HEADER = "datetime;resolutioncode;offshoreonshore;region;gridconnectiontype;measured;mostrecentforecast";
const SOLAR_HEADER = "datetime;resolutioncode;region;gridconnectiontype;measured_upscaled;monitoredcapacity";

describe("parseEliaCsv", () => {
  it("adds up wind by region and grid, and applies 2%", () => {
    const points = parseEliaCsv("wind", [
      WIND_HEADER,
      "2026-12-01T00:15:00+00:00;PT15M;Onshore;Flanders;Dso;300;999",
      "2026-12-01T00:00:00+00:00;PT15M;Offshore;Federal;Elia;1000;999",
      "2026-12-01T00:00:00+00:00;PT15M;Onshore;Flanders;Dso;400;999",
      "2026-12-01T00:00:00+00:00;PT15M;Onshore;Wallonia;Dso;-5;999",
    ].join("\n"));
    expect(points).toEqual([
      { utcTimestamp: "2026-12-01T00:00:00.000Z", mw: expect.closeTo(28, 9) },
      { utcTimestamp: "2026-12-01T00:15:00.000Z", mw: expect.closeTo(6, 9) },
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
        .toEqual([{ utcTimestamp: "2026-12-01T12:00:00.000Z", mw: expect.closeTo(10, 9) }]);
    }
  });

  it("does not read a renamed column as zero, and names the columns there are", () => {
    expect(() => parseEliaCsv("solar", `${WIND_HEADER}\n2026-12-01T00:00:00+00:00;PT15M;Onshore;Flanders;Dso;1;1`))
      .toThrow(/ods209: no measured_upscaled column in datetime;resolutioncode;/);
  });
});

describe("buildBelgiumRegion", () => {
  const now = new Date("2026-12-24T12:00:00Z");
  /** `days` days of quarter hours at 20 MW, up to the end of 23 December. */
  const quarterHours = (days: number) => Array.from({ length: days * 96 }, (_, i) => ({
    utcTimestamp: new Date(Date.UTC(2026, 11, 24) - (days * 96 - i) * 900_000).toISOString(),
    mw: 20,
  }));

  it("totals 30 days", () => {
    const region = buildBelgiumRegion("wind", quarterHours(44), now);
    expect(region.totalTWh).toBeCloseTo(0.0144, 9);
    expect(checkWindow({ ...region })).toEqual({ status: "ok", days: expect.closeTo(30, 6) });
    expect(region).toMatchObject({ regionId: "belgium-wind", lastUpdated: "2026-12-23T23:00:00.000Z", sourceStatus: "live" });
  });

  it("stops, so the last good snapshot is served, when Elia's answer is short or empty", () => {
    expect(() => buildBelgiumRegion("wind", quarterHours(7), now)).toThrow(/168 hours of data in 30 days/);
    // What the discontinued solar set answered from 26 October 2026, which passed for a live zero.
    expect(() => buildBelgiumRegion("solar", parseEliaCsv("solar", SOLAR_HEADER), now)).toThrow(/0 hours of data/);
  });

  it("does not call the figures live once Elia is four days behind", () => {
    expect(buildBelgiumRegion("solar", quarterHours(44), new Date("2026-12-28T12:00:00Z")).sourceStatus).toBe("degraded");
  });
});
