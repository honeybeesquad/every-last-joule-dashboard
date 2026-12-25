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

  it("puts the solar rows' cuts in the hours with sun", () => {
    const always = new Map(Array.from({ length: 720 }, (_, i) => [START + i * HOUR, -1]));
    const { profile } = buildLowPriceRow(row("spain-low-prices-solar"), always, undefined, NOW);
    expect(profile[0]).toBe(0);
    expect(profile.indexOf(Math.max(...profile))).toBe(12);
  });
});

describe("the loader", () => {
  const COUNTRIES = [...new Set(ROWS.map((r) => r.country))];
  const XML = readFileSync(join(__dirname, "../fixtures/entsoe-germany-7d.xml"), "utf8");
  let root: string;

  /** Prices of 60, and zero at noon on 20 May. `entsoe` answers a request for one of ENTSO-E's codes. */
  const serve = (entsoe: (psrType: string) => Response) => {
    const zip = makeZip(COUNTRIES.map((country) => ({
      name: `${country}.csv`,
      data: ["Datetime (UTC),Price (EUR/MWhe)", ...Array.from({ length: 33 * 24 }, (_, i) => {
        const hour = new Date(START - 2 * 24 * HOUR + i * HOUR).toISOString().slice(0, 19).replace("T", " ");
        return `${hour},${hour === "2026-05-20 12:00:00" ? 0 : 60}`;
      })].join("\n"),
    })));
    vi.stubGlobal("fetch", async (url: string | URL | Request) => {
      const { searchParams } = new URL(String(url));
      return searchParams.has("psrType") ? entsoe(searchParams.get("psrType")!) : new Response(new Uint8Array(zip));
    });
  };

  const saveEarlier = () => {
    const dir = join(root, "data", "snapshots", "last-good");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "europe-low-prices.json"), JSON.stringify({
      "netherlands-wind": {
        regionId: "netherlands-wind",
        generationProfile: Array(24).fill(3),
        generationTotalTWh: 2.16,
        sourceNote: "No hour. Prices from Ember. Output from ENTSO-E, up to 2026-05-27.",
      },
    }));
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

  it("keeps the output of an earlier build, with its day, when one of a row's requests fails", async () => {
    // 29 September 2026: the request for wind at sea timed out while the one for wind on
    // land answered, and the row's output was that of the second alone.
    saveEarlier();
    serve((psrType) => (psrType === "B18" ? new Response("", { status: 503 }) : new Response(XML)));
    const { "netherlands-wind": dutch } = await loadEuropeLowPrices(NOW);
    expect(dutch.generationTotalTWh).toBe(2.16);
    expect(dutch.sourceNote).toMatch(/up to 2026-05-27\.$/);
    expect(dutch.totalTWh).toBeCloseTo(0.626 / 259, 12);
  });

  it("does without an output when there is none, and still counts the cuts", async () => {
    serve(() => new Response("", { status: 503 }));
    const { "netherlands-wind": dutch } = await loadEuropeLowPrices(NOW);
    expect([dutch.generationTotalTWh, dutch.generationBasis]).toEqual([undefined, undefined]);
    expect(dutch.sourceNote).toMatch(/Prices from Ember\.$/);
    expect(dutch.totalTWh).toBeCloseTo(0.626 / 259, 12);
  });
});
