import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { fetchTohokuWindow, isDnsFailure } from "../../src/data/japan-tohoku.json";
import { decodeAreaCsv, jstDay, parseAreaCsv, type AreaParsed } from "../../src/lib/japan-area-csv";
import { halfHours } from "../lib/japan-half-hours";

const __dirname = dirname(fileURLToPath(import.meta.url));
// One day's file as Tohoku serves it (Shift-JIS), 30 April 2026.
const fixture = decodeAreaCsv(readFileSync(join(__dirname, "../fixtures/japan-tohoku-sample.csv")));

describe("a daily file of Tohoku in the shared reader", () => {
  const { points, solarCurtMwSum, windCurtMwSum } = parseAreaCsv(fixture, { dateFormat: "slash" });

  it("has 48 half hours, from Japanese midnight", () => {
    expect(points).toHaveLength(48);
    expect(points[0].utcTimestamp).toBe("2026-04-29T15:00:00.000Z");
    expect(points.every((p) => p.intervalHours === 0.5)).toBe(true);
  });

  it("splits the loss by fuel: solar on that day, and no wind", () => {
    expect(solarCurtMwSum).toBeGreaterThan(0);
    expect(windCurtMwSum).toBe(0);
    for (const p of points) {
      expect(p.solarMw).toBeGreaterThanOrEqual(0);
      expect(p.mw).toBe(p.solarMw + p.windMw);
    }
  });

  it("has the most loss around noon, UTC 02:00 to 05:00", () => {
    const peak = points.reduce((a, b) => (a.mw > b.mw ? a : b));
    const hour = new Date(peak.utcTimestamp).getUTCHours();
    expect(hour).toBeGreaterThanOrEqual(1);
    expect(hour).toBeLessThanOrEqual(6);
  });
});

