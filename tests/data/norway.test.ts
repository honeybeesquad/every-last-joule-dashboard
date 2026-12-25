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

describe("the Norway loader", () => {
  const ZONES = ["norway-no1", "norway-no2", "norway-no3", "norway-no4"];
  const IDS = ZONES.flatMap((zone) => [`${zone}-hydro`, `${zone}-wind`]);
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

  /** Answers each request after `ms`, and never one for the bidding zone `silent`. */
  const answerAfter = (ms: number, silent?: string) =>
    vi.stubGlobal("fetch", (url: string, init: RequestInit) => new Promise<Response>((resolve, reject) => {
      if (!silent || !url.includes(silent)) setTimeout(() => resolve(new Response(xml)), ms);
      init.signal!.addEventListener("abort", () => reject(new DOMException("This operation was aborted", "AbortError")));
    }));

  /** The loader's records after `ms` of fake time, on 26 December 2026. */
  async function loadWithin(ms: number) {
    const done = loadNorway() as Promise<Record<string, RegionData>>;
    await vi.advanceTimersByTimeAsync(ms);
    return done;
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "elj-norway-"));
    vi.spyOn(process, "cwd").mockReturnValue(root);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    vi.setSystemTime(new Date("2026-12-26T12:00:00.000Z"));
    vi.stubEnv("ENTSOE_API_TOKEN", "test-dummy-token");
    // The build prefetch's knobs.
    vi.stubEnv("LOADER_DEADLINE_MS", "180000");
    vi.stubEnv("LOADER_FETCH_TIMEOUT_MS", "15000");
    const dir = join(root, "data", "snapshots", "last-good");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "norway.json"), JSON.stringify(Object.fromEntries(IDS.map((id) => [id, earlier(id)]))));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    rmSync(root, { recursive: true, force: true });
  });

  it("counts the regulators' 0.12% of the wind in every zone, and leaves hydro at the zone's assumed rate", async () => {
    vi.stubGlobal("fetch", async () => new Response(xml));
    const regions = await loadWithin(0);
    for (const zone of ZONES) {
      const wind = regions[`${zone}-wind`];
      expect(wind.totalTWh / wind.generationTotalTWh!, zone).toBeCloseTo(0.0012, 12);
      expect(wind.sourceNote, zone).toMatch(/^ENTSO-E wind output × 0\.12%\. ACER, .* Norway's renewable output as curtailed in 2024\.$/);
      expect(wind.confidenceTier, zone).toBe("T1b-live-domestic-anchored");
    }
    const hydro = regions["norway-no2-hydro"];
    expect(hydro.totalTWh / hydro.generationTotalTWh!).toBeCloseTo(0.08, 12);
    expect(hydro.sourceNote).toMatch(/^ENTSO-E hydro output of NO2, .*, × 8%\. The share is assumed\./);
    expect(hydro.confidenceTier).toBe("T3-modelled");
  });

  it.each([
    // The other zones answer.
    ["one zone's requests fail", async (url: unknown) =>
      (String(url).includes("10YNO-2") ? new Response("", { status: 503 }) : new Response(xml))],
    ["no zone answers", async () => new Response("", { status: 503 })],
  ])("gives an earlier record today's rate when %s", async (_when, answer) => {
    vi.stubGlobal("fetch", answer);
    const { "norway-no2-wind": wind, "norway-no2-hydro": hydro } = await loadWithin(1_000); // a second try, after 1 s
    expect(wind.totalTWh).toBeCloseTo(0.72 * 0.0012, 12);
    expect(wind.peakGW).toBeCloseTo(2 * 0.0012, 12);
    expect(wind).toMatchObject({ generationTotalTWh: 0.72, confidenceTier: "T1b-live-domestic-anchored", sourceStatus: "degraded" });
    // The earlier record said T1a, and did not say that the rate is assumed.
    expect(hydro).toMatchObject({ totalTWh: 0.0576, confidenceTier: "T3-modelled", sourceStatus: "degraded" });
    expect(hydro.sourceNote).toMatch(/^ENTSO-E hydro output of NO2, .* × 8%\. The share is assumed\./);
  });

  it("asks for all zones at once, and waits for an answer longer than a build gives a request", async () => {
    answerAfter(50_000);
    const regions = await loadWithin(50_000);
    expect(Object.keys(regions)).toEqual(IDS);
    for (const id of IDS) expect(regions[id].lastSuccessAt, id).toBe("2026-12-26T12:00:00.000Z"); // when the loader started
  });

  it("keeps the earlier record of a zone that does not answer, before its three minutes are over", async () => {
    answerAfter(1_000, "10YNO-2");
    const regions = await loadWithin(121_000); // two requests of 60 s, and a pause of 1 s
    expect(IDS.filter((id) => regions[id].sourceStatus === "degraded")).toEqual(["norway-no2-hydro", "norway-no2-wind"]);
    expect(regions["norway-no2-hydro"].totalTWh).toBe(0.0576);
  });
});
