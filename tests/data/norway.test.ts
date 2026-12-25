import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { loadNorway } from "../../src/data/norway.json";
import { parseEntsoeXml, buildZoneData } from "../../src/lib/entsoe";
import type { RegionData } from "../../src/lib/types";

const __dirname = dirname(fileURLToPath(import.meta.url));
const xml = readFileSync(join(__dirname, "../fixtures/norway-sample.xml"), "utf8");

describe("norway loader helpers", () => {
  it("parses the Norway ENTSO-E fixture into ordered points", () => {
    const points = parseEntsoeXml(xml);
    expect(points.length).toBeGreaterThan(3);
    const last = points.at(-1);
    expect(last).toBeDefined();
    expect(points[0]!.utcTimestamp < last!.utcTimestamp).toBe(true);
  });

  it("builds RegionData for each of the 5 Norwegian bidding zones", () => {
    const points = parseEntsoeXml(xml);
    const zones = [
      { id: "norway-no1", rate: 0.015 },
      { id: "norway-no2", rate: 0.08 },
      { id: "norway-no3", rate: 0.04 },
      { id: "norway-no4", rate: 0.06 },
      { id: "norway-no5", rate: 0.025 },
    ];
    for (const { id, rate } of zones) {
      const region = buildZoneData(
        id,
        points,
        rate,
        `${id} hydro+wind × ${(rate * 100).toFixed(1)}% calibrated waste rate`,
      );
      expect(region.regionId).toBe(id);
      expect(region.profile.length).toBe(24);
      expect(region.sourceNote).toContain(`${(rate * 100).toFixed(1)}%`);
    }
  });
});

describe("the wind of Norway's zones", () => {
  const ZONES = ["norway-no1", "norway-no2", "norway-no3", "norway-no4"];
  let root: string;

  /** What a build made until December 2026: 8% of an output of 1 GW, hydro and wind alike. */
  const earlier = (id: string): RegionData => ({
    regionId: id,
    profile: Array(24).fill(0.08),
    latestProfile: null,
    totalTWh: 0.0576,
    peakGW: 0.16,
    lastUpdated: "2026-12-24T18:00:00.000Z",
    lastSuccessAt: "2026-12-24T19:00:00.000Z",
    sourceNote: "NO2 × 8.0% rate — wind share",
    generationProfile: Array(24).fill(1),
    generationTotalTWh: 0.72,
    generationBasis: "derived-from-generation",
    confidenceTier: "T1a-live-tso",
  });
  const load = async () => (await loadNorway()) as Record<string, RegionData>;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "elj-norway-"));
    vi.spyOn(process, "cwd").mockReturnValue(root);
    vi.stubEnv("ENTSOE_API_TOKEN", "test-dummy-token");
    vi.stubEnv("LOADER_FETCH_RETRIES", "0");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    const dir = join(root, "data", "snapshots", "last-good");
    mkdirSync(dir, { recursive: true });
    const ids = ZONES.flatMap((zone) => [`${zone}-hydro`, `${zone}-wind`]);
    writeFileSync(join(dir, "norway.json"), JSON.stringify(Object.fromEntries(ids.map((id) => [id, earlier(id)]))));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    rmSync(root, { recursive: true, force: true });
  });

  it("counts the regulators' 0.12% in every zone, and leaves hydro at the zone's own rate", async () => {
    vi.stubGlobal("fetch", async () => new Response(xml));
    const regions = await load();
    for (const zone of ZONES) {
      const wind = regions[`${zone}-wind`];
      expect(wind.totalTWh / wind.generationTotalTWh!, zone).toBeCloseTo(0.0012, 12);
      expect(wind.sourceNote, zone).toMatch(/^ENTSO-E wind output × 0\.12%\. ACER, .* Norway's renewable output as curtailed in 2024\.$/);
      expect(wind.confidenceTier, zone).toBe("T1b-live-domestic-anchored");
    }
    const hydro = regions["norway-no2-hydro"];
    expect(hydro.totalTWh / hydro.generationTotalTWh!).toBeCloseTo(0.08, 12);
    expect(hydro.confidenceTier).toBe("T1a-live-tso");
  });

  it.each([
    // The other zones answer.
    ["one zone's requests fail", async (url: unknown) =>
      (String(url).includes("10YNO-2") ? new Response("", { status: 503 }) : new Response(xml))],
    ["no zone answers", async () => new Response("", { status: 503 })],
  ])("gives an earlier record today's rate when %s", async (_when, answer) => {
    vi.stubGlobal("fetch", answer);
    const { "norway-no2-wind": wind, "norway-no2-hydro": hydro } = await load();
    expect(wind.totalTWh).toBeCloseTo(0.72 * 0.0012, 12);
    expect(wind.peakGW).toBeCloseTo(2 * 0.0012, 12);
    expect(wind).toMatchObject({ generationTotalTWh: 0.72, confidenceTier: "T1b-live-domestic-anchored" });
    expect(wind.sourceStatus).not.toBe("live");
    expect(hydro).toMatchObject({ totalTWh: 0.0576, confidenceTier: "T1a-live-tso" });
  });
});
