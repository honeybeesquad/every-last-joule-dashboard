import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { parseAemoDispatchCsv, stateRegion } from "../../src/data/aemo.json.js";
import { curtailmentShare } from "../../src/lib/generation-share.js";
import type { CurtailmentPoint } from "../../src/lib/types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const csv = readFileSync(join(__dirname, "../fixtures/aemo-daily-sample.csv"), "utf8");

const sum = (points: CurtailmentPoint[]) => points.reduce((total, point) => total + point.mw, 0);

/** A report with one wind farm of South Australia, CATHROCK. */
const report = (rows: Array<{ time: string; forecast: number; cleared: number; capped: 0 | 1 }>) => [
  "I,DISPATCH,UNIT_SOLUTION,4,SETTLEMENTDATE,RUNNO,DUID,TOTALCLEARED,AVAILABILITY,UIGF,SEMIDISPATCHCAP",
  ...rows.map(({ time, forecast, cleared, capped }) =>
    `D,DISPATCH,UNIT_SOLUTION,4,"${time}",1,CATHROCK,${cleared},${forecast},${forecast},${capped}`),
].join("\n");

describe("aemo parser", () => {
  it("clusters directly constrained DUID output into the five AEMO regions", () => {
    const rows = parseAemoDispatchCsv(csv);
    // NSW: the fixture only contains BANGOWF1 (a named per-plant DUID, excluded
    // from the state aggregate after the double-count fix). So NSW has no cut.
    expect(sum(rows["aemo-nsw-wind"].cut)).toBe(0);
    expect(sum(rows["aemo-nsw-solar"].cut)).toBe(0);
    // BANN1 (Victoria), ALDGASF1 (Queensland) and ADPPV1 (South Australia) are
    // solar farms, WOOLNTH1 (Tasmania) is a wind farm.
    for (const id of ["aemo-vic-solar", "aemo-qld-solar", "aemo-sa-solar", "aemo-tas-wind"] as const) {
      expect(sum(rows[id].cut), id).toBeGreaterThan(0);
    }
    for (const id of ["aemo-vic-wind", "aemo-qld-wind", "aemo-sa-wind", "aemo-tas-solar"] as const) {
      expect(sum(rows[id].cut), id).toBe(0);
    }
  });

  it("gives the UTC start of each interval, which AEMO stamps with its end in market time", () => {
    // SETTLEMENTDATE 2026/04/22 04:05:00 is the interval from 04:00 at UTC+10.
    expect(parseAemoDispatchCsv(csv)["aemo-sa-solar"].cut[0].utcTimestamp).toBe("2026-04-21T18:00:00.000Z");
  });

  it("keeps the intervals without a cut as zeros, for every state alike", () => {
    // Averaged without them, an hour with one cut interval in twelve counted as
    // a full hour of that cut.
    const rows = parseAemoDispatchCsv(report([
      { time: "2026/12/01 10:05:00", forecast: 60, cleared: 20, capped: 1 },
      { time: "2026/12/01 10:10:00", forecast: 60, cleared: 60, capped: 1 },
      { time: "2026/12/01 10:15:00", forecast: 60, cleared: 60, capped: 0 },
    ]));
    const expected = [
      { utcTimestamp: "2026-12-01T00:00:00.000Z", mw: 40, intervalHours: 5 / 60 },
      { utcTimestamp: "2026-12-01T00:05:00.000Z", mw: 0, intervalHours: 5 / 60 },
      { utcTimestamp: "2026-12-01T00:10:00.000Z", mw: 0, intervalHours: 5 / 60 },
    ];
    expect(rows["aemo-sa-wind"].cut).toEqual(expected);
    for (const { cut } of [rows["aemo-sa-solar"], rows["aemo-tas-wind"]]) {
      expect(cut).toEqual(expected.map((point) => ({ ...point, mw: 0 })));
    }
  });

  it("uses UIGF minus dispatch target only when SEMIDISPATCHCAP is set", () => {
    const rows = parseAemoDispatchCsv(csv);
    // NSW only had BANGOWF1 (a named per-plant DUID, now excluded from state
    // aggregate to avoid double-counting). Use QLD and VIC to verify the math.
    expect(rows["aemo-qld-solar"].cut[0].mw).toBeCloseTo(359.62836, 5);
    expect(rows["aemo-vic-solar"].cut[0].mw).toBeCloseTo(59.19, 5);
  });

  it("adds up what the farms made in every interval, capped or not", () => {
    const rows = parseAemoDispatchCsv(report([
      { time: "2026/12/01 10:05:00", forecast: 60, cleared: 20, capped: 1 },
      { time: "2026/12/01 10:10:00", forecast: 60, cleared: 50, capped: 0 },
    ]));
    expect(rows["aemo-sa-wind"].output.map((point) => point.mw)).toEqual([20, 50]);
    expect(sum(rows["aemo-sa-solar"].output)).toBe(0);
    // BANGOWF1 made 100 and 125 MW in the fixture, and has a row of its own.
    expect(sum(parseAemoDispatchCsv(csv)["aemo-nsw-wind"].output)).toBe(0);
  });
});

describe("a state's row", () => {
  it("shows the output beside the loss, and so the share lost", () => {
    // Two capped intervals and two free ones in one hour of 40 to 60 MW.
    const { "aemo-sa-wind": wind, "aemo-tas-solar": none } = parseAemoDispatchCsv(report([
      { time: "2026/12/01 10:05:00", forecast: 60, cleared: 20, capped: 1 },
      { time: "2026/12/01 10:10:00", forecast: 60, cleared: 40, capped: 1 },
      { time: "2026/12/01 10:15:00", forecast: 60, cleared: 60, capped: 0 },
      { time: "2026/12/01 10:20:00", forecast: 40, cleared: 40, capped: 0 },
    ]));
    const row = stateRegion("aemo-sa-wind", wind);
    expect(row.totalTWh * 1e6).toBeCloseTo((40 + 20) * 5 / 60, 9);
    expect(row.generationTotalTWh! * 1e6).toBeCloseTo((20 + 40 + 60 + 40) * 5 / 60, 9);
    expect(row.profile[0] * 1000).toBeCloseTo(15, 9);
    expect(row.generationProfile![0] * 1000).toBeCloseTo(40, 9);
    expect(curtailmentShare(row)).toBeCloseTo(60 / 220, 12);

    // Tasmania has no solar farm that AEMO dispatches: no loss, and no output to show.
    const empty = stateRegion("aemo-tas-solar", none);
    expect(empty.totalTWh).toBe(0);
    expect(empty).not.toHaveProperty("generationTotalTWh");
    expect(curtailmentShare(empty)).toBeNull();
  });

  it("is live while AEMO's reports go on, and not once they have stopped", () => {
    const { "aemo-sa-wind": wind } = parseAemoDispatchCsv(report([
      { time: "2026/12/01 10:05:00", forecast: 60, cleared: 20, capped: 1 },
    ]));
    expect(stateRegion("aemo-sa-wind", wind, new Date("2026-12-02T00:00:00Z")).sourceStatus).toBe("live");
    expect(stateRegion("aemo-sa-wind", wind, new Date("2026-12-05T00:00:00Z")).sourceStatus).toBe("degraded");
  });
});
