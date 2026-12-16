import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildPhilippinesFromRtdCsv,
  buildPhilippinesFromRtdCsvs,
  fetchPhilippines,
  iemopFuel,
  isPhilippineNight,
  parseIemopLocalTimestamp,
  parseIemopRtdCsv,
} from "../../src/data/philippines.json";
import { resetFetchDeadlineForTests } from "../../src/lib/fetch";
import { DEFAULT_LOADER_DEADLINE_MS, softStopMs } from "../../src/lib/loader-deadline";

function rtdFixture(): string {
  const header =
    "RUN_TIME,MKT_TYPE,TIME_INTERVAL,REGION_NAME,RESOURCE_NAME,RESOURCE_TYPE,SCHED_MW,PRICE";
  const rows = [header];
  for (let h = 0; h < 24; h++) {
    const hour12 = h % 12 === 0 ? 12 : h % 12;
    const ampm = h < 12 ? "AM" : "PM";
    const ts = `9/19/2026 ${hour12}:00:00 ${ampm}`;
    const solarMw = Math.max(0, Math.cos(((h - 12) / 12) * Math.PI)) ** 1.8 * 800;
    const windMw = 30 + 10 * Math.sin((h / 24) * Math.PI * 2);
    rows.push(`x,RTD,${ts},CLUZ,01AGROSOL_G01,G,${solarMw.toFixed(2)},0`);
    rows.push(`x,RTD,${ts},CLUZ,01BALWIND_G01,G,${windMw.toFixed(2)},0`);
    rows.push(`x,RTD,${ts},CLUZ,01BTSOLEN_BAT,G,5,0`);
  }
  return rows.join("\n");
}

describe("philippines IEMOP RTD", () => {
  it("parses PH local 12-hour timestamps to UTC", () => {
    expect(parseIemopLocalTimestamp("9/19/2026 12:00:00 PM")).toBe("2026-09-19T04:00:00.000Z");
    expect(parseIemopLocalTimestamp("9/19/2026 12:00:00 AM")).toBe("2026-09-18T16:00:00.000Z");
  });

  it("classifies SOL/WIND and skips batteries", () => {
    expect(iemopFuel("01AGROSOL_G01")).toBe("solar");
    expect(iemopFuel("01BALWIND_G01")).toBe("wind");
    expect(iemopFuel("01BTSOLEN_BAT")).toBeNull();
  });

  it("emits unpublished waste and measured generation", () => {
    const data = buildPhilippinesFromRtdCsv(rtdFixture());
    const solar = data["philippines-solar"];
    const wind = data["philippines-wind"];
    expect(solar.wasteStatus).toBe("unpublished");
    expect(wind.wasteStatus).toBe("unpublished");
    expect(solar.profile.every((v) => v === 0)).toBe(true);
    expect(solar.totalTWh).toBe(0);
    expect(solar.generationTotalTWh).toBeGreaterThan(0);
    expect(wind.generationTotalTWh).toBeGreaterThan(0);
    expect(solar.confidenceTier).toBe("T3-modelled");
    const peakHour = solar.generationProfile!.indexOf(Math.max(...solar.generationProfile!));
    expect(peakHour).toBeGreaterThanOrEqual(3);
    expect(peakHour).toBeLessThanOrEqual(5);
  });

  it("sums plants at the same interval", () => {
    const { solar } = parseIemopRtdCsv(rtdFixture());
    expect(solar.length).toBe(24);
  });

  it("knows day from night in December and June", () => {
    // Manila sunset: 17:27 PHT on 15 Dec, 18:27 PHT on 21 Jun.
    expect(isPhilippineNight("2026-12-15T09:15:00.000Z")).toBe(false); // 17:15
    expect(isPhilippineNight("2026-12-15T10:00:00.000Z")).toBe(true); // 18:00
    expect(isPhilippineNight("2026-06-21T10:15:00.000Z")).toBe(false); // 18:15
    expect(isPhilippineNight("2026-06-21T11:00:00.000Z")).toBe(true); // 19:00
    expect(isPhilippineNight("2026-12-15T04:00:00.000Z")).toBe(false); // noon
    expect(isPhilippineNight("2026-12-15T16:00:00.000Z")).toBe(true); // midnight
  });

  it("counts a solar-plus-storage plant by day but not after dark, and leaves wind alone", () => {
    const csv = [
      "RUN_TIME,MKT_TYPE,TIME_INTERVAL,REGION_NAME,RESOURCE_NAME,RESOURCE_TYPE,SCHED_MW,LMP",
      "x,RTD,12/15/2026 12:00:00 PM,CLUZ,01TERRASOL_G01,G,600,0",
      "x,RTD,12/15/2026 8:00:00 PM,CLUZ,01TERRASOL_G01,G,650,0",
      "x,RTD,12/15/2026 8:00:00 PM,CLUZ,01BALWIND_G01,G,40,0",
    ].join("\n");
    const { solar, wind } = parseIemopRtdCsv(csv);
    expect(solar.map((p) => p.mw)).toEqual([600, 0]);
    expect(wind.map((p) => p.mw)).toEqual([40]);
  });

  it("ships a last-good snapshot that is IEMOP data, not this file's fixture", () => {
    const snapshot = JSON.parse(readFileSync("data/snapshots/last-good/philippines.json", "utf8"));
    const fixture = buildPhilippinesFromRtdCsv(rtdFixture());
    for (const id of ["philippines-solar", "philippines-wind"]) {
      expect(snapshot[id].generationProfile).not.toEqual(fixture[id].generationProfile);
    }
    // 12:00-20:59 UTC is 20:00-04:59 in Manila.
    expect(snapshot["philippines-solar"].generationProfile.slice(12, 21)).toEqual(Array(9).fill(0));
  });
});

