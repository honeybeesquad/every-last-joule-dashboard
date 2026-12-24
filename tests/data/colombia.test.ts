import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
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
    expect(data.sourceNote).toContain("The last 12 months averaged 37.0 GWh a day.");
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
