import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { publishRegionsTable } from "../scripts/build/publish-regions-table.js";
import { recordsById, REGIONS_TABLE_COLUMNS, regionsTable } from "../scripts/lib/regions-table.js";
import { parseCsvLine } from "../src/lib/csv.js";
import { UNKNOWN_TIME } from "../src/lib/freshness.js";
import type { Region, RegionData } from "../src/lib/types.js";

const NOW = new Date("2026-12-26T06:00:00Z");
const FETCHED = "2026-12-26T05:00:00.000Z";

const region = (id: string, over: Partial<Region> = {}): Region => ({
  id, name: id, country: "ESP", lat: 40, lon: 0, tier: "live", kind: "wind",
  source: "A grid operator", sourceUrl: "https://example.org/", sourceProvenance: "verified", ...over,
});

const record = (regionId: string, over: Partial<RegionData> = {}): RegionData => ({
  regionId, profile: Array(24).fill(0.5), latestProfile: null, peakGW: 0.5, totalTWh: 0.36, lastUpdated: FETCHED, lastSuccessAt: FETCHED,
  confidenceTier: "T1a-live-tso", sourceStatus: "live", sourceProvenance: "verified", ...over,
});

/** The table's rows as objects by column name. */
function table(regions: Region[], records: RegionData[]) {
  const { csv, ...rest } = regionsTable(recordsById(records), regions, NOW);
  const [header, ...lines] = csv.replace(/^\uFEFF/, "").trimEnd().split("\r\n").map((line) => parseCsvLine(line));
  return { ...rest, header, rows: lines.map((cells) => Object.fromEntries(header.map((name, i) => [name, cells[i]]))) };
}

describe("regionsTable", () => {
  it("gives a counted loss with its share, its margin and its hours", () => {
    const profile = Array.from({ length: 24 }, (_, hour) => hour / 100);
    const { rows } = table(
      [region("a-wind", { name: "A Wind" })],
      [record("a-wind", {
        profile, peakGW: 0.23, totalTWh: 0.0828, generationProfile: Array(24).fill(2), generationTotalTWh: 1.44,
        generationBasis: "measured-independent", sourceNote: 'Counted by the operator, "as is"',
      })],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      region_id: "a-wind", name: "A Wind", country: "ESP", latitude: "40", longitude: "0", kind: "wind",
      data_quality: "measured", confidence_tier: "T1a-live-tso", uncertainty_pct: "15",
      waste_gwh_30d: "82.8", peak_gw: "0.23", waste_twh_year: "", output_gwh_30d: "1440",
      output_basis: "measured-independent", waste_share_pct: "5.43735", source_status: "live", last_updated: FETCHED,
      source_note: 'Counted by the operator, "as is"', region_page: "https://everylastjoule.com/region/a-wind",
      built_at: "2026-12-26T06:00:00.000Z", profile_h00: "0", profile_h23: "0.23",
    });
  });

  it("leaves the loss blank where none is published, and still shows the output", () => {
    const unpublished = region("b-hydro", { tier: "estimated", kind: "hydro" });
    const zeros = { profile: Array(24).fill(0), peakGW: 0, totalTWh: 0, wasteStatus: "unpublished", confidenceTier: "T3-modelled" } as const;
    const { rows } = table([unpublished], [record("b-hydro", { ...zeros, generationTotalTWh: 4.2, generationBasis: "derived-from-generation" })]);
    expect(rows[0]).toMatchObject({
      data_quality: "unpublished", uncertainty_pct: "", waste_gwh_30d: "", peak_gw: "", waste_share_pct: "",
      profile_h00: "", profile_h12: "", output_gwh_30d: "4200",
    });
    // The zero of a grid whose output is not collected is no finding either.
    const marker = record("b-hydro", { ...zeros, generationTotalTWh: 0, annualGeneration: { twh: 155.4, year: 2025 } });
    expect(table([unpublished], [marker]).rows[0]).toMatchObject({
      output_gwh_30d: "", output_basis: "", output_twh_year: "155.4", output_year: "2025", output_year_area: "country",
    });
    const scotland = record("a-wind", { annualGeneration: { twh: 25.16, year: 2025, partOfCountry: true } });
    expect(table([region("a-wind")], [scotland]).rows[0]).toMatchObject({ output_twh_year: "25.16", output_year_area: "region" });
  });

  it("gives no date to a row without data, nor the stand-in for a date that is not known", () => {
    const nothing = { profile: Array(24).fill(0), peakGW: 0, totalTWh: 0, wasteStatus: "unpublished", confidenceTier: "T3-modelled", generationTotalTWh: 0 } as const;
    const dateOf = (over: Partial<RegionData>) => table([region("h-hydro", { tier: "estimated", kind: "hydro" })], [record("h-hydro", over)]).rows[0].last_updated;
    expect(dateOf(nothing)).toBe("");
    expect(dateOf({ ...nothing, generationTotalTWh: 4.2, lastUpdated: "2026-11" })).toBe("2026-11");
    expect(dateOf({ confidenceTier: "T3-modelled", lastUpdated: UNKNOWN_TIME, lastSuccessAt: UNKNOWN_TIME })).toBe("");
    expect(dateOf({ confidenceTier: "T3-modelled", lastUpdated: "2010", lastSuccessAt: "2010-01-01T00:00:00.000Z" })).toBe("2010");
  });

  it("keeps a counted zero", () => {
    const zero = record("c-solar", { profile: Array(24).fill(0), peakGW: 0, totalTWh: 0, wasteStatus: "measured-zero" });
    expect(table([region("c-solar", { kind: "solar" })], [zero]).rows[0]).toMatchObject({
      data_quality: "measured", waste_gwh_30d: "0", peak_gw: "0", profile_h12: "0",
    });
  });

  it("gives a share only where the loss is counted apart from the output", () => {
    const rate = record("d-wind", { confidenceTier: "T3-modelled", generationTotalTWh: 3.6, generationBasis: "derived-from-generation", annualWasteTWh: 4 });
    expect(table([region("d-wind", { tier: "estimated" })], [rate]).rows[0]).toMatchObject({
      data_quality: "estimated", waste_twh_year: "4", output_gwh_30d: "3600", waste_share_pct: "",
    });
  });

  it("shows what the site shows: an estimate has no solar loss at night, and the records stay as they are", () => {
    // 2.6 GWh a day, of which the 13 daylight hours have half.
    const profile = Array.from({ length: 24 }, (_, hour) => (hour === 0 ? 0.3 : 0.1));
    const solar = record("e-solar", { profile, peakGW: 0.3, confidenceTier: "T3-modelled" });
    const { rows } = table([region("e-solar", { kind: "solar", tier: "estimated" })], [solar]);
    expect(rows[0]).toMatchObject({ peak_gw: "0.2", profile_h00: "0", profile_h12: "0.2" });
    expect(solar.peakGW).toBe(0.3);
  });

  it("keeps the row of a region without data, and names it", () => {
    const { rows, missing } = table([region("f-wind"), region("g-wind")], [record("g-wind")]);
    expect(missing).toEqual(["f-wind"]);
    expect(rows[0]).toMatchObject({ region_id: "f-wind", confidence_tier: "T1a-live-tso", waste_gwh_30d: "", source_status: "missing" });
  });

  it("orders the rows as the list of regions does: by country, then name", () => {
    const { rows } = table(
      [region("x", { name: "Z Wind" }), region("y", { name: "A Wind" }), region("z", { name: "B Wind", country: "AUS" })],
      [record("x"), record("y"), record("z")],
    );
    expect(rows.map((row) => row.region_id)).toEqual(["z", "y", "x"]);
  });

  it("starts with a byte-order mark, so that Excel reads the accents", () => {
    expect(regionsTable(new Map(), [region("são-paulo", { name: "São Paulo" })], NOW).csv).toMatch(/^\uFEFFregion_id,name,[^]*São Paulo/);
  });
});