describe("fetchTohokuWindow", () => {
  const NOW = new Date("2026-12-26T13:30:00Z");
  const all = halfHours("2026-11-01T00:00:00Z", "2026-12-26T13:00:00Z", { windMw: 1 });
  const parsed = (points: typeof all): AreaParsed => ({ points, solarCurtMwSum: 0, windCurtMwSum: 0, sampleCount: points.length });
  const notFound = (name: string) => new Error(`HTTP 404 for https://example.test/${name}.csv`);
  /** The daily files from `first` on. */
  const daysFrom = (first: string) => async (day: string) => {
    if (day < first) throw notFound(day);
    return parsed(all.filter((p) => jstDay(Date.parse(p.utcTimestamp)) === day));
  };

  it("takes the days whose own file has gone from their month's file", async () => {
    // Tohoku posted November as one file about 25 December and took its daily files away.
    const asked: string[] = [];
    const w = await fetchTohokuWindow(NOW, undefined, daysFrom("20261201"), async (month) => {
      asked.push(month);
      return parsed(all.filter((p) => jstDay(Date.parse(p.utcTimestamp)).startsWith(month)));
    });
    expect(asked).toEqual(["202611"]);
    expect(w).toHaveLength(30 * 48);
    expect(new Set(w.map((p) => p.utcTimestamp)).size).toBe(30 * 48);
    expect(w.at(-1)!.utcTimestamp).toBe("2026-12-26T12:30:00.000Z");
  });

  it.each([
    ["is empty", 0],
    ["stops at noon", 24],
  ])("asks the month's file too when the file of a past day %s", async (_case, halfHoursThere) => {
    const daily = daysFrom("20261101");
    const short = async (day: string) => (day === "20261203" ? parsed((await daily(day)).points.slice(0, halfHoursThere)) : daily(day));
    const december = async () => parsed(all.filter((p) => jstDay(Date.parse(p.utcTimestamp)).startsWith("202612")));
    const w = await fetchTohokuWindow(NOW, undefined, short, december);
    expect(w).toHaveLength(30 * 48);
    expect(new Set(w.map((p) => p.utcTimestamp)).size).toBe(30 * 48);

    // Without that file the day keeps the half hours it has.
    const noMonth = async (month: string) => { throw notFound(month); };
    expect(await fetchTohokuWindow(NOW, undefined, short, noMonth)).toHaveLength(29 * 48 + halfHoursThere);
  });

  it("does not ask the month's file for the half hours of today that are still to come", async () => {
    const asked: string[] = [];
    await fetchTohokuWindow(NOW, undefined, daysFrom("20261101"), async (month) => { asked.push(month); return parsed([]); });
    expect(asked).toEqual([]);
  });

  it("does without a day or two, but not without five", async () => {
    const noMonth = async (month: string) => { throw notFound(month); };
    await expect(fetchTohokuWindow(NOW, undefined, daysFrom("20261128"), noMonth)).resolves.not.toHaveLength(30 * 48);
    await expect(fetchTohokuWindow(NOW, undefined, daysFrom("20261201"), noMonth)).rejects.toThrow(/japan-tohoku: 6\d\d hours of data/);
  });

  it("throws when a file fails to load, and does not serve a shorter window", async () => {
    const timeout = async (): Promise<AreaParsed> => { throw new Error("timeout after 30000ms"); };
    const daily = daysFrom("20261128");
    const noMonth = async (month: string) => { throw notFound(month); };
    await expect(fetchTohokuWindow(NOW, undefined, (day) => (day === "20261203" ? timeout() : daily(day)), noMonth)).rejects.toThrow(/timeout/);
    await expect(fetchTohokuWindow(NOW, undefined, daily, timeout)).rejects.toThrow(/timeout/);
  });

  it("throws when today's file has lost the half hours that the last-good copy has", async () => {
    const daily = daysFrom("20261126");
    const emptyToday = (day: string) => (day === "20261226" ? Promise.resolve(parsed([])) : daily(day));
    const noMonth = async (month: string) => { throw notFound(month); };
    await expect(fetchTohokuWindow(NOW, "2026-12-26T09:30:00.000Z", emptyToday, noMonth)).rejects.toThrow(/last-good copy has them up to 2026-12-26T09:30/);
    await expect(fetchTohokuWindow(NOW, "2026-12-25T14:30:00.000Z", emptyToday, noMonth)).resolves.toHaveLength(30 * 48);
  });

  it("stops at the first day when the host does not resolve", async () => {
    let asked = 0;
    const gone = async () => { asked += 1; throw Object.assign(new Error("getaddrinfo ENOTFOUND x"), { code: "ENOTFOUND" }); };
    await expect(fetchTohokuWindow(NOW, undefined, gone)).rejects.toThrow(/does not resolve/);
    expect(asked).toBe(1);
  });
});

describe("isDnsFailure", () => {
  it("recognises the getaddrinfo failure from the 2026-11-21 build, however it is wrapped", () => {
    expect(isDnsFailure(new Error("getaddrinfo ENOTFOUND setsuden.nw.tohoku-epco.co.jp"))).toBe(true);
    expect(isDnsFailure(Object.assign(new Error(""), { code: "ENOTFOUND" }))).toBe(true);
    expect(isDnsFailure(Object.assign(new TypeError("fetch failed"), { cause: Object.assign(new Error(""), { code: "ENOTFOUND" }) }))).toBe(true);
  });

  it("leaves timeouts, resets and HTTP errors to the per-day retry", () => {
    expect(isDnsFailure(new Error("HTTP 404 for https://example.test/x.csv"))).toBe(false);
    expect(isDnsFailure(Object.assign(new TypeError("fetch failed"), { cause: new Error("read ECONNRESET") }))).toBe(false);
    expect(isDnsFailure(new DOMException("This operation was aborted", "AbortError"))).toBe(false);
    // A resolver's temporary failure gets the normal retry.
    expect(isDnsFailure(Object.assign(new Error("getaddrinfo EAI_AGAIN x"), { code: "EAI_AGAIN" }))).toBe(false);
    // Text that only mentions the code somewhere is not a getaddrinfo failure.
    expect(isDnsFailure(new Error("HTTP 502: upstream said ENOTFOUND"))).toBe(false);
  });
});
