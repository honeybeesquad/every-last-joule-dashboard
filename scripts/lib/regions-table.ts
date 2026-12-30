/**
 * One flat table of every region: what it is, what it loses, how good that
 * figure is and where it comes from. The build publishes it at /regions.csv
 * (scripts/build/publish-regions-table.ts), so that nobody has to read
 * src/lib/regions.ts and some hundred JSON files of different shapes.
 *
 * Its columns are described in dataset/SCHEMA.md, and tests/regions-table.test.ts
 * compares the two. A column that the archive of the builds has too
 * (scripts/append_history.py) keeps its name.
 */

import { UNKNOWN_TIME } from "../../src/lib/freshness.js";
import { curtailmentShare } from "../../src/lib/generation-share.js";
import { finalizeRegionData } from "../../src/lib/region-data-finalize.js";
import { pageQuality } from "../../src/lib/region-labels.js";
import { qualityBucket } from "../../src/lib/region-quality.js";
import type { Region, RegionData } from "../../src/lib/types.js";
import { deriveTier, envelopeFraction } from "../../src/lib/uncertainty.js";
import { wasteStatusOf } from "../../src/lib/waste-status.js";

export const REGIONS_TABLE_PATH = "regions.csv";

const REGION_PAGE = "https://everylastjoule.com/region/";

type Cell = string | number | undefined;
type Quality = "measured" | "anchored" | "estimated" | "unpublished";

/** How good the waste figure is, in the site's words. Without a figure: "unpublished". */
function qualityOf(region: Region, data: RegionData | undefined): Quality {
  const unpublished = data ? wasteStatusOf(data) === "unpublished" : pageQuality(region) === "none";
  return unpublished ? "unpublished" : qualityBucket(region, data);
}

/** The record where it has a waste figure. Without one its zeros are no finding, so its cells stay blank. */
const withFigure = (region: Region, data?: RegionData) =>
  data && qualityOf(region, data) !== "unpublished" ? data : undefined;

const tierOf = (region: Region, data?: RegionData) =>
  data?.confidenceTier ?? deriveTier({ regionTier: region.tier });

const gwh = (twh?: number) => (twh === undefined ? undefined : twh * 1000);

/** The output over the 30 days. A grid whose output is not collected has zeros there, which are no finding. */
const outputTWh = (data?: RegionData) => ((data?.generationTotalTWh ?? 0) > 0 ? data!.generationTotalTWh : undefined);

/**
 * The date of the newest data. Without a figure and without an output there is
 * no data: such a record's date is the build's own. `lastSuccessAt` is not in
 * the table, because it is not always a reading: where a figure comes from a
 * document, it is the document's date or the build's.
 */
function dataDate(region: Region, data?: RegionData): string | undefined {
  if (!withFigure(region, data) && outputTWh(data) === undefined) return undefined;
  return data?.lastUpdated === UNKNOWN_TIME ? undefined : data?.lastUpdated;
}

type Column = [name: string, value: (region: Region, data: RegionData | undefined, builtAt: string) => Cell];

