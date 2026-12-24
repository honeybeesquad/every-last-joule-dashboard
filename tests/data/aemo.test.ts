import { describe, it, expect, beforeAll } from "vitest";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const csv = readFileSync(join(__dirname, "../fixtures/aemo-daily-sample.csv"), "utf8");

let parseAemoDispatchCsv: any;

describe("aemo parser", () => {
  beforeAll(async () => {
    const module = await import("../../src/data/aemo.json.js");
    parseAemoDispatchCsv = module.parseAemoDispatchCsv;
  });

  it("clusters directly constrained DUID output into the five AEMO regions", () => {
    const { points } = parseAemoDispatchCsv(csv);
    const cut = (id: string) => points[id].reduce((sum: number, point: { mw: number }) => sum + point.mw, 0);
    // NSW: the fixture only contains BANGOWF1 (a named per-plant DUID, excluded
    // from the state aggregate after the double-count fix). So NSW has no cut.
    expect(cut("aemo-nsw")).toBe(0);
    expect(cut("aemo-vic")).toBeGreaterThan(0);
    expect(cut("aemo-qld")).toBeGreaterThan(0);
    expect(cut("aemo-sa")).toBeGreaterThan(0);
    expect(cut("aemo-tas")).toBeGreaterThan(0);
  });

  it("gives the UTC start of each interval, which AEMO stamps with its end in market time", () => {
    const { points } = parseAemoDispatchCsv(csv);
    // SETTLEMENTDATE 2026/04/22 04:05:00 is the interval from 04:00 at UTC+10.
    expect(points["aemo-sa"][0].utcTimestamp).toBe("2026-04-21T18:00:00.000Z");
  });

  it("keeps the intervals without a cut as zeros, for every state alike", () => {
    // Averaged without them, an hour with one cut interval in twelve counted as
    // a full hour of that cut.
    const row = (time: string, uigf: number, cleared: number, capped: 0 | 1) =>
      `D,DISPATCH,UNIT_SOLUTION,4,"${time}",1,CATHROCK,${cleared},${uigf},${uigf},${capped}`;
    const { points, windPoints, solarPoints } = parseAemoDispatchCsv([
      "I,DISPATCH,UNIT_SOLUTION,4,SETTLEMENTDATE,RUNNO,DUID,TOTALCLEARED,AVAILABILITY,UIGF,SEMIDISPATCHCAP",
      row("2026/12/01 10:05:00", 60, 20, 1),
      row("2026/12/01 10:10:00", 60, 60, 1),
      row("2026/12/01 10:15:00", 60, 60, 0),
    ].join("\n"));
    const expected = [
      { utcTimestamp: "2026-12-01T00:00:00.000Z", mw: 40 },
      { utcTimestamp: "2026-12-01T00:05:00.000Z", mw: 0 },
      { utcTimestamp: "2026-12-01T00:10:00.000Z", mw: 0 },
    ];
    expect(points["aemo-sa"]).toEqual(expected);
    expect(windPoints["aemo-sa"]).toEqual(expected);
    for (const zeros of [solarPoints["aemo-sa"], points["aemo-tas"]]) {
      expect(zeros).toEqual(expected.map((point) => ({ ...point, mw: 0 })));
    }
  });

  it("uses UIGF minus dispatch target only when SEMIDISPATCHCAP is set", () => {
    const { points } = parseAemoDispatchCsv(csv);
    // NSW only had BANGOWF1 (a named per-plant DUID, now excluded from state
    // aggregate to avoid double-counting). Use QLD and VIC to verify the math.
    expect(points["aemo-qld"][0].mw).toBeCloseTo(359.62836, 5);
    expect(points["aemo-vic"][0].mw).toBeCloseTo(59.19, 5);
  });

  it("accumulates per-state wind/solar MW totals from the fueltech map", () => {
    const { windMwhTotal, solarMwhTotal } = parseAemoDispatchCsv(csv);
    // At least one state should have non-zero wind OR solar in the sample.
    const anyWind = Object.values(windMwhTotal as Record<string, number>).some((v) => v > 0);
    const anySolar = Object.values(solarMwhTotal as Record<string, number>).some((v) => v > 0);
    expect(anyWind || anySolar).toBe(true);
  });

  it("keeps state wind and solar point streams separate", () => {
    const { points, windPoints, solarPoints } = parseAemoDispatchCsv(csv);
    const stateIds = ["aemo-nsw", "aemo-vic", "aemo-qld", "aemo-sa", "aemo-tas"];

    for (const stateId of stateIds) {
      const totalMw = points[stateId].reduce((sum: number, point: { mw: number }) => sum + point.mw, 0);
      const windMw = windPoints[stateId].reduce((sum: number, point: { mw: number }) => sum + point.mw, 0);
      const solarMw = solarPoints[stateId].reduce((sum: number, point: { mw: number }) => sum + point.mw, 0);
      expect(totalMw).toBeCloseTo(windMw + solarMw, 6);
    }
  });
});
