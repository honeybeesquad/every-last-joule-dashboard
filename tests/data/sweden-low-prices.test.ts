import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isPublishedZero } from "../../scripts/lib/zero-allowlist.js";
import { AREAS, buildArea, loadSwedenLowPrices } from "../../src/data/sweden-low-prices.json.js";
import { priceSeries, priceXml } from "../lib/entsoe-price-xml.js";

const HOUR = 3_600_000;
const NOW = new Date("2026-12-25T21:30:00Z");
/** The 30 days up to midnight UTC. */
const START = Date.parse("2026-11-25T00:00:00Z");
const area = (id: string) => AREAS.find((a) => a.id === id)!;
const month = (price: (hour: number) => number) =>
  new Map(Array.from({ length: 720 }, (_, i) => [START + i * HOUR, price(i)]));

describe("the loss per hour", () => {
  it("adds up to the 2.53 TWh that the study finds at prices under 3 EUR/MWh in 2025", () => {
    expect(AREAS.reduce((sum, { counted }) => sum + counted.lostGWh, 0)).toBe(2530);
    // Table 7 has 302 MW, on average over the four areas.
    const averages = AREAS.map(({ counted }) => (counted.lostGWh * 1000) / counted.hours);
    expect(averages.reduce((sum, mw) => sum + mw, 0) / 4 / 302.055).toBeCloseTo(1, 1);
  });

  it.each(AREAS)("gives back the area's volume: $id", (a) => {
    const { totalTWh, annualWasteTWh } = buildArea(a, month(() => 0), undefined, NOW);
    expect((totalTWh * 1000 * a.counted.hours) / 720).toBeCloseTo(a.counted.lostGWh, 9);
    expect(annualWasteTWh).toBeCloseTo(a.counted.lostGWh / 1000, 12);
  });

  it("counts an hour with a price under 3 EUR/MWh, and not one at 3", () => {
    const region = buildArea(area("sweden-se2-wind"), month((i) => (i === 100 ? 3 : i === 200 ? 2.99 : 45)), undefined, NOW);
    expect(region.totalTWh).toBeCloseTo(1.639 / 2626, 12);
    expect(region.sourceNote).toBe(
      "1 of the 720 hours had a price under 3 EUR/MWh. The row counts 624 MWh of wind lost in such an hour, " +
        "which gives the 1.64 TWh that a degree project with the grid operator found for 2025. " +
        "An estimate: no source gives the hours. Prices from ENTSO-E.",
    );
  });
});

describe("the loader", () => {
  const OUTPUT = readFileSync(join(__dirname, "../fixtures/entsoe-germany-7d.xml"), "utf8");
  const SE2 = area("sweden-se2-wind").domain;
  let root: string;

  /** 45 EUR/MWh from 23:00 UTC on 24 November on, and in SE2 1 EUR/MWh in the four quarter-hours from 07:00 UTC of 4 December. */
  const answerPrices = (domain: string | null) => new Response(priceXml(...Array.from({ length: 31 }, (_, day) => {
    const [start, end] = [day - 1, day].map((d) => new Date(START + (d * 24 + 23) * HOUR).toISOString().replace(":00.000Z", "Z"));
    return priceSeries(start, end, domain === SE2 && start.startsWith("2026-12-03") ? { 1: 45, 33: 1, 37: 45 } : { 1: 45 });
  })));

  /** Answers every request, except where `fail` says how it fails. */
  const serve = (fail: (query: URLSearchParams) => Response | undefined = () => undefined) => {
    vi.stubGlobal("fetch", async (url: string | URL | Request) => {
      const query = new URL(String(url)).searchParams;
      return fail(query) ?? (query.get("documentType") === "A44" ? answerPrices(query.get("in_Domain")) : new Response(OUTPUT));
    });
  };

  const saveEarlier = (records: Record<string, object>) => {
    const dir = join(root, "data", "snapshots", "last-good");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "sweden-low-prices.json"), JSON.stringify(records));
  };

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "elj-sweden-"));
    vi.spyOn(process, "cwd").mockReturnValue(root);
    vi.stubEnv("ENTSOE_API_TOKEN", "test-dummy-token");
    vi.stubEnv("LOADER_FETCH_RETRIES", "0");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    rmSync(root, { recursive: true, force: true });
  });

  it("counts the 30 days up to midnight in each area, with its output", async () => {
    serve();
    const regions = await loadSwedenLowPrices(NOW);
    expect(Object.keys(regions)).toEqual(AREAS.map((a) => a.id));
    const { "sweden-se2-wind": se2, "sweden-south-wind": se4 } = regions;
    expect(se2.totalTWh).toBeCloseTo(1.639 / 2626, 12);
    expect(se2.profile.findIndex((gw) => gw > 0)).toBe(7);
    expect(se2).toMatchObject({ lastUpdated: "2026-12-24T23:00:00.000Z", sourceStatus: "live", generationBasis: "anchor-implied" });
    expect(se2.sourceNote).toMatch(/^1 of the 720 hours had a price under 3 EUR\/MWh\. .* Output from ENTSO-E, up to \d{4}-\d\d-\d\d\.$/);
    expect(se4.sourceNote).toMatch(/^No hour of these 30 days had a price under 3 EUR\/MWh, so nothing was cut for that reason\./);
    expect(isPublishedZero(se4 as never)).toBe(true);
  });

  it("keeps the last good record of an area whose prices do not come, and renews the others", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const earlier = { regionId: "sweden-se2-wind", totalTWh: 0.025, sourceStatus: "live", lastSuccessAt: "2026-12-25T18:30:00Z" };
    saveEarlier({ "sweden-se2-wind": earlier });
    const isSe2 = (query: URLSearchParams) => query.get("documentType") === "A44" && query.get("in_Domain") === SE2;
    for (const answer of [() => new Response("", { status: 503 }), () => new Response(priceXml(priceSeries("2026-12-03T23:00Z", "2026-12-04T23:00Z", { 1: 1 })))]) {
      serve((query) => (isSe2(query) ? answer() : undefined));
      const { "sweden-se2-wind": se2, "sweden-north": se3 } = await loadSwedenLowPrices(NOW);
      expect(se2).toEqual({ ...earlier, sourceStatus: "cached" });
      expect(se3.lastUpdated).toBe("2026-12-24T23:00:00.000Z");
    }
  });

  it("counts the cuts without an output when ENTSO-E has the prices only", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    serve((query) => (query.get("documentType") === "A75" ? new Response("", { status: 503 }) : undefined));
    const { "sweden-se2-wind": se2 } = await loadSwedenLowPrices(NOW);
    expect(se2.totalTWh).toBeGreaterThan(0);
    expect(se2.generationTotalTWh).toBeUndefined();
  });
});