const RTD_HEADER = "RUN_TIME,MKT_TYPE,TIME_INTERVAL,REGION_NAME,RESOURCE_NAME,RESOURCE_TYPE,SCHED_MW,LMP";

/** One hourly file as IEMOP publishes it: RTD_YYYYMMDDHH00 runs from HH-1:05 to HH:00 Manila time. */
function hourlyCsv(stamp: string, fuels = ["SOL", "WIND"]): string {
  const [y, mo, d, h] = [stamp.slice(0, 4), stamp.slice(4, 6), stamp.slice(6, 8), stamp.slice(8, 10)].map(Number);
  const rows = [RTD_HEADER];
  for (let min = 5; min <= 60; min += 5) {
    const t = new Date(Date.UTC(y, mo - 1, d, h - 1, min));
    const hour = t.getUTCHours();
    const ts =
      `${t.getUTCMonth() + 1}/${t.getUTCDate()}/${t.getUTCFullYear()} ` +
      `${hour % 12 || 12}:${String(t.getUTCMinutes()).padStart(2, "0")}:00 ${hour < 12 ? "AM" : "PM"}`;
    for (const fuel of fuels) rows.push(`x,RTD,${ts},CLUZ,01TEST${fuel}_G01,G,100,0`);
  }
  return rows.join("\n");
}

const hh = (h: number) => String(h).padStart(2, "0");
/** The 48 files a run on 2026-12-16 reads. */
const STAMPS = ["20261214", "20261215"].flatMap((ymd) =>
  Array.from({ length: 24 }, (_, h) => `${ymd}${hh(h)}00`),
);