const COLUMNS: Column[] = [
  ["region_id", (r) => r.id],
  ["name", (r) => r.name],
  ["country", (r) => r.country],
  ["latitude", (r) => r.lat],
  ["longitude", (r) => r.lon],
  ["kind", (r) => r.kind],
  ["data_quality", (r, d) => qualityOf(r, d)],
  ["confidence_tier", (r, d) => tierOf(r, d)],
  ["uncertainty_pct", (r, d) => withFigure(r, d) && envelopeFraction(tierOf(r, d), r.id) * 100],
  ["waste_gwh_30d", (r, d) => gwh(withFigure(r, d)?.totalTWh)],
  ["peak_gw", (r, d) => withFigure(r, d)?.peakGW],
  // Also without a figure for the 30 days: India's other cuts are only published for a half of the year.
  ["waste_twh_year", (_, d) => d?.annualWasteTWh],
  ["output_gwh_30d", (_, d) => gwh(outputTWh(d))],
  ["output_basis", (_, d) => (outputTWh(d) === undefined ? undefined : d?.generationBasis)],
  ["waste_share_pct", (r, d) => {
    const share = curtailmentShare(withFigure(r, d));
    return share === null ? undefined : share * 100;
  }],
  ["output_twh_year", (_, d) => d?.annualGeneration?.twh],
  ["output_year", (_, d) => d?.annualGeneration?.year],
  ["output_year_area", (_, d) => d?.annualGeneration && (d.annualGeneration.partOfCountry ? "region" : "country")],
  ["source_status", (_, d) => (d ? d.sourceStatus : "missing")],
  ["last_updated", (r, d) => dataDate(r, d)],
  ["source_provenance", (r, d) => d?.sourceProvenance ?? r.sourceProvenance],
  ["source", (r) => r.source],
  ["source_url", (r) => r.sourceUrl],
  ["source_note", (_, d) => d?.sourceNote],
  ["region_page", (r) => REGION_PAGE + encodeURIComponent(r.id)],
  ["built_at", (_r, _d, builtAt) => builtAt],
  ...Array.from({ length: 24 }, (_, hour): Column =>
    [`profile_h${String(hour).padStart(2, "0")}`, (r, d) => withFigure(r, d)?.profile[hour]]),
];

export const REGIONS_TABLE_COLUMNS: readonly string[] = COLUMNS.map(([name]) => name);

function cellText(value: Cell): string {
  if (value === undefined || value === null) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(Number(value.toPrecision(6))) : "";
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

export interface RegionsTable {
  /** UTF-8 with a byte-order mark, without which Excel misreads the accents. */
  csv: string;
  rows: number;
  /** Regions that no record was found for. Their figures are blank. */
  missing: string[];
}

/**
 * The regions' records as the site shows them: the loaders' records by region
 * id, after the site's own last steps. The given records stay as they are.
 */
export function siteData(records: ReadonlyMap<string, RegionData>, regions: readonly Region[]): Record<string, RegionData> {
  return finalizeRegionData(
    Object.fromEntries(regions.flatMap(({ id }) => (records.has(id) ? [[id, { ...records.get(id)! }]] : []))),
    regions,
  );
}

/**
 * The table, in the order of the site's list of regions: by country, then name.
 * `records` holds the loaders' records by region id. A row has the figures that
 * the site shows.
 */
export function regionsTable(
  records: ReadonlyMap<string, RegionData>,
  regions: readonly Region[],
  builtAt: Date,
): RegionsTable {
  const data = siteData(records, regions);
  const lines = [...regions]
    .sort((a, b) => a.country.localeCompare(b.country, "en") || a.name.localeCompare(b.name, "en"))
    .map((region) => COLUMNS.map(([, value]) => cellText(value(region, data[region.id], builtAt.toISOString()))).join(","));
  return {
    csv: `\uFEFF${[REGIONS_TABLE_COLUMNS.join(","), ...lines].join("\r\n")}\r\n`,
    rows: lines.length,
    missing: regions.filter(({ id }) => !data[id]).map(({ id }) => id),
  };
}

function isRecord(value: unknown): value is RegionData {
  const record = value as Partial<RegionData> | null;
  return typeof record === "object" && record !== null && typeof record.regionId === "string" && Array.isArray(record.profile);
}

/** The region records in a data file: the file itself, or the values under its keys. */
function recordsIn(payload: unknown): RegionData[] {
  if (isRecord(payload)) return [payload];
  return typeof payload === "object" && payload !== null ? Object.values(payload).filter(isRecord) : [];
}

/** The records in the pages' data files, by region id. Of two with one id, the one that was read last from its source. */
export function recordsById(payloads: Iterable<unknown>): Map<string, RegionData> {
  const records = new Map<string, RegionData>();
  for (const payload of payloads) {
    for (const record of recordsIn(payload)) {
      const known = records.get(record.regionId);
      if (!known || (record.lastSuccessAt ?? "") > (known.lastSuccessAt ?? "")) records.set(record.regionId, record);
    }
  }
  return records;
}
