import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { runColombia } from "../../src/data/colombia.json";

const dir = mkdtempSync(join(tmpdir(), "colombia-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** A relay CSV of daily spill ending on `newest`. A null is a day with no row. */
function relayCsv(newest: string, gwh: (number | null)[]): string {
  const rows = gwh.flatMap((value, i) => {
    const day = new Date(Date.parse(newest) - (gwh.length - 1 - i) * 86_400_000).toISOString().slice(0, 10);
    return value === null ? [] : [`${day},${value.toFixed(4)},${day}T18:00:00Z,test`];
  });
  const path = join(dir, `${newest}-${rows.length}-${gwh.length}.csv`);
  writeFileSync(path, `date,gwh,fetched_at_utc,note\n${rows.join("\n")}\n`);
  return path;
}

const days = <T,>(n: number, value: T): T[] => Array(n).fill(value);
const run = (csvPath: string, now = new Date("2026-06-07T12:00:00Z")) =>
  runColombia({ probe: false, now, csvPath });

describe("colombia loader", () => {
  it("serves the spill of the last 30 days, not a share of the year", async () => {
    // 335 wet days at 40 GWh, then a month of 15 dry days and 15 days at 6 GWh.
    const data = await run(relayCsv("2026-06-05", [...days(335, 40), ...days(15, 0), ...days(15, 6)]));
    expect(data.totalTWh).toBeCloseTo(0.09, 10);
    expect(data.sourceNote).toContain("Measured spill of the 30 days to 2026-06-05: 90 GWh, or 3.0 GWh a day.");
    expect(data.lastUpdated).toBe("2026-06-05");
  });

  it("has a flat day, because XM publishes daily energy only", async () => {
    const data = await run(relayCsv("2026-06-05", days(30, 4.8)));
    expect(data.profile).toEqual(days(24, 4.8 / 24));
    expect(data.peakGW).toBe(4.8 / 24);
    expect((data.profile.reduce((a, b) => a + b, 0) * 30) / 1000).toBeCloseTo(data.totalTWh, 10);
    expect(data.latestProfile).toBeNull();
  });

  it("is T1b with a ±50% envelope", async () => {
    const data = await run(relayCsv("2026-06-05", days(30, 4.8)));
    expect(data.confidenceTier).toBe("T1b-live-domestic-anchored");
    expect(data.uncertaintyLowGW).toBeCloseTo(data.peakGW * 0.5, 10);
    expect(data.uncertaintyHighGW).toBeCloseTo(data.peakGW * 1.5, 10);
  });

  it("fills a short gap with the month's mean, and serves nothing from a long one", async () => {
    const data = await run(relayCsv("2026-06-05", [...days(12, 5), ...days(6, null), ...days(12, 5)]));
    expect(data.totalTWh).toBeCloseTo(0.15, 10);
    await expect(run(relayCsv("2026-06-05", [...days(400, 5), ...days(20, null), ...days(10, 5)]))).rejects.toThrow(
      "only 10 of the 30 days to 2026-06-05 are on record",
    );
  });

  it("says that a month without spill was measured", async () => {
    const dry = await run(relayCsv("2026-06-05", days(31, 0)));
    expect(dry.totalTWh).toBe(0);
    expect(dry.wasteStatus).toBe("measured-zero");
    expect((await run(relayCsv("2026-06-05", days(32, 1)))).wasteStatus).toBeUndefined();
  });

  it("reads the committed relay file", () => {
    // Only what stays true as the relay appends to it: its content must not fail a relay pull.
    const [header, first] = readFileSync("data/historical/colombia-vertimientos-daily.csv", "utf8").split("\n");
    expect(header).toMatch(/^date,gwh,/);
    expect(first).toMatch(/^\d{4}-\d{2}-\d{2},\d+(\.\d+)?,/);
  });
});

describe("colombia loader — live XM API", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** XM's answer to a /daily request: the listed days only, in kWh. No Items before `from`. */
  function stubXm(spill: Record<string, number | null>, from = "2020-01-01") {
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      const { StartDate, EndDate } = JSON.parse(String(init.body));
      if (StartDate < from) return new Response("{}", { status: 200 });
      const Items = Object.entries(spill)
        .filter(([date]) => date >= StartDate && date <= EndDate)
        .map(([Date, gwh]) => ({ Date, DailyEntities: gwh === null ? [] : [{ Id: "Sistema", Value: String(gwh * 1e6) }] }));
      return new Response(JSON.stringify({ Items }), { status: 200 });
    });
  }
  const now = new Date("2026-06-07T12:00:00Z");

  it("counts a day XM answered for and did not list as dry", async () => {
    // Four listed days in the 30 to 5 June, as fresh as the relay file, which holds the same month.
    stubXm({ "2026-05-10": 6, "2026-05-20": 3, "2026-06-04": 9, "2026-06-05": 12 });
    const csvPath = relayCsv("2026-06-05", days(30, 1));
    const data = await runColombia({ now, csvPath });
    expect(data.sourceNote).toContain("XM SinerGox API live");
    expect(data.lastUpdated).toBe("2026-06-05");
    expect(data.totalTWh).toBeCloseTo(0.03, 10);
    expect(data.wasteStatus).toBeUndefined();
  });

  it("leaves out a listed day that has no value", async () => {
    stubXm({ "2026-05-10": null, "2026-06-05": 29 });
    const data = await runColombia({ now, csvPath: relayCsv("2026-06-05", days(30, 1)) });
    expect(data.totalTWh).toBeCloseTo(0.03, 10);
  });

  it("does not count the days of an unanswered request as dry", async () => {
    // Only the newest request, from 8 May, is answered.
    stubXm({ "2026-05-08": 6, "2026-05-20": 6 }, "2026-05-08");
    await expect(runColombia({ now, csvPath: relayCsv("2026-05-20", days(30, 1)) })).rejects.toThrow(
      "only 13 of the 30 days to 2026-05-20 are on record",
    );
  });
});

describe("colombia loader — relay freshness self-stamp", () => {
  it("is degraded, dated by its newest day, when the CSV is stale", async () => {
    // Newest day 2026-05-02, 36 days before `now`; the threshold is 4 days.
    const data = await run(relayCsv("2026-05-02", days(30, 5)));
    expect(data.sourceStatus).toBe("degraded");
    expect(data.lastSuccessAt).toBe("2026-05-02T00:00:00.000Z");
  });

  it("leaves the status to withFallback when the CSV is fresh", async () => {
    // Newest day 2026-06-05, 2 days before `now`.
    expect((await run(relayCsv("2026-06-05", days(30, 5)))).sourceStatus).toBeUndefined();
  });
});
