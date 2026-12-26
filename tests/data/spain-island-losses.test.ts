import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BOT_WALL_RETRIES,
  CANARY_SHARE,
  ISLAND_SYSTEMS,
  MIN_WINDOW_DAYS,
  NODE_COUNT_URL,
  REDATA_SOLAR_PV_ID,
  REDATA_TOTAL_ID,
  REDATA_WIND_ID,
  STALE_COUNT_DAYS,
  buildSpainIslandLosses,
  dailyMWh,
  lastSettledDay,
  loadSpainIslandLosses,
  parseBalearicCount,
  redataUrl,
  selectWindow,
  throughBotWall,
  type RedataResponse,
} from "../../src/data/spain-island-losses.json";
import { pdfToText } from "../../src/lib/pdf-text.js";

vi.mock("../../src/lib/pdf-text.js", () => ({ pdfToText: vi.fn() }));

const NOW = new Date("2026-11-18T10:30:00Z");
/** REE's count for October 2026. */
const COUNT = { month: "2026-10", lostMWh: 3_877.44 };
/** The Balearics and Tenerife in REE's document for November 2026, as `pdfToText` gives them. */
const NOVEMBER = readFileSync("tests/fixtures/ree-island-nodes-2026-11.txt", "utf8");

/** Days ending on `lastDay`, oldest first, stamped the way REData stamps them. */
function days(lastDay: string, n: number): string[] {
  const end = Date.parse(`${lastDay}T00:00:00Z`);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(end - (n - 1 - i) * 86_400_000).toISOString().slice(0, 10);
    return `${d}T00:00:00.000+01:00`;
  });
}

function series(id: string, type: string, stamps: string[], mwh: number) {
  return { id, type, attributes: { values: stamps.map((datetime) => ({ value: mwh, datetime })) } };
}

/**
 * A REData body shaped like the live one: every series runs through the fetch
 * date, including the day in progress.
 */
function body(opts: { wind?: number; solar: number; n?: number } = { solar: 1000 }): RedataResponse {
  const stamps = days("2026-11-18", opts.n ?? 41);
  const included = [
    series(REDATA_SOLAR_PV_ID, "Solar photovoltaic", stamps, opts.solar),
    series(REDATA_TOTAL_ID, "Total generation", stamps, 25_000),
  ];
  if (opts.wind != null) included.unshift(series(REDATA_WIND_ID, "Wind", stamps, opts.wind));
  return { included };
}

