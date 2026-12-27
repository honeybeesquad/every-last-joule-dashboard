import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  decodeAreaCsv,
  jstToIsoUtc,
  parseAreaCsv,
  buildAreaRegion,
  fetchAreaWindow,
  windowedPoints,
  isNotFoundError,
  extractZipMember,
  jstDay,
  newestHalfHour,
  type AreaParsed,
  type AreaPoint,
  type JapanAreaConfig,
} from "../src/lib/japan-area-csv.js";
import { halfHours } from "./lib/japan-half-hours.js";

const fixture = (name: string) =>
  readFileSync(join(__dirname, "fixtures", name), "utf8");
const fixtureBytes = (name: string) => new Uint8Array(readFileSync(join(__dirname, "fixtures", name)));

describe("jstToIsoUtc", () => {
  it("converts slash JST date+time to UTC (−9h)", () => {
    expect(jstToIsoUtc("2026/5/1", "12:00", "slash")).toBe("2026-05-01T03:00:00.000Z");
  });
  it("converts yyyymmdd JST date+time to UTC (−9h)", () => {
    expect(jstToIsoUtc("20260501", "12:00", "yyyymmdd")).toBe("2026-05-01T03:00:00.000Z");
  });
  it("rolls back across midnight (03:00 JST → prior-day 18:00 UTC)", () => {
    expect(jstToIsoUtc("2026/5/2", "3:00", "slash")).toBe("2026-05-01T18:00:00.000Z");
  });
  it("returns undefined on malformed input", () => {
    expect(jstToIsoUtc("not-a-date", "12:00", "slash")).toBeUndefined();
  });
});

describe("parseAreaCsv", () => {
  it("resolves curtailment columns by name in the 22-col layout", () => {
    const r = parseAreaCsv(fixture("japan-area-22col.csv"), { dateFormat: "slash" });
    expect(r.sampleCount).toBe(2);
    expect(r.solarCurtMwSum).toBe(300); // 100 + 200
    expect(r.windCurtMwSum).toBe(10); // 10 + 0
    expect(r.points[0]).toEqual({
      utcTimestamp: "2026-05-01T03:00:00.000Z",
      mw: 110, // 100 solar + 10 wind
      intervalHours: 0.5,
      solarMw: 100,
      windMw: 10,
      // 太陽光発電実績 / 風力発電実績 — measured generation published on the
      // same row as the 出力制御量 curtailment columns, one index earlier.
      solarGenMw: 5000,
      windGenMw: 400,
    });
  });

  it("resolves curtailment columns by name in the 20-col layout", () => {
    const r = parseAreaCsv(fixture("japan-area-20col.csv"), { dateFormat: "slash" });
    expect(r.sampleCount).toBe(2);
    expect(r.solarCurtMwSum).toBe(2000); // 1200 + 800
    expect(r.windCurtMwSum).toBe(30); // 30 + 0
    expect(r.points[1].mw).toBe(800); // 800 solar + 0 wind
  });

  it("handles quoted fields + yyyymmdd dates (Kyushu layout)", () => {
    const r = parseAreaCsv(fixture("japan-area-quoted-yyyymmdd.csv"), { dateFormat: "yyyymmdd" });
    expect(r.sampleCount).toBe(2);
    expect(r.solarCurtMwSum).toBe(1600); // 900 + 700
    expect(r.windCurtMwSum).toBe(40); // 40 + 0
    expect(r.points[0].utcTimestamp).toBe("2026-05-01T03:00:00.000Z");
  });

  it("leaves out the rows that the area has not filled in", () => {
    // Hokkaido's file on 26 December 2026: numbers to the 20th, then rows with empty cells to the 31st.
    const csv = [
      "DATE,TIME,エリア需要,太陽光発電実績,太陽光出力制御量,風力発電実績,風力出力制御量",
      "2026/12/20,23:00,4138,0,0,612,0",
      "2026/12/20,23:30,4054,0,0,598,25",
      "2026/12/21,0:00,,,,,",
      "2026/12/21,0:30,0,0,0,0,0",
    ].join("\n");
    const r = parseAreaCsv(csv, { dateFormat: "slash" });
    expect(r.points.map((p) => p.utcTimestamp)).toEqual(["2026-12-20T14:00:00.000Z", "2026-12-20T14:30:00.000Z"]);
    expect(r.points[0].mw).toBe(0); // a half hour without a loss is one, because the area had demand
  });

  it("returns empty when the curtailment header is absent (demand-only / 404-HTML)", () => {
    expect(parseAreaCsv("<html>404</html>", { dateFormat: "slash" }).points).toHaveLength(0);
    expect(parseAreaCsv("DATE,TIME,エリア需要\n2026/5/1,12:00,9000", { dateFormat: "slash" }).points).toHaveLength(0);
  });
});

