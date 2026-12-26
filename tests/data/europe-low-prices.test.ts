import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildLowPriceRow, loadEuropeLowPrices, ROWS } from "../../src/data/europe-low-prices.json.js";
import { sunShare } from "../../src/lib/typical-profiles.js";
import { makeZip } from "../lib/make-zip.js";

const HOUR = 3_600_000;
const NOW = new Date("2026-05-31T09:30:00Z");
const START = Date.parse("2026-05-01T00:00:00Z");
const row = (id: string) => ROWS.find((r) => r.id === id)!;

describe("the loss per hour", () => {
  it.each(ROWS)("gives back the volume that was counted: $id", (r) => {
    const always = new Map(Array.from({ length: 720 }, (_, i) => [START + i * HOUR, 0]));
    const day = Array.from({ length: 24 }, (_, hour) => (r.noonUtc === undefined ? 1 : sunShare(hour, r.noonUtc)));
    const weight = 30 * day.reduce((sum, share) => sum + share, 0);
    const { totalTWh, annualWasteTWh } = buildLowPriceRow(r, always, undefined, NOW);
    expect((totalTWh * 1000 * r.counted.hours) / weight).toBeCloseTo(r.counted.lostGWh, 9);
    expect(annualWasteTWh).toBe(r.annualWasteTWh);
  });

  it("comes from volumes that add up to the published ones", () => {
    const sum = (field: (r: (typeof ROWS)[number]) => number, ...ids: string[]) =>
      ids.reduce((total, id) => total + field(row(id)), 0);
    // APPA: 7.19 TWh in Spain in 2025. Energieopwek.nl: 5.5 PJ in the first half of 2026.
    expect(sum((r) => r.counted.lostGWh, "spain-low-prices-wind", "spain-low-prices-solar")).toBe(7190);
    expect(sum((r) => r.counted.lostGWh, "netherlands-wind", "netherlands-solar") * 0.0036).toBeCloseTo(5.5, 1);
    expect(sum((r) => r.annualWasteTWh, "netherlands-wind", "netherlands-solar")).toBeCloseTo(4.7, 12);
  });

  it.each([
    { id: "gb-low-prices-wind", in2025: 93, firstHalf2026: 40 },
    { id: "poland-low-prices-solar", in2025: 71, firstHalf2026: 45 },
    { id: "austria-low-prices-solar", in2025: 35, firstHalf2026: 64 },
  ])("comes from both of Montel's counts together: $id", ({ id, in2025, firstHalf2026 }) => {
    expect(row(id).counted.lostGWh).toBe(in2025 + firstHalf2026);
    expect(row(id).annualWasteTWh * 1000).toBeCloseTo(in2025, 9);
  });

  it("puts the solar rows' cuts in the hours with sun", () => {
    const always = new Map(Array.from({ length: 720 }, (_, i) => [START + i * HOUR, -1]));
    const { profile } = buildLowPriceRow(row("spain-low-prices-solar"), always, undefined, NOW);
    expect(profile[0]).toBe(0);
    expect(profile.indexOf(Math.max(...profile))).toBe(12);
  });
});

