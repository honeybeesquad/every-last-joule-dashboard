/**
 * The EIA refuses Node's default User-Agent, "node". From 18 to 23 December
 * 2026 it answered every request from the build with 403 and an "Access Denied"
 * page, with the old key and a new one, and 64 US regions kept their figures of the 18th.
 * Every EIA request therefore names the site.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { run as runCaiso } from "../src/data/caiso.json";
import { run as runErcot } from "../src/data/ercot.json";
import { buildEiaIsoRegion, buildEiaIsoRegionPerFuel, fetchEia, type EiaIsoConfig } from "../src/lib/eia-iso.js";
import { resetFetchDeadlineForTests } from "../src/lib/fetch.js";

const SITE = "every-last-joule-build/1.0 (+https://everylastjoule.com)";

const config: EiaIsoConfig = {
  regionId: "test-iso",
  respondent: "TEST",
  displayName: "Test ISO",
  windRate: 0.05,
  solarRate: 0.05,
};

/** The User-Agent of each request to the EIA, which answers with a day of rows. */
let names: (string | null)[];

beforeEach(() => {
  resetFetchDeadlineForTests();
  vi.stubEnv("EIA_API_KEY", "test-dummy");
  names = [];
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    // Every other host is down, which sends the CAISO loader to the EIA.
    if (new URL(url).hostname !== "api.eia.gov") return new Response("", { status: 404 });
    names.push(new Headers(init.headers).get("user-agent"));
    const fueltype = new URL(url).searchParams.get("facets[fueltype][]");
    const data = Array.from({ length: 24 }, (_, h) => ({
      period: `2026-12-22T${String(h).padStart(2, "0")}`,
      respondent: "TEST",
      fueltype,
      value: "100",
    }));
    return Response.json({ response: { total: 24, data } });
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("EIA requests", () => {
  it("name the site", async () => {
    await fetchEia("https://api.eia.gov/v2/x?api_key=test-dummy");
    expect(names).toEqual([SITE]);
  });

  it.each([
    ["buildEiaIsoRegion", buildEiaIsoRegion(config).run],
    ["buildEiaIsoRegionPerFuel", buildEiaIsoRegionPerFuel(config).run],
    ["the ERCOT loader", runErcot],
    ["the CAISO loader, when its own reports are down", runCaiso],
  ])("name the site from %s, for wind and for solar", async (_name, run) => {
    await run();
    expect(names).toEqual([SITE, SITE]);
  });

  it("go through fetchEia, and not fetchJSON, in every file that has the EIA's address", () => {
    const files = ["src/data", "src/lib"].flatMap((dir) =>
      readdirSync(dir)
        .filter((file) => /\.(?:ts|js)$/.test(file))
        .map((file) => ({ file: join(dir, file), source: readFileSync(join(dir, file), "utf8") }))
        .filter(({ source }) => source.includes("https://api.eia.gov/v2")),
    );
    expect(files.map(({ file }) => file)).toEqual(
      expect.arrayContaining(["src/data/caiso.json.ts", "src/data/ercot.json.ts", "src/lib/eia-iso.ts"]),
    );
    for (const { file, source } of files) {
      // fetchEia itself holds the one fetchJSON call.
      const direct = source.match(/\bfetchJSON\s*[<(]/g) ?? [];
      expect([file, direct.length]).toEqual([file, file === "src/lib/eia-iso.ts" ? 1 : 0]);
      expect(source).toContain("fetchEia(");
    }
  });
});