describe("decodeAreaCsv", () => {
  it("decodes UTF-8 bytes that contain the curtailment header", () => {
    const bytes = new TextEncoder().encode("DATE,TIME,太陽光出力制御量\n2026/5/1,12:00,5");
    expect(decodeAreaCsv(bytes)).toContain("太陽光出力制御量");
  });
});

describe("jstDay", () => {
  it("gives the Japanese day, which starts at 15:00 UTC", () => {
    expect(jstDay(Date.parse("2026-12-31T14:59:00Z"))).toBe("20261231");
    expect(jstDay(Date.parse("2026-12-31T15:00:00Z"))).toBe("20270101");
  });
});

describe("windowedPoints", () => {
  const NOW = new Date("2026-06-17T12:00:00.000Z");

  it("takes the 30 days up to the newest half hour, not up to now", () => {
    const w = windowedPoints(halfHours("2026-04-01T00:00:00Z", "2026-06-10T00:00:00Z"), NOW, "japan-test");
    expect(w).toHaveLength(30 * 48);
    expect(w[0].utcTimestamp).toBe("2026-05-11T00:00:00.000Z");
    expect(w.at(-1)!.utcTimestamp).toBe("2026-06-09T23:30:00.000Z");
  });

  it("drops rows later than now, whatever they hold", () => {
    const w = windowedPoints(halfHours("2026-05-01T00:00:00Z", "2026-07-01T00:00:00Z"), NOW, "japan-test");
    expect(w.at(-1)!.utcTimestamp).toBe(NOW.toISOString());
  });

  it("refuses a window with too many half hours missing", () => {
    const points = halfHours("2026-05-20T00:00:00Z", "2026-06-17T00:00:00Z");
    expect(windowedPoints(points, NOW, "japan-test")).toHaveLength(28 * 48);
    expect(() => windowedPoints(points.slice(48), NOW, "japan-test")).toThrow(/japan-test: 648 hours of data/);
    expect(() => windowedPoints([], NOW, "japan-test")).toThrow(/japan-test/);
  });

  it("refuses a window that ends before the last-good copy", () => {
    const points = halfHours("2026-05-01T00:00:00Z", "2026-06-10T00:00:00Z");
    expect(() => windowedPoints(points, NOW, "japan-test", "2026-06-10T00:00:00.000Z")).toThrow(/up to 2026-06-09T23:30:00.000Z only/);
    expect(windowedPoints(points, NOW, "japan-test", "2026-06-09T23:30:00.000Z")).toHaveLength(30 * 48);
  });
});

describe("newestHalfHour", () => {
  const lastUpdated = "2026-12-31T14:30:00.000Z";

  it("is the newest half hour of the last-good copy", () => {
    expect(newestHalfHour({ wasteStatus: "measured-zero", lastUpdated })).toBe(lastUpdated);
  });

  it("is unknown without a copy, and for one from when empty rows counted", () => {
    expect(newestHalfHour(undefined)).toBeUndefined();
    expect(newestHalfHour({ lastUpdated })).toBeUndefined();
  });
});

