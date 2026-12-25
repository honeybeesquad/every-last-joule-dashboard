import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { loadNorway } from "../../src/data/norway.json";
import { parseEntsoeXml } from "../../src/lib/entsoe";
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
});

describe("the Norway loader", () => {
  const HYDRO = ["norway-no1-hydro", "norway-no2-hydro", "norway-no3-hydro", "norway-no4-hydro", "norway-no5"];
  const WIND = ["norway-no1-wind", "norway-no2-wind", "norway-no3-wind", "norway-no4-wind"];
  const BERGEN = "10Y1001A1001A48H";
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
    // Bergen never had a record of its output in those builds.
    const ids = [...HYDRO, ...WIND].filter((id) => id !== "norway-no5");
    writeFileSync(join(dir, "norway.json"), JSON.stringify(Object.fromEntries(ids.map((id) => [id, earlier(id)]))));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    rmSync(root, { recursive: true, force: true });
  });

  it("counts the regulators' 0.12% of the wind, and shows the hydro output of all five zones without a figure for its spill", async () => {
    vi.stubGlobal("fetch", async () => new Response(xml));
    const regions = await loadWithin(0);
    expect(Object.keys(regions).sort()).toEqual([...HYDRO, ...WIND].sort());
    for (const id of WIND) {
      const wind = regions[id];
      expect(wind.totalTWh / wind.generationTotalTWh!, id).toBeCloseTo(0.0012, 12);
      expect(wind.sourceNote, id).toMatch(/^ENTSO-E wind output × 0\.12%\. ACER, .* Norway's renewable output as curtailed in 2024\.$/);
      expect(wind.confidenceTier, id).toBe("T1b-live-domestic-anchored");
    }
    for (const id of HYDRO) {
      const hydro = regions[id];
      expect(hydro, id).toMatchObject({ totalTWh: 0, peakGW: 0, wasteStatus: "unpublished", confidenceTier: "T3-modelled" });
      // Run-of-river and reservoirs: twice the output of a row that reads one type.
      expect(hydro.generationTotalTWh, id).toBeCloseTo(2 * regions["norway-no1-wind"].generationTotalTWh!, 12);
      expect(hydro.sourceNote, id).toMatch(/^ENTSO-E hydro output of NO[1-5], .*\. No figure for the water that its turbines could have used is published\./);
    }
  });

  it.each([
    // The other zones answer.
    ["one zone's requests fail", async (url: unknown) =>
      (String(url).includes("10YNO-2") ? new Response("", { status: 503 }) : new Response(xml))],
    ["no zone answers", async () => new Response("", { status: 503 })],
  ])("puts an earlier record on today's terms when %s", async (_when, answer) => {
    vi.stubGlobal("fetch", answer);
    const { "norway-no2-wind": wind, "norway-no2-hydro": hydro } = await loadWithin(2_000); // two tries, a second apart, and again
    expect(wind.totalTWh).toBeCloseTo(0.72 * 0.0012, 12);
    expect(wind.peakGW).toBeCloseTo(2 * 0.0012, 12);
    expect(wind).toMatchObject({ generationTotalTWh: 0.72, confidenceTier: "T1b-live-domestic-anchored", sourceStatus: "degraded" });
    // The earlier record counted 8% of the output as lost. The output stays.
    expect(hydro).toMatchObject({
      totalTWh: 0, peakGW: 0, generationTotalTWh: 0.72, wasteStatus: "unpublished", confidenceTier: "T3-modelled", sourceStatus: "degraded",
    });
    expect(hydro.sourceNote).toMatch(/^ENTSO-E hydro output of NO2, .*\. No figure for the water/);
  });

  it("puts a marker for Bergen when it does not answer and has no earlier record of its output", async () => {
    vi.stubGlobal("fetch", async (url: unknown) =>
      (String(url).includes(BERGEN) ? new Response("", { status: 503 }) : new Response(xml)));
    const { "norway-no5": bergen, "norway-no1-hydro": oslo } = await loadWithin(2_000);
    expect(bergen).toMatchObject({ regionId: "norway-no5", totalTWh: 0, generationTotalTWh: 0, wasteStatus: "unpublished", sourceStatus: "degraded" });
    expect(oslo.generationTotalTWh).toBeGreaterThan(0);
  });

  it("asks for all zones at once, and waits for an answer longer than a build gives a request", async () => {
    answerAfter(50_000);
    const regions = await loadWithin(50_000);
    for (const id of [...HYDRO, ...WIND]) expect(regions[id].lastSuccessAt, id).toBe("2026-12-26T12:00:00.000Z"); // when the loader started
  });

  it("keeps the earlier record of a zone that does not answer, before its three minutes are over", async () => {
    answerAfter(1_000, "10YNO-2");
    const regions = await loadWithin(120_000); // two requests of 60 s
    expect([...HYDRO, ...WIND].filter((id) => regions[id].sourceStatus === "degraded")).toEqual(["norway-no2-hydro", "norway-no2-wind"]);
    expect(regions["norway-no2-hydro"].generationTotalTWh).toBe(0.72);
  });
});