describe("the loader", () => {
  const COUNTRIES = [...new Set(ROWS.filter((r) => r.smardPrices === undefined).map((r) => r.country))];
  const XML = readFileSync(join(__dirname, "../fixtures/entsoe-germany-7d.xml"), "utf8");
  let root: string;

  /** SMARD's Austrian prices: 60, and two hours at zero or below around noon on 21 May. */
  const smardAnswer = (url: string) => {
    const week = Date.parse("2026-04-19T22:00:00Z");
    const weeks = Array.from({ length: 7 }, (_, i) => week + i * 168 * HOUR);
    if (!url.includes("/4170/DE/")) throw new Error(`not Austria's prices: ${url}`);
    if (url.endsWith("index_hour.json")) return Response.json({ timestamps: weeks });
    const start = Number(/_hour_(\d+)\.json$/.exec(url)![1]);
    const low = new Map([[Date.parse("2026-05-21T11:00:00Z"), -5], [Date.parse("2026-05-21T12:00:00Z"), 0]]);
    return Response.json({ series: Array.from({ length: 168 }, (_, i) => [start + i * HOUR, low.get(start + i * HOUR) ?? 60]) });
  };

  /**
   * Prices of 60, and zero at noon on 20 May. `entsoe` answers a request for one of ENTSO-E's codes.
   * `days` is how many days of prices a country has, from 24 April on: none means that it has no file.
   */
  const serve = (
    entsoe: (psrType: string) => Response,
    days: Record<string, number> = {},
    smard: (url: string) => Response = smardAnswer,
  ) => {
    const zip = makeZip(COUNTRIES.filter((country) => days[country] !== 0).map((country) => ({
      name: `${country}.csv`,
      data: ["Datetime (UTC),Price (EUR/MWhe)", ...Array.from({ length: (days[country] ?? 38) * 24 }, (_, i) => {
        const hour = new Date(START - 7 * 24 * HOUR + i * HOUR).toISOString().slice(0, 19).replace("T", " ");
        return `${hour},${hour === "2026-05-20 12:00:00" ? 0 : 60}`;
      })].join("\n"),
    })));
    vi.stubGlobal("fetch", async (url: string | URL | Request) => {
      const { hostname, searchParams } = new URL(String(url));
      if (hostname === "www.smard.de") return smard(String(url));
      return searchParams.has("psrType") ? entsoe(searchParams.get("psrType")!) : new Response(new Uint8Array(zip));
    });
  };

  const saveEarlier = (records: Record<string, object>) => {
    const dir = join(root, "data", "snapshots", "last-good");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "europe-low-prices.json"), JSON.stringify(records));
  };

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "elj-low-prices-"));
    vi.spyOn(process, "cwd").mockReturnValue(root);
    vi.stubEnv("ENTSOE_API_TOKEN", "test-dummy-token");
    vi.stubEnv("LOADER_FETCH_RETRIES", "0");
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    rmSync(root, { recursive: true, force: true });
  });

  it("counts the 30 days up to yesterday, with the output where ENTSO-E has it", async () => {
    serve(() => new Response(XML));
    const regions = await loadEuropeLowPrices(NOW);
    expect(Object.keys(regions)).toEqual(ROWS.map((r) => r.id));
    const { "spain-low-prices-wind": spain, "netherlands-wind": dutch, "netherlands-solar": dutchSolar } = regions;
    expect(spain.lastUpdated).toBe("2026-05-30T23:00:00.000Z");
    expect(spain.totalTWh).toBeCloseTo(2.27 / 800, 12);
    expect(spain.sourceNote).toMatch(/^1 of the 720 hours had a price of zero or below\. The row counts 2\.8 GWh of wind lost/);
    expect(dutch.generationTotalTWh).toBeGreaterThan(0);
    expect(dutch.generationBasis).toBe("anchor-implied");
    expect(dutch.sourceNote).toMatch(/Prices from Ember\. Output from ENTSO-E, up to \d{4}-\d\d-\d\d\.$/);
    for (const { generationTotalTWh, generationBasis } of [spain, dutchSolar]) {
      expect([generationTotalTWh, generationBasis]).toEqual([undefined, undefined]);
    }
  });

  it("takes Austria's prices from SMARD, because Ember's are wrong", async () => {
    serve(() => new Response(XML));
    const { "austria-low-prices-solar": austria, "poland-low-prices-solar": poland } = await loadEuropeLowPrices(NOW);
    expect(austria.sourceNote).toMatch(/^2 of the 720 hours had a price of zero or below\..* Prices from SMARD\.$/);
    expect(austria.totalTWh).toBeCloseTo((0.099 / 537.9) * (sunShare(11, 11) + sunShare(12, 11)), 12);
    expect(poland.sourceNote).toMatch(/^1 of the 720 hours .* Prices from Ember\.$/);
  });

  it("keeps only Austria's row of an earlier build when SMARD does not answer", async () => {
    const earlier = { regionId: "austria-low-prices-solar", totalTWh: 0.002, sourceStatus: "live", lastSuccessAt: "2026-05-31T06:00:00Z" };
    saveEarlier({ "austria-low-prices-solar": earlier });
    serve(() => new Response(XML), {}, () => new Response("", { status: 503 }));
    const { "austria-low-prices-solar": austria, "poland-low-prices-solar": poland } = await loadEuropeLowPrices(NOW);
    expect(austria).toEqual({ ...earlier, sourceStatus: "cached" });
    expect(poland.lastUpdated).toBe("2026-05-30T23:00:00.000Z");
  });

  it.each([
    { country: "Poland", id: "poland-low-prices-solar", days: 35, last: "28 May", status: "live" },
    { country: "Poland", id: "poland-low-prices-solar", days: 34, last: "27 May", status: "degraded" },
    { country: "United Kingdom", id: "gb-low-prices-wind", days: 33, last: "26 May", status: "live" },
    { country: "United Kingdom", id: "gb-low-prices-wind", days: 32, last: "25 May", status: "degraded" },
  ])("takes prices for old after three days, and Great Britain's, which come late, after five: $country up to $last", async ({ country, id, days, status }) => {
    serve(() => new Response(XML), { [country]: days });
    expect((await loadEuropeLowPrices(NOW))[id].sourceStatus).toBe(status);
  });

  it("keeps the output of an earlier build, with its day, when one of a row's requests fails", async () => {
    // 29 September 2026: the request for wind at sea timed out while the one for wind on
    // land answered, and the row's output was that of the second alone.
    saveEarlier({
      "netherlands-wind": {
        regionId: "netherlands-wind",
        generationProfile: Array(24).fill(3),
        generationTotalTWh: 2.16,
        sourceNote: "No hour. Prices from Ember. Output from ENTSO-E, up to 2026-05-27.",
      },
    });
    serve((psrType) => (psrType === "B18" ? new Response("", { status: 503 }) : new Response(XML)));
    const { "netherlands-wind": dutch } = await loadEuropeLowPrices(NOW);
    expect(dutch.generationTotalTWh).toBe(2.16);
    expect(dutch.sourceNote).toMatch(/up to 2026-05-27\.$/);
    expect(dutch.totalTWh).toBeCloseTo(0.626 / 259, 12);
  });

  it.each([{ why: "too few prices", days: 20 }, { why: "no file at all", days: 0 }])(
    "keeps one country's row of an earlier build and renews the others: $why",
    async ({ days }) => {
      const earlier = {
        "hungary-solar": { regionId: "hungary-solar", totalTWh: 0.001, sourceStatus: "live", lastSuccessAt: "2026-05-20T09:00:00Z" },
      };
      saveEarlier(earlier);
      serve(() => new Response(XML), { Hungary: days });
      const { "hungary-solar": hungary, "spain-low-prices-wind": spain } = await loadEuropeLowPrices(NOW);
      expect(hungary).toEqual({ ...earlier["hungary-solar"], sourceStatus: "degraded" });
      expect(spain.lastUpdated).toBe("2026-05-30T23:00:00.000Z");
    },
  );

  it("fails as a whole when a country without prices has no earlier row, or the file has none of them", async () => {
    serve(() => new Response(XML), { Hungary: 0 });
    await expect(loadEuropeLowPrices(NOW)).rejects.toThrow(/hungary-solar failed .*has no last-good record/);
    serve(() => new Response(XML), Object.fromEntries(COUNTRIES.map((country) => [country, 0])));
    await expect(loadEuropeLowPrices(NOW)).rejects.toThrow(/Ember's price file has none of/);
  });

  it("does without an output when there is none, and still counts the cuts", async () => {
    serve(() => new Response("", { status: 503 }));
    const { "netherlands-wind": dutch } = await loadEuropeLowPrices(NOW);
    expect([dutch.generationTotalTWh, dutch.generationBasis]).toEqual([undefined, undefined]);
    expect(dutch.sourceNote).toMatch(/Prices from Ember\.$/);
    expect(dutch.totalTWh).toBeCloseTo(0.626 / 259, 12);
  });
});
