import { afterAll, beforeAll, describe, it, expect, vi } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { REGIONS } from "../../src/lib/regions.js";
import type { RegionData } from "../../src/lib/types.js";
import { REGION_ANCHOR_ALIAS } from "../../scripts/refresh-china.js";

// Every wind/solar region whose loader consumes data/china-anchors.json must
// actually find its anchor in the committed store. If one does not, the loader
// silently serves its hardcoded typical-shape fallback (an older estimate whose
// note and numbers disagree with the bulletin rate quoted in regions.ts).

const DATA_DIR = join(process.cwd(), "src", "data");
const consumers = readdirSync(DATA_DIR).filter(
  (f) =>
    f.endsWith(".json.ts") &&
    /buildChinaRegionFromAnchor|buildChinaMixedRegionFromAnchors/.test(readFileSync(join(DATA_DIR, f), "utf8")),
);

function collect(v: unknown, out: RegionData[]): void {
  if (!v || typeof v !== "object") return;
  const r = v as RegionData;
  if (typeof r.regionId === "string" && typeof r.totalTWh === "number") {
    out.push(r);
    return;
  }
  for (const x of Object.values(v)) collect(x, out);
}

async function anchoredRegions(file: string): Promise<RegionData[]> {
  const mod = await import(pathToFileURL(join(DATA_DIR, file)).href);
  const regions: RegionData[] = [];
  for (const [name, fn] of Object.entries(mod)) {
    if (name.startsWith("build") && typeof fn === "function") collect(await (fn as () => Promise<unknown>)(), regions);
  }
  return regions.filter((r) => !r.regionId.endsWith("-hydro"));
}

const store: Array<{ regionId: string; annualTWh: number; monthlyTWh: number[]; monthlyGenerationTWh: number[] }> = JSON.parse(readFileSync(join(process.cwd(), "data", "china-anchors.json"), "utf8")).anchors;
const june = (id: string, of: "monthlyTWh" | "monthlyGenerationTWh" = "monthlyTWh") => store.find((a) => a.regionId === id)?.[of][5];

describe("China anchor store coverage", () => {
  // The 30 days to 30 June are June, so each region must serve its anchor's June energy.
  beforeAll(() => void vi.useFakeTimers({ now: new Date("2026-06-30T12:00:00Z"), toFake: ["Date"] }));
  afterAll(() => void vi.useRealTimers());

  it("finds the 31 anchor-consuming loaders", () => {
    expect(consumers.length).toBe(31);
  });

  it("has a row on the site for the wind and the solar of every province in the store", () => {
    // Until 2026-12-27 six provinces had a solar row only, though the store had the loss of their wind.
    const own = new Set(REGIONS.map((r) => REGION_ANCHOR_ALIAS[r.id] ?? r.id));
    const mixed = new Set(REGIONS.filter((r) => r.kind === "mixed").map((r) => r.id));
    const without = store.map((a) => a.regionId).filter((id) => !own.has(id) && !mixed.has(id.replace(/-(wind|solar)$/, "")));
    expect(without).toEqual([]);
  });

  it("adds up to the total that the documents name", () => {
    const total = store.reduce((sum, { annualTWh }) => sum + annualTWh, 0).toFixed(1);
    for (const file of ["src/methodology.md", "docs/known-limitations.md", "docs/methodology/china-provinces.md"]) {
      expect(readFileSync(join(process.cwd(), file), "utf8"), file).toContain(`${total} TWh a year`);
    }
  });

  it.each(consumers)("%s takes every wind/solar region from the committed store, not the fallback", async (file) => {
    const anchored = await anchoredRegions(file);
    expect(anchored.length).toBeGreaterThan(0);
    for (const r of anchored) {
      expect(r.sourceNote, r.regionId).not.toMatch(/Typical-shape fallback/);
      expect(r.sourceNote, r.regionId).toMatch(/monitoring-centre/);
      const inJune = (of?: "monthlyGenerationTWh") =>
        june(REGION_ANCHOR_ALIAS[r.regionId] ?? r.regionId, of) ?? june(`${r.regionId}-wind`, of)! + june(`${r.regionId}-solar`, of)!;
      expect(r.totalTWh, r.regionId).toBeCloseTo(inJune(), 5);
      expect(r.generationTotalTWh, r.regionId).toBeCloseTo(inJune("monthlyGenerationTWh"), 5);
    }
  });

  // The State Grid Energy Research Institute: more than 70%, https://www.yicai.com/news/103043431.html.
  it("puts just over 70% of the year's lost wind and solar between 10:00 and 17:00 in Beijing", async () => {
    const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
    let year = 0;
    let midday = 0;
    for (const r of (await Promise.all(consumers.map(anchoredRegions))).flat()) {
      const days = r.fuelProfiles
        ? Object.entries(r.fuelProfiles).map(([fuel, day]) => [`${r.regionId}-${fuel}`, day] as const)
        : [[REGION_ANCHOR_ALIAS[r.regionId] ?? r.regionId, r.profile] as const];
      for (const [id, day] of days) {
        const { annualTWh } = store.find((a) => a.regionId === id)!;
        year += annualTWh;
        midday += (annualTWh * sum(day.slice(2, 9))) / sum(day); // 02:00 to 09:00 UTC
      }
    }
    expect(year).toBeGreaterThan(180);
    expect(midday / year).toBeGreaterThan(0.7);
    expect(midday / year).toBeLessThan(0.71);
  });
});
