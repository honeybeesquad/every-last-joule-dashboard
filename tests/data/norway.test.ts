import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { buildNorwayData } from "../../src/data/norway.json";
import { parseEntsoeXml, buildZoneData } from "../../src/lib/entsoe";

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

describe("the Norway loader when ENTSO-E is slow", () => {
  const IDS = ["norway-no1", "norway-no2", "norway-no3", "norway-no4"].flatMap((zone) => [`${zone}-hydro`, `${zone}-wind`]);
  let root: string;

  /** Answers each request after `ms`, and never one for the bidding zone `silent`. */
  const answerAfter = (ms: number, silent?: string) =>
    vi.stubGlobal("fetch", (url: string, init: RequestInit) => new Promise<Response>((resolve, reject) => {
      if (!silent || !url.includes(silent)) setTimeout(() => resolve(new Response(xml)), ms);
      init.signal!.addEventListener("abort", () => reject(new DOMException("This operation was aborted", "AbortError")));
    }));

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "elj-norway-"));
    vi.spyOn(process, "cwd").mockReturnValue(root);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    vi.stubEnv("ENTSOE_API_TOKEN", "test-dummy-token");
    vi.stubEnv("LOADER_FETCH_TIMEOUT_MS", "15000"); // as in a build
    const dir = join(root, "data", "snapshots", "last-good");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "norway.json"), JSON.stringify(Object.fromEntries(IDS.map((id) => [id, { regionId: id, sourceNote: "an earlier build" }]))));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    rmSync(root, { recursive: true, force: true });
  });

  it("asks for all zones at once, and waits for an answer longer than a build gives a request", async () => {
    answerAfter(50_000);
    const done = buildNorwayData();
    await vi.advanceTimersByTimeAsync(50_000);
    const regions = await done;
    expect(Object.keys(regions)).toEqual(IDS);
    for (const id of IDS) expect(regions[id].generationTotalTWh, id).toBeGreaterThan(0);
  });

  it("keeps the earlier record of a zone that does not answer, before its three minutes are over", async () => {
    answerAfter(1_000, "10YNO-2");
    const done = buildNorwayData();
    await vi.advanceTimersByTimeAsync(121_000); // two requests of 60 s, and a pause of 1 s
    const regions = await done;
    expect(IDS.filter((id) => regions[id].sourceNote === "an earlier build")).toEqual(["norway-no2-hydro", "norway-no2-wind"]);
    expect(regions["norway-no2-wind"].sourceStatus).toBe("degraded");
  });
});
