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

  it("does not call a dry month measured on the relay's word alone", async () => {
    // The relay stores a feed that died as dry too.
    const dry = await run(relayCsv("2026-06-05", days(31, 0)));
    expect(dry.totalTWh).toBe(0);
    expect(dry.sourceStatus).toBe("degraded");
    expect(dry.wasteStatus).toBeUndefined();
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

  /** XM's /daily answers in kWh: spill only for the days that had some, inflow for every day up to `published`. */
  function stubXm(spill: Record<string, number | null>, published = "2026-06-05") {
    const inflow = Object.fromEntries(
      days(200, 180).map((gwh, i) => [new Date(Date.parse(published) - i * 86_400_000).toISOString().slice(0, 10), gwh]),
    );
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      const { MetricId, StartDate, EndDate, Entity } = JSON.parse(String(init.body));
      const Items = Object.entries({ VertEner: spill, AporEner: inflow }[MetricId as "VertEner" | "AporEner"])
        .filter(([date]) => date >= StartDate && date <= EndDate)
        .map(([Date, gwh]) => ({ Date, DailyEntities: gwh === null ? [] : [{ Id: Entity, Value: String(gwh * 1e6) }] }));
      return new Response(JSON.stringify({ Items }), { status: 200 });
    });
  }
  const now = new Date("2026-06-07T12:00:00Z");

  it("counts a day with inflow and no spill as dry once it is three days old", async () => {
    // XM has published the inflow up to 6 June. The spill of 5 and 6 June may still come.
    stubXm({ "2026-05-10": 6, "2026-06-03": 9 }, "2026-06-06");
    const data = await runColombia({ now, csvPath: relayCsv("2026-06-06", days(40, 0)) });
    expect(data.lastUpdated).toBe("2026-06-04");
    expect(data.totalTWh).toBeCloseTo(0.015, 10);
    expect(data.sourceNote).toContain("read live. Measured spill of the 30 days to 2026-06-04: 15 GWh");
    expect(data.sourceNote).toContain("The last day with spill was 2026-06-03.");
    expect(data.sourceStatus).toBeUndefined();
    expect(data.wasteStatus).toBeUndefined();
  });

  it("takes new spill at once, and leaves the day before it out while it is not known", async () => {
    stubXm({ "2026-06-06": 29 }, "2026-06-06");
    const data = await runColombia({ now, csvPath: relayCsv("2026-06-06", days(40, 0)) });
    expect(data.lastUpdated).toBe("2026-06-06");
    expect(data.totalTWh).toBeCloseTo(0.03, 10); // 29 GWh over the 29 days known
  });

  it("leaves out a day listed without a value", async () => {
    stubXm({ "2026-05-10": null, "2026-06-05": 29 });
    const data = await runColombia({ now, csvPath: relayCsv("2026-06-05", days(40, 0)) });
    expect(data.totalTWh).toBeCloseTo(0.03, 10);
  });

  describe("a month without spill", () => {
    it("is a measured zero while XM still lists the last wet day", async () => {
      stubXm({ "2026-05-01": 12 });
      const data = await runColombia({ now, csvPath: relayCsv("2026-06-05", [12, ...days(35, 0)]) });
      expect(data.totalTWh).toBe(0);
      expect(data.wasteStatus).toBe("measured-zero");
      expect(data.sourceStatus).toBeUndefined();
      expect(data.sourceNote).toContain("The last day with spill was 2026-05-01.");
    });

    it.each([
      ["XM lists no spill at all any more", {}, 35],
      ["it goes on for longer than any dry spell since mid-2020", { "2026-04-20": 12 }, 46],
    ])("is degraded, not measured, when %s", async (_why, spill, dryDays) => {
      stubXm(spill);
      const data = await runColombia({ now, csvPath: relayCsv("2026-06-05", [12, ...days(dryDays, 0)]) });
      expect(data.totalTWh).toBe(0);
      expect(data.sourceStatus).toBe("degraded");
      expect(data.wasteStatus).toBeUndefined();
      expect(data.sourceNote).toContain("from the relay's daily copy");
    });

    it("is degraded, not measured, once XM has stopped publishing", async () => {
      stubXm({ "2026-04-27": 12 }, "2026-05-28");
      const data = await runColombia({ now, csvPath: relayCsv("2026-06-05", days(40, 0)) });
      expect(data.totalTWh).toBe(0);
      expect(data.sourceStatus).toBe("degraded");
      expect(data.wasteStatus).toBeUndefined();
      expect(data.sourceNote).toContain("read live. Measured spill of the 30 days to 2026-05-28");
    });
  });

  it("is degraded when XM stops publishing, though the relay goes on storing dry days", async () => {
    stubXm({ "2026-05-20": 30 }, "2026-05-28");
    const data = await runColombia({ now, csvPath: relayCsv("2026-06-06", days(40, 0)) });
    expect(data.lastUpdated).toBe("2026-05-28");
    expect(data.totalTWh).toBeCloseTo(0.03, 10);
    expect(data.sourceStatus).toBe("degraded");
  });

  it("serves the relay's copy, as cached, when XM does not answer", async () => {
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 200 }));
    const data = await runColombia({ now, csvPath: relayCsv("2026-06-05", days(30, 1)) });
    expect(data.totalTWh).toBeCloseTo(0.03, 10);
    expect(data.sourceNote).toContain("from the relay's daily copy");
    expect(data.sourceStatus).toBe("cached");
  });

  it.each([
    ["the whole answer is old", { "2026-05-10": 30 }, "2026-05-15"],
    ["the inflow is current and the spill is old", { "2026-05-10": 30 }, "2026-06-05"],
    ["one day is gone", Object.fromEntries(days(28, 1).map((gwh, i) => [`2026-05-${String(i + 1).padStart(2, "0")}`, gwh])), "2026-06-05"],
  ])("serves the relay's copy when XM leaves out spill the relay has read: %s", async (_why, spill, published) => {
    stubXm(spill, published);
    const data = await runColombia({ now, csvPath: relayCsv("2026-06-05", days(30, 1)) });
    expect(data.lastUpdated).toBe("2026-06-05");
    expect(data.totalTWh).toBeCloseTo(0.03, 10);
    expect(data.sourceNote).toContain("from the relay's daily copy");
    expect(data.sourceStatus).toBe("cached");
  });
});

describe("colombia loader — relay freshness self-stamp", () => {
  it("is degraded, dated by its newest day, when the CSV is stale", async () => {
    // Newest day 2026-05-02, 36 days before `now`; the threshold is 4 days.
    const data = await run(relayCsv("2026-05-02", days(30, 5)));
    expect(data.sourceStatus).toBe("degraded");
    expect(data.lastSuccessAt).toBe("2026-05-02T00:00:00.000Z");
  });

  it("is cached, not live, when the CSV is fresh", async () => {
    // Newest day 2026-06-05, 2 days before `now`.
    expect((await run(relayCsv("2026-06-05", days(30, 5)))).sourceStatus).toBe("cached");
  });
});