describe("philippines hour coverage", () => {
  it("accepts a complete day, counting solar zeros after dark as present", () => {
    const data = buildPhilippinesFromRtdCsvs(STAMPS.slice(0, 24).map((s) => hourlyCsv(s)));
    expect(data["philippines-wind"].generationProfile).toEqual(Array(24).fill(0.1));
    const solar = data["philippines-solar"].generationProfile!;
    expect(solar[4]).toBeCloseTo(0.1); // noon in Manila
    expect(solar[16]).toBe(0); // midnight in Manila
  });

  it("accepts an hour missing on one day when the other day has it", () => {
    for (const gone of STAMPS) {
      const csvs = STAMPS.filter((s) => s !== gone).map((s) => hourlyCsv(s));
      const wind = buildPhilippinesFromRtdCsvs(csvs)["philippines-wind"];
      expect(wind.generationProfile, gone).toEqual(Array(24).fill(0.1));
    }
  });

  it("throws when a UTC hour is missing on both days", () => {
    // Files 10 and 11 hold 09:05 to 11:00 Manila: UTC hour 2 is empty, and UTC
    // hour 1 keeps only its 09:00 readings.
    const csvs = STAMPS.filter((s) => !/(10|11)00$/.test(s)).map((s) => hourlyCsv(s));
    expect(() => buildPhilippinesFromRtdCsvs(csvs)).toThrow("solar: under 30 min of intervals for UTC hour(s) 1, 2");
  });

  it("throws when one file is missing on both days, leaving only :00 readings", () => {
    for (let h = 0; h < 24; h++) {
      const csvs = STAMPS.filter((s) => !s.endsWith(`${hh(h)}00`)).map((s) => hourlyCsv(s));
      const utc = (h - 1 - 8 + 48) % 24;
      expect(() => buildPhilippinesFromRtdCsvs(csvs), `file ${h}`).toThrow(
        new RegExp(`solar: under 30 min of intervals for UTC hour\\(s\\) ${utc}$`),
      );
    }
  });

  it("throws when only one fuel is missing an hour, day or night", () => {
    const without = (gone: string, files: RegExp) =>
      STAMPS.map((s) => hourlyCsv(s, ["SOL", "WIND"].filter((f) => f !== gone || !files.test(s))));
    expect(() => buildPhilippinesFromRtdCsvs(without("WIND", /(10|11)00$/))).toThrow(
      "wind: under 30 min of intervals for UTC hour(s) 1, 2",
    );
    // 22:00 Manila: solar is zero then, but a missing hour is still missing.
    expect(() => buildPhilippinesFromRtdCsvs(without("SOL", /(22|23)00$/))).toThrow(
      "solar: under 30 min of intervals for UTC hour(s) 13, 14",
    );
  });
});

/** A ZIP local-file record holding `text` uncompressed. */
function storedZip(text: string): Uint8Array<ArrayBuffer> {
  const body = new TextEncoder().encode(text);
  const zip = new Uint8Array(30 + body.length);
  const view = new DataView(zip.buffer);
  view.setUint32(0, 0x04034b50, true);
  view.setUint32(18, body.length, true);
  zip.set(body, 30);
  return zip;
}

describe("philippines live fetch", () => {
  const calls = new Map<string, number>();
  function stubFetch(answer: (stamp: string, attempt: number, signal: AbortSignal) => Promise<Response>) {
    vi.stubGlobal("fetch", (url: string, init: RequestInit) => {
      const stamp = /RTD_(\d{12})\.zip$/.exec(url)![1];
      const attempt = (calls.get(stamp) ?? 0) + 1;
      calls.set(stamp, attempt);
      return answer(stamp, attempt, init.signal!);
    });
  }
  const ok = (stamp: string) => Promise.resolve(new Response(storedZip(hourlyCsv(stamp))));
  const reset = () => Promise.reject(new TypeError("fetch failed"));

  beforeEach(() => {
    calls.clear();
    resetFetchDeadlineForTests();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    vi.setSystemTime(new Date("2026-12-16T08:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("retries a reset connection once", async () => {
    stubFetch((stamp, attempt) => (attempt === 1 ? reset() : ok(stamp)));
    const run = fetchPhilippines();
    await vi.runAllTimersAsync();
    expect((await run)["philippines-wind"].generationProfile).toEqual(Array(24).fill(0.1));
    expect([...calls.keys()].sort()).toEqual(STAMPS);
    expect([...calls.values()]).toEqual(Array(48).fill(2));
  });

  it("rejects when the files for a UTC hour fail on both days", async () => {
    stubFetch((stamp) => (/(10|11)00$/.test(stamp) ? reset() : ok(stamp)));
    const run = expect(fetchPhilippines()).rejects.toThrow("under 30 min of intervals for UTC hour(s) 1, 2");
    await vi.runAllTimersAsync();
    await run;
  });

  it("gives up inside the loader deadline when every request hangs", async () => {
    stubFetch((_stamp, _attempt, signal) =>
      new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason))),
    );
    const started = Date.now();
    const run = expect(fetchPhilippines()).rejects.toThrow("only 0 hourly ZIPs");
    await vi.runAllTimersAsync();
    await run;
    expect([...calls.values()]).toEqual(Array(48).fill(2));
    expect(Date.now() - started).toBeLessThan(softStopMs(DEFAULT_LOADER_DEADLINE_MS));
  });
});