describe("fetchAreaWindow", () => {
  const CFG = { regionId: "japan-test" } as JapanAreaConfig;
  /** An area whose files hold the half hours before `end`, with a file for each of `months`. */
  const area = (months: string[], end: string) => {
    const asked: string[] = [];
    const all = halfHours("2026-01-01T00:00:00Z", end);
    const fetchMonth = async (_cfg: JapanAreaConfig, yyyymm: string): Promise<AreaParsed> => {
      asked.push(yyyymm);
      if (!months.includes(yyyymm)) throw new Error(`HTTP 404 for https://example.test/eria_jukyu_${yyyymm}.csv`);
      const points = all.filter((p) => jstDay(Date.parse(p.utcTimestamp)).startsWith(yyyymm));
      return { points, solarCurtMwSum: 0, windCurtMwSum: 0, sampleCount: points.length };
    };
    return { asked, fetchMonth };
  };

  it("reads the current month and the one before", async () => {
    const { asked, fetchMonth } = area(["202611", "202612"], "2026-12-20T15:00:00Z");
    const w = await fetchAreaWindow(CFG, new Date("2026-12-26T13:00:00Z"), undefined, fetchMonth);
    expect(asked).toEqual(["202612", "202611"]);
    expect(w).toHaveLength(30 * 48);
    expect(w.at(-1)!.utcTimestamp).toBe("2026-12-20T14:30:00.000Z");
  });

  it("reads one file when it holds the whole window", async () => {
    const { asked, fetchMonth } = area(["202612"], "2026-12-31T14:30:00Z");
    expect(await fetchAreaWindow(CFG, new Date("2026-12-31T14:40:00Z"), undefined, fetchMonth)).toHaveLength(30 * 48);
    expect(asked).toEqual(["202612"]);
  });

  it("does without the file of a new month, and goes one month further back", async () => {
    // Hokkaido has no file for a month until its first weekly update.
    const { asked, fetchMonth } = area(["202609", "202610"], "2026-10-25T15:00:00Z");
    const lastGood = "2026-10-25T14:30:00.000Z";
    const w = await fetchAreaWindow(CFG, new Date("2026-11-01T06:00:00Z"), lastGood, fetchMonth);
    expect(asked).toEqual(["202611", "202610", "202609"]);
    expect(w).toHaveLength(30 * 48);
    expect(w.at(-1)!.utcTimestamp).toBe(lastGood);
  });

  it("does not go back to the month before when the last-good copy has half hours of this month", async () => {
    const { fetchMonth } = area(["202611", "202610"], "2026-12-20T15:00:00Z");
    const now = new Date("2026-12-26T13:00:00Z");
    // The file is out of reach, or the server sends a page without a half hour in its place.
    const page = async (cfg: JapanAreaConfig, yyyymm: string) =>
      yyyymm === "202612" ? parseAreaCsv("<html>maintenance</html>", { dateFormat: "slash" }) : fetchMonth(cfg, yyyymm);
    for (const fetchFile of [fetchMonth, page]) {
      await expect(fetchAreaWindow(CFG, now, "2026-12-20T14:30:00.000Z", fetchFile)).rejects.toThrow(/up to 2026-11-30T14:30:00.000Z only/);
      await expect(fetchAreaWindow(CFG, now, "2026-11-30T14:30:00.000Z", fetchFile)).resolves.toHaveLength(30 * 48);
    }
  });

  it("does without the end of January on 1 March, when the files of two months hold 28 days", async () => {
    const all = halfHours("2027-02-01T00:00:00+09:00", "2027-03-01T12:00:00+09:00");
    const fetchMonth = async (_cfg: JapanAreaConfig, yyyymm: string): Promise<AreaParsed> => {
      if (yyyymm === "202701") throw new Error("HTTP 404 for https://example.test/eria_jukyu_202701.csv");
      const points = all.filter((p) => jstDay(Date.parse(p.utcTimestamp)).startsWith(yyyymm));
      return { points, solarCurtMwSum: 0, windCurtMwSum: 0, sampleCount: points.length };
    };
    expect(await fetchAreaWindow(CFG, new Date("2027-03-01T13:00:00+09:00"), undefined, fetchMonth)).toHaveLength(28.5 * 48);
  });

  it("throws when the month before is missing, also when the current one could fill most of the window", async () => {
    const { fetchMonth } = area(["202610", "202612"], "2026-12-29T03:00:00Z");
    await expect(fetchAreaWindow(CFG, new Date("2026-12-29T03:00:00Z"), undefined, fetchMonth)).rejects.toThrow(/no half hours for 202611/);
  });

  it("throws when any file fails to load, and does not serve an older or shorter window", async () => {
    const { fetchMonth } = area(["202610", "202611", "202612"], "2026-12-29T03:00:00Z");
    const window = (now: string, failing: string) =>
      fetchAreaWindow(CFG, new Date(now), undefined, async (cfg, yyyymm) => {
        if (yyyymm === failing) throw new Error("timeout after 30000ms");
        return fetchMonth(cfg, yyyymm);
      });
    await expect(window("2026-12-29T03:00:00Z", "202612")).rejects.toThrow(/timeout/);
    await expect(window("2026-12-29T03:00:00Z", "202611")).rejects.toThrow(/timeout/); // December alone has 28.5 days
    await expect(window("2027-01-02T13:00:00Z", "202612")).rejects.toThrow(/timeout/); // January has no file yet
  });
});

