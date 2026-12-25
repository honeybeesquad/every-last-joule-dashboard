import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildOntarioRegion, loadOntario, parseOntarioXml, type FuelHour,
} from "../../src/data/ontario-curtailment.json.js";

const HOUR_MS = 3_600_000;
const fixture = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../fixtures/ontario-sample.xml"), "utf8");
const total = (hours: FuelHour[], figure: "forecast" | "output") => hours.reduce((sum, hour) => sum + hour[figure], 0);

/** A plant's part of a report, with an output and a forecast for each hour from 1. A null leaves the hour out. */
const plant = (fuel: string, output: (number | null)[], forecast: (number | null)[]) => {
  const series = (tag: string, values: (number | null)[]) =>
    values.map((mw, i) => (mw === null ? "" : `<${tag}><Hour>${i + 1}</Hour><EnergyMW>${mw}</EnergyMW></${tag}>`)).join("");
  return `<Generator><GeneratorName>X</GeneratorName><FuelType>${fuel}</FuelType>` +
    `<Outputs>${series("Output", output)}</Outputs><Capabilities>${series("Capability", forecast)}</Capabilities></Generator>`;
};
const report = (day: string, ...plants: string[]) =>
  `<IMODocument><IMODocBody><Date>${day}</Date><Generators>${plants.join("")}</Generators></IMODocBody></IMODocument>`;

describe("the operator's report of a day", () => {
  it("has the forecast and the output of all wind and all solar plants by the hour", () => {
    // Hours 1 to 19 of 22 April 2026: 45 wind plants and 7 solar plants.
    const { wind, solar } = parseOntarioXml(fixture);
    expect(wind).toHaveLength(19);
    expect(wind[0]).toEqual({ utcTimestamp: "2026-04-22T05:00:00.000Z", forecast: 1264, output: 997 });
    expect([total(wind, "forecast"), total(wind, "output")]).toEqual([8380, 7964]);
    expect([total(solar, "forecast"), total(solar, "output")]).toEqual([3533, 3415]);
  });

  it("counts its hours in Eastern Standard Time, in summer too", () => {
    const { wind, solar } = parseOntarioXml(fixture);
    expect(wind.at(-1)!.utcTimestamp).toBe("2026-04-22T23:00:00.000Z");
    // Solar noon in southern Ontario (80 to 83° W) is 17:20 to 17:30 UTC.
    const centre = solar.reduce((sum, { utcTimestamp, output }) => sum + output * (new Date(utcTimestamp).getUTCHours() + 0.5), 0);
    expect(centre / total(solar, "output")).toBeGreaterThan(17);
    expect(centre / total(solar, "output")).toBeLessThan(18);
  });

  it("gives an hour of a plant only if it has both figures", () => {
    const { wind, solar } = parseOntarioXml(report(
      "2026-12-24",
      plant("WIND", [50, 40, 0], [60, null, 30]),
      plant("WIND", [5, 5, null], [5, 6, 7]),
      plant("NUCLEAR", [800], [800]),
    ));
    const byHour = Object.fromEntries(wind.map(({ utcTimestamp, forecast, output }) => [utcTimestamp.slice(11, 13), [forecast, output]]));
    expect(byHour).toEqual({ "05": [65, 55], "06": [6, 5], "07": [30, 0] });
    expect(solar).toEqual([]);
    expect(parseOntarioXml("<html>Service unavailable</html>")).toEqual({ wind: [], solar: [] });
  });
});

describe("what the operator turned down", () => {
  const end = Date.parse("2026-12-25T04:00:00Z");
  const now = new Date(end + HOUR_MS);
  /** The 720 hours up to `end`, from their number, the last one 719. */
  const month = (of: (hour: number) => { forecast: number; output: number }): FuelHour[] =>
    Array.from({ length: 720 }, (_, i) => ({ utcTimestamp: new Date(end - (719 - i) * HOUR_MS).toISOString(), ...of(i) }));

  it("is the forecast less the output over 30 days, in the hours with less output than forecast", () => {
    // Half of the hours are 60 MW short of the forecast, and the others 20 MW above it.
    const hours = month((i) => ({ forecast: 1000, output: i % 2 ? 940 : 1020 }));
    const region = buildOntarioRegion("wind", hours, now);
    expect(region.totalTWh).toBeCloseTo((360 * 60 - 360 * 20) / 1e6, 12);
    // Hour 719 is 04:00 UTC, so the even hours of the day are the short ones.
    expect(region.profile[4]).toBeCloseTo(0.04, 12);
    expect(region.profile[5]).toBe(0);
    expect(region.generationTotalTWh).toBeCloseTo((720 * 980) / 1e6, 12);
    expect(region).toMatchObject({
      regionId: "ontario-wind",
      wasteStatus: "measured",
      sourceStatus: "live",
      generationBasis: "measured-independent",
      lastUpdated: "2026-12-25T04:00:00.000Z",
    });
    expect(region.sourceNote).toContain("In the 30 days to 2026-12-25 that was 720 less 706 GWh.");
  });

  it("is nothing when the plants made as much as forecast", () => {
    const region = buildOntarioRegion("solar", month((i) => ({ forecast: 100, output: i % 2 ? 90 : 111 })), now);
    expect(region).toMatchObject({ totalTWh: 0, peakGW: 0, wasteStatus: "measured-zero" });
    expect(region.generationTotalTWh).toBeGreaterThan(0);
  });

  it("counts an hour once that comes in two reports", () => {
    const hours = month(() => ({ forecast: 100, output: 90 }));
    expect(buildOntarioRegion("wind", [...hours.slice(-24), ...hours], now)).toEqual(buildOntarioRegion("wind", hours, now));
  });

  it("needs most of the 30 days, and is called old two days after the last hour", () => {
    const hours = month(() => ({ forecast: 100, output: 90 }));
    expect(() => buildOntarioRegion("wind", hours.slice(100), now)).toThrow("IESO wind: 620 hours of data in 30 days");
    expect(buildOntarioRegion("wind", hours, new Date(end + 49 * HOUR_MS)).sourceStatus).toBe("degraded");
  });
});

describe("the loader", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("reads the last 30 days and today, by Ontario's date, and does without a report that fails", async () => {
    const asked: string[] = [];
    vi.stubEnv("LOADER_FETCH_RETRIES", "0");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", async (url: string) => {
      const day = /PUB_GenOutputCapability(?:_(\d{8}))?\.xml$/.exec(url)![1];
      asked.push(day ?? "today");
      if (day === "20261201") return new Response("", { status: 404 });
      const date = day ? `${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6)}` : "2026-12-24";
      // Four hours of the evening of 24 December are not over yet.
      const hours = day ? 24 : 20;
      return new Response(report(date, plant("WIND", Array(hours).fill(90), Array(24).fill(100)), plant("SOLAR", Array(hours).fill(9), Array(24).fill(10))));
    });
    // 20:30 on 24 December in Ontario.
    const regions = await loadOntario(new Date("2026-12-25T01:30:00Z"));
    expect(asked).toHaveLength(31);
    expect(asked.slice(0, 2)).toEqual(["today", "20261223"]);
    expect(asked.at(-1)).toBe("20261124");
    expect(Object.keys(regions)).toEqual(["ontario-wind", "ontario-solar"]);
    expect(regions["ontario-wind"].lastUpdated).toBe("2026-12-25T00:00:00.000Z");
    expect(regions["ontario-wind"].totalTWh).toBeCloseTo((696 * 10) / 1e6, 12);
    expect(regions["ontario-solar"].totalTWh).toBeCloseTo(696 / 1e6, 12);
  });
});