const bodies = () => ({
  canarias: body({ wind: 2000, solar: 1000 }),
  baleares: body({ solar: 1300 }),
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the output of Spain's islands", () => {
  it("requests day resolution for each electric system", () => {
    const urls = ISLAND_SYSTEMS.map((s) => redataUrl(s, NOW));
    expect(urls[0]).toContain("time_trunc=day");
    expect(urls[0]).toContain("geo_limit=canarias");
    expect(urls[0]).toContain("geo_ids=8742");
    expect(urls[1]).toContain("geo_limit=baleares");
    expect(urls[1]).toContain("geo_ids=8743");
    expect(urls[0]).toContain("end_date=2026-11-18T23%3A59");
  });

  it("keys daily values by REE's local date and drops bad values", () => {
    const b: RedataResponse = {
      included: [
        {
          id: REDATA_WIND_ID,
          attributes: {
            values: [
              { value: 10, datetime: "2026-10-25T00:00:00.000+02:00" },
              { value: 20, datetime: "2026-10-26T00:00:00.000+01:00" },
              { value: -1, datetime: "2026-10-27T00:00:00.000+01:00" },
              { value: null, datetime: "2026-10-28T00:00:00.000+01:00" },
              { value: 5, datetime: "garbage" },
            ],
          },
        },
      ],
    };
    expect(Array.from(dailyMWh(b, REDATA_WIND_ID))).toEqual([
      ["2026-10-25", 10],
      ["2026-10-26", 20],
    ]);
  });

  it("leaves out the day in progress and the day before it", () => {
    expect(lastSettledDay(NOW)).toBe("2026-11-16");
    const w = selectWindow(body({ wind: 2000, solar: 1000 }), REDATA_WIND_ID, "test", NOW);
    expect(w.days.length).toBe(30);
    expect(w.days[0]).toBe("2026-10-18");
    expect(w.days.at(-1)).toBe("2026-11-16");
    expect(w.sumMWh).toBe(60_000);
    expect(w.totalTWh30d).toBeCloseTo(0.06, 10);
  });

  it("counts only days the Total generation row carries", () => {
    const b = body({ wind: 2000, solar: 1000 });
    const total = b.included!.find((s) => s.id === REDATA_TOTAL_ID)!;
    total.attributes!.values = total.attributes!.values!.filter(
      (v) => v.datetime!.slice(0, 10) <= "2026-11-14",
    );
    const w = selectWindow(b, REDATA_WIND_ID, "test", NOW);
    expect(w.days.at(-1)).toBe("2026-11-14");
    // The window stays the 30 calendar days to the cutoff: no older day fills in.
    expect(w.days[0]).toBe("2026-10-18");
    expect(w.days.length).toBe(28);
    expect(w.totalTWh30d).toBeCloseTo(0.06, 10);
  });

  it("does not reach back past the 30 calendar days for a series with a gap", () => {
    const b = body({ wind: 2000, solar: 1000 });
    const wind = b.included!.find((s) => s.id === REDATA_WIND_ID)!;
    const gap = (day: string) => day >= "2026-10-25" && day <= "2026-10-27";
    wind.attributes!.values = wind.attributes!.values!.filter((v) => !gap(v.datetime!.slice(0, 10)));
    const w = selectWindow(b, REDATA_WIND_ID, "test", NOW);
    expect(w.days[0]).toBe("2026-10-18");
    expect(w.days.length).toBe(27);
    // Six missing days leave 24, under the minimum.
    const wide = (day: string) => day >= "2026-10-25" && day <= "2026-10-30";
    wind.attributes!.values = wind.attributes!.values!.filter((v) => !wide(v.datetime!.slice(0, 10)));
    expect(() => selectWindow(b, REDATA_WIND_ID, "test", NOW)).toThrow(/24 settled days/);
  });

  it("scales a short window to 30 days and says so", () => {
    // 29 days in the body, 27 of them settled.
    const data = buildSpainIslandLosses(
      { canarias: body({ wind: 2000, solar: 1000, n: 29 }), baleares: body({ solar: 1300 }) },
      COUNT,
      NOW,
    );
    const wind = data["canary-islands-wind"];
    expect(wind.generationTotalTWh).toBeCloseTo(0.06, 10);
    expect(wind.sourceNote).toContain("over 27 settled days");
    expect(wind.sourceNote).toContain("scaled to 30 days");
  });

  it("throws below the minimum window, so withFallback serves the snapshot", () => {
    const short = body({ wind: 2000, solar: 1000, n: MIN_WINDOW_DAYS + 1 });
    expect(() => selectWindow(short, REDATA_WIND_ID, "test", NOW)).toThrow(/settled days/);
  });

  it("throws when a system's technology or total row is missing", () => {
    expect(() => buildSpainIslandLosses({ canarias: body({ solar: 1000 }), baleares: body({ solar: 1300 }) }, COUNT, NOW))
      .toThrow(/10291/);
    expect(() => selectWindow({ included: [] }, REDATA_WIND_ID, "test", NOW)).toThrow(/Total generation/);
    expect(() => buildSpainIslandLosses({ canarias: body({ wind: 1, solar: 1 }) }, COUNT, NOW)).toThrow(/Balearic/);
  });

  it("emits the generation of the three regions", () => {
    const data = buildSpainIslandLosses(bodies(), COUNT, NOW);
    expect(Object.keys(data).sort()).toEqual([
      "balearic-islands-solar",
      "canary-islands-solar",
      "canary-islands-wind",
    ]);
    for (const r of Object.values(data)) {
      expect(r.sourceStatus).toBe("live");
      expect(r.lastUpdated).toBe("2026-11-16T00:00:00.000Z");
      expect(r.generationProfile).toHaveLength(24);
      // sum(GW) × 30 / 1000 is the repo's 30-day TWh convention.
      const fromProfile = (r.generationProfile!.reduce((a, b) => a + b, 0) * 30) / 1000;
      expect(fromProfile).toBeCloseTo(r.generationTotalTWh!, 10);
      expect(r.sourceNote).toContain("not measured");
    }
    expect(data["canary-islands-wind"].generationTotalTWh).toBeCloseTo(0.06, 10);
    expect(data["canary-islands-solar"].generationTotalTWh).toBeCloseTo(0.03, 10);
    expect(data["balearic-islands-solar"].generationTotalTWh).toBeCloseTo(0.039, 10);
  });

  it("claims no intraday shape for wind and a local-noon curve for solar", () => {
    const data = buildSpainIslandLosses(bodies(), COUNT, NOW);
    const wind = data["canary-islands-wind"].generationProfile!;
    expect(new Set(wind).size).toBe(1);
    const peak = (p: number[]) => p.indexOf(Math.max(...p));
    const canary = data["canary-islands-solar"].generationProfile!;
    const balearic = data["balearic-islands-solar"].generationProfile!;
    expect([12, 13]).toContain(peak(canary));
    expect([11, 12]).toContain(peak(balearic));
    expect(canary[1]).toBe(0);
    expect(balearic[0]).toBe(0);
  });

  it("reads degraded when REE falls two days behind, and throws past the minimum window", () => {
    // Bodies end 2026-11-18. One day behind is still live.
    const slow = buildSpainIslandLosses(bodies(), COUNT, new Date("2026-11-21T10:30:00Z"));
    expect(slow["canary-islands-wind"].lastUpdated).toBe("2026-11-18T00:00:00.000Z");
    expect(slow["canary-islands-wind"].sourceStatus).toBe("live");
    const stale = buildSpainIslandLosses(bodies(), COUNT, new Date("2026-11-23T10:30:00Z"));
    expect(stale["canary-islands-wind"].lastUpdated).toBe("2026-11-18T00:00:00.000Z");
    expect(stale["canary-islands-wind"].sourceStatus).toBe("degraded");
    expect(stale["canary-islands-wind"].sourceNote).toContain("over 27 settled days");
    expect(() => buildSpainIslandLosses(bodies(), COUNT, new Date("2026-11-27T10:30:00Z"))).toThrow(
      /settled days/,
    );
  });
});