describe("buildAreaRegion", () => {
  const now = new Date("2026-06-17T12:00:00Z");
  const points = halfHours("2026-05-18T00:00:00Z", "2026-06-17T00:00:00Z", { solarMw: 300, windMw: 100, solarGenMw: 900, windGenMw: 0 });
  const sourceNote = "note";

  it("sums both fuels, with the split and the output of each", () => {
    const rd = buildAreaRegion(points, { regionId: "japan-test", sourceNote }, { now });
    expect(rd.fuelShare).toEqual({ solar: 0.75, wind: 0.25 });
    expect(rd.totalTWh).toBeCloseTo((400 * 720) / 1e6, 12);
    expect(rd.generationTotalTWh).toBeCloseTo((900 * 720) / 1e6, 12);
    expect(rd).toMatchObject({ regionId: "japan-test", sourceNote, sourceStatus: "live", wasteStatus: "measured", generationBasis: "measured-independent" });
    expect(rd.confidenceTier).toBeUndefined(); // left for withFallback to stamp
  });

  it("builds one fuel alone", () => {
    const rd = buildAreaRegion(points, { regionId: "japan-test-solar", sourceNote, fuels: ["solar"] }, { now });
    expect(rd.fuelShare).toEqual({ solar: 1 });
    expect(rd.totalTWh).toBeCloseTo((300 * 720) / 1e6, 12);
  });

  it("calls a window without a loss a measured zero", () => {
    const quiet = halfHours("2026-05-18T00:00:00Z", "2026-06-17T00:00:00Z", { windGenMw: 50 });
    const rd = buildAreaRegion(quiet, { regionId: "japan-test-wind", sourceNote, fuels: ["wind"] }, { now });
    expect(rd).toMatchObject({ totalTWh: 0, wasteStatus: "measured-zero", fuelShare: { wind: 1 } });
  });

  it("is degraded once the newest half hour is older than the area's usual delay", () => {
    const later = new Date("2026-06-23T12:00:00Z");
    const status = (staleAfterDays?: number) =>
      buildAreaRegion(points, { regionId: "japan-test", sourceNote }, { now: later, staleAfterDays }).sourceStatus;
    expect(status()).toBe("degraded");
    expect(status(10)).toBe("live"); // Hokkaido
  });
});

describe("isNotFoundError", () => {
  it("recognises the fetchHttp1Bytes 404 error shape", () => {
    expect(isNotFoundError(new Error("HTTP 404 for https://example.test/foo.csv"))).toBe(true);
  });

  it("rejects other statuses and error types", () => {
    expect(isNotFoundError(new Error("HTTP 500 for https://example.test/foo.csv"))).toBe(false);
    expect(isNotFoundError(new Error("timeout after 30000ms for https://example.test/foo.csv"))).toBe(false);
    expect(isNotFoundError("HTTP 404 for x")).toBe(false); // not an Error instance
  });
});

// Regression coverage for the Chubu 2026-08 outage: the portal now rolls the
// previous month's standalone CSV into a yearly ZIP archive sooner than the
// loader's 30-day window needs it, so a 404 on the standalone file must fall
// back to extracting the same-named member from `eria_jukyu_{year}.zip`.
describe("extractZipMember", () => {
  const archive = () => fixtureBytes("japan-area-yearly-archive.zip");

  it("extracts a named member's raw bytes from a ZIP archive", () => {
    const bytes = extractZipMember(archive(), "eria_jukyu_202607_04.csv");
    expect(bytes).toBeDefined();
    const decoded = decodeAreaCsv(bytes!);
    expect(decoded).toContain("太陽光出力制御量");
    // The member round-trips through the same parser the standalone-CSV path uses.
    const parsed = parseAreaCsv(decoded, { dateFormat: "slash" });
    expect(parsed.sampleCount).toBe(2);
    expect(parsed.solarCurtMwSum).toBe(300);
  });

  it("returns undefined for a member the archive doesn't contain", () => {
    expect(extractZipMember(archive(), "eria_jukyu_202601_04.csv")).toBeUndefined();
  });
});