describe("recordsById", () => {
  it("reads one record, or the records under a file's keys, and skips the rest", () => {
    const records = recordsById([record("a"), { wind: record("b"), solar: record("c") }, { years: [2025] }, [1, 2], null, "text"]);
    expect([...records.keys()]).toEqual(["a", "b", "c"]);
  });

  it("takes the newer of two records of one region, wherever it comes", () => {
    const older = record("a", { lastSuccessAt: "2026-12-01T00:00:00.000Z" });
    const newer = record("a", { lastSuccessAt: "2026-12-20T00:00:00.000Z" });
    expect(recordsById([older, newer]).get("a")).toBe(newer);
    expect(recordsById([newer, older]).get("a")).toBe(newer);
  });
});

describe("publishRegionsTable", () => {
  const siteWith = (files: Record<string, unknown>) => {
    const root = mkdtempSync(join(tmpdir(), "elj-table-"));
    const data = join(root, "dist", "_file", "data");
    mkdirSync(data, { recursive: true });
    for (const [name, content] of Object.entries(files)) writeFileSync(join(data, name), JSON.stringify(content));
    return root;
  };

  it("writes the table of the data files that the pages read", () => {
    const root = siteWith({ "a-wind.1a2b3c4d.json": record("a-wind"), "anchor.5e6f7a8b.json": { twh: 1 } });
    expect(publishRegionsTable(root, [region("a-wind"), region("b-wind")], NOW)).toBe(
      "published 2 regions to dist/regions.csv; no data for b-wind",
    );
    expect(readFileSync(join(root, "dist", "regions.csv"), "utf8")).toContain("a-wind,a-wind,ESP,40,0,wind,measured");
  });

  it("writes nothing without a build", () => {
    const root = mkdtempSync(join(tmpdir(), "elj-table-"));
    expect(publishRegionsTable(root, [region("a-wind")], NOW)).toMatch(/did the build run/);
    expect(existsSync(join(root, "dist"))).toBe(false);
  });
});

it("dataset/SCHEMA.md describes every column, in the table's order", () => {
  const schema = readFileSync(join(__dirname, "..", "dataset", "SCHEMA.md"), "utf8");
  const section = schema.split(/^## /m).find((part) => part.startsWith("Table of all regions"));
  const documented = [...(section ?? "").matchAll(/^\| `([a-z0-9_]+)`(?: … `profile_h23`)? \|/gm)].map((match) => match[1]);
  const hours = Array.from({ length: 23 }, (_, i) => `profile_h${String(i + 1).padStart(2, "0")}`);
  expect([...documented, ...hours]).toEqual(REGIONS_TABLE_COLUMNS);
});