/** Each row's status at `now`, with output up to that day. */
function statuses(now: Date, count = COUNT) {
  const stamps = days(now.toISOString().slice(0, 10), 41);
  const included = [REDATA_WIND_ID, REDATA_SOLAR_PV_ID, REDATA_TOTAL_ID].map((id) => series(id, id, stamps, 1000));
  const data = buildSpainIslandLosses({ canarias: { included }, baleares: { included } }, count, now);
  return Object.fromEntries(Object.values(data).map((region) => [region.regionId, region.sourceStatus]));
}

describe("what the islands' grids could not take", () => {
  it("has a share for the Canaries in every month of the year", () => {
    const months = Object.keys(CANARY_SHARE).map((month) => Number(month.slice(5)));
    expect(months.sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it("takes each day's share from the same month of the latest year, of what could have been produced", () => {
    // The window has 14 days of October and 16 of November.
    const { "canary-islands-wind": wind, "canary-islands-solar": solar } = buildSpainIslandLosses(bodies(), COUNT, NOW);
    const lostPerMWh = (14 * (14.33 / 85.67) + 16 * (11.35 / 88.65)) / 30;
    expect(wind.totalTWh).toBeCloseTo(0.06 * lostPerMWh, 12);
    expect(solar.totalTWh).toBeCloseTo(0.03 * lostPerMWh, 12);
    for (const region of [wind, solar]) {
      expect((region.profile.reduce((a, b) => a + b, 0) * 30) / 1000).toBeCloseTo(region.totalTWh, 12);
      expect(region.peakGW).toBe(Math.max(...region.profile));
      expect(region.generationBasis).toBe("derived-from-generation");
      expect(region.sourceNote).toContain("14.3% in October 2025 and 11.3% in November 2025");
    }
  });

  it("states the loss of a year, because that of 30 days changes with the month", () => {
    const data = buildSpainIslandLosses(bodies(), COUNT, NOW);
    expect(Object.fromEntries(Object.values(data).map((region) => [region.regionId, region.annualWasteTWh]))).toEqual({
      "canary-islands-wind": 0.244,
      "canary-islands-solar": 0.081,
      "balearic-islands-solar": 0.0277,
    });
  });

  it("scales the Canaries' loss to 30 days when days are missing", () => {
    const short = { canarias: body({ wind: 2000, solar: 1000, n: 29 }), baleares: body({ solar: 1300 }) };
    const wind = buildSpainIslandLosses(short, COUNT, NOW)["canary-islands-wind"];
    // The three missing days are in October.
    expect(wind.totalTWh).toBeCloseTo((0.06 * (11 * (14.33 / 85.67) + 16 * (11.35 / 88.65))) / 27, 12);
  });

  it("marks the Canaries as degraded once a share is more than a year old, and only them", () => {
    // The newest share for March is that of 2025, and the newest for February that of 2026.
    expect(statuses(new Date("2027-02-28T10:30:00Z"), { month: "2027-01", lostMWh: 1000 })).toEqual({
      "canary-islands-wind": "live",
      "canary-islands-solar": "live",
      "balearic-islands-solar": "live",
    });
    expect(statuses(new Date("2027-03-03T10:30:00Z"), { month: "2027-02", lostMWh: 1000 })).toEqual({
      "canary-islands-wind": "degraded",
      "canary-islands-solar": "degraded",
      "balearic-islands-solar": "live",
    });
  });

  it("holds the Balearics at the daily average of the newest month", () => {
    const region = buildSpainIslandLosses(bodies(), COUNT, NOW)["balearic-islands-solar"];
    expect(region.totalTWh).toBeCloseTo((3_877.44 / 31) * 30 / 1e6, 12);
    expect((region.profile.reduce((a, b) => a + b, 0) * 30) / 1000).toBeCloseTo(region.totalTWh, 12);
    expect(region.profile[0]).toBe(0);
    expect(region.generationBasis).toBe("anchor-implied");
    expect(region.wasteStatus).toBeUndefined();
    expect(region.sourceNote).toContain("3.9 GWh in October 2026, the newest month");
  });

  it("marks the Balearics as degraded once the newest month is two months old, and only them", () => {
    const daysAfterOctober = (n: number) => new Date(Date.UTC(2026, 10, 1 + n, 1));
    expect(statuses(daysAfterOctober(STALE_COUNT_DAYS - 1))["balearic-islands-solar"]).toBe("live");
    expect(statuses(daysAfterOctober(STALE_COUNT_DAYS))).toEqual({
      "canary-islands-wind": "live",
      "canary-islands-solar": "live",
      "balearic-islands-solar": "degraded",
    });
  });
});

describe("REE's count by grid node", () => {
  it("adds up the Balearic nodes and leaves the other islands out", () => {
    expect(parseBalearicCount(NOVEMBER)).toEqual({ month: "2026-11", lostMWh: expect.closeTo(4_499.73, 6) });
    const cutOnTenerife = NOVEMBER.replace("ABONA 66 kV  9.935,93  0,00  0,00 %", "ABONA 66 kV  9.935,93  500,00  5,03 %");
    expect(cutOnTenerife).not.toBe(NOVEMBER);
    expect(parseBalearicCount(cutOnTenerife).lostMWh).toBeCloseTo(4_499.73, 6);
  });

  it("reads columns with a single space between them", () => {
    const narrow = NOVEMBER.replace("DRAGONERA 132  2.114,05  2.054,74  97,19 %  4,11 %", "DRAGONERA 132 2.114,05 2.054,74 97,19 % 4,11 %");
    expect(narrow).not.toBe(NOVEMBER);
    expect(parseBalearicCount(narrow).lostMWh).toBeCloseTo(4_499.73, 6);
  });

  it("does not take the chart's axes for rows", () => {
    // The energy axis has decimals when the loss is small, as Tenerife's has in this document.
    expect(NOVEMBER).toContain("\n0,0  0,000 %\n");
    const smallAxis = NOVEMBER.replace("\n0  0,000 %\n", "\n0,0  0,000 %\n");
    expect(smallAxis).not.toBe(NOVEMBER);
    expect(parseBalearicCount(smallAxis).lostMWh).toBeCloseTo(4_499.73, 6);
  });

  it("refuses a document that it cannot read in full", () => {
    expect(() => parseBalearicCount(NOVEMBER.replaceAll("noviembre", "November"))).toThrow(/no month/);
    expect(() => parseBalearicCount(NOVEMBER.replaceAll("Baleares", "Illes Balears"))).toThrow(/0 Balearic nodes in 2026-11/);
    // A row has another form, or is not there.
    const dragonera = "DRAGONERA 132  2.114,05  2.054,74  97,19 %  4,11 %\n";
    expect(() => parseBalearicCount(NOVEMBER.replace(dragonera, dragonera.replace("2.054,74", "2.054,7")))).toThrow(/cannot read the row "DRAGONERA 132/);
    expect(() => parseBalearicCount(NOVEMBER.replace(dragonera, dragonera.replace("2.054,74", "-")))).toThrow(/cannot read the row "DRAGONERA 132/);
    expect(() => parseBalearicCount(NOVEMBER.replace(dragonera, ""))).toThrow(/29 Balearic nodes/);
    // The lost energy and the schedule change places.
    expect(() => parseBalearicCount(NOVEMBER.replace("2.114,05  2.054,74", "2.054,74  2.114,05"))).toThrow(/DRAGONERA 132.*columns/);
  });
});

describe("loading the islands", () => {
  const redata = (url: string) => new Response(JSON.stringify(url.includes("canarias") ? bodies().canarias : bodies().baleares));

  /** Answers for REData, and `count` for REE's document. */
  function stubFetch(count: () => Response) {
    vi.stubGlobal("fetch", async (url: string) => (url === NODE_COUNT_URL ? count() : redata(url)));
  }

  it("reads the output and the count", async () => {
    stubFetch(() => new Response("%PDF"));
    vi.mocked(pdfToText).mockResolvedValueOnce(NOVEMBER);
    const data = await loadSpainIslandLosses(NOW);
    expect(data["balearic-islands-solar"].totalTWh).toBeCloseTo(0.00449973, 10);
    expect(data["canary-islands-wind"].generationTotalTWh).toBeCloseTo(0.06, 10);
  });

  it("keeps the Balearics' last good record when the count cannot be read, and serves the Canaries", async () => {
    const root = mkdtempSync(join(tmpdir(), "islands-"));
    const folder = join(root, "data", "snapshots", "last-good");
    mkdirSync(folder, { recursive: true });
    const earlier = buildSpainIslandLosses(bodies(), COUNT, NOW);
    writeFileSync(join(folder, "spain-island-losses.json"), JSON.stringify(earlier));
    vi.spyOn(process, "cwd").mockReturnValue(root);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    stubFetch(() => new Response("", { status: 404 }));
    try {
      const data = await loadSpainIslandLosses(new Date("2026-11-20T10:30:00Z"));
      expect(data["balearic-islands-solar"]).toEqual({ ...earlier["balearic-islands-solar"], sourceStatus: "degraded" });
      expect(data["canary-islands-wind"].lastUpdated).toBe("2026-11-18T00:00:00.000Z");
      expect(warn.mock.calls.join()).toMatch(/balearic-islands-solar has no monthly count \(HTTP 404/);
    } finally {
      rmSync(root, { recursive: true });
    }
  });

  it("throws on a 200 that carries REData's errors array", async () => {
    const unavailable = { errors: [{ detail: "The requested data is currently unavailable." }] };
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify(unavailable)));
    await expect(loadSpainIslandLosses(NOW)).rejects.toThrow(/Canary Islands: The requested data is currently unavailable/);
  });
});

describe("the firewall of REE's hosts", () => {
  const blocked = () => Promise.reject(new Error("HTTP 403 Forbidden for https://apidatos.ree.es/x"));

  it("asks again after a 403 and returns the answer that follows", async () => {
    const request = vi.fn().mockImplementationOnce(blocked).mockImplementationOnce(blocked).mockResolvedValue("body");
    await expect(throughBotWall(request, 0)).resolves.toBe("body");
    expect(request).toHaveBeenCalledTimes(3);
  });

  it("gives up after the retries, so the snapshot is served", async () => {
    const request = vi.fn(blocked);
    await expect(throughBotWall(request, 0)).rejects.toThrow(/HTTP 403/);
    expect(request).toHaveBeenCalledTimes(BOT_WALL_RETRIES + 1);
  });

  it("does not ask again after a timeout or another status", async () => {
    for (const message of ["This operation was aborted", "HTTP 500 for u"]) {
      const request = vi.fn(() => Promise.reject(new Error(message)));
      await expect(throughBotWall(request, 0)).rejects.toThrow(message);
      expect(request).toHaveBeenCalledTimes(1);
    }
  });
});
