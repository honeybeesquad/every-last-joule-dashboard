import { fetchText } from "../lib/fetch.js";
import { parseDelimitedRows } from "../lib/csv.js";
import {
  latestCompleteUtcDayProfileGW,
  peakGW,
  timeOfDayAverageGW,
  totalTWh30d,
} from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import { splitRegion } from "../lib/split-region.js";
import { applyUncertainty } from "../lib/uncertainty.js";
import type { CurtailmentPoint, RegionData } from "../lib/types.js";
import { pathToFileURL } from "url";

/**
 * Eskom (South Africa) renewable curtailment loader.
 *
 * Source: Eskom Data Portal — Total Hourly Renewable Generation CSV.
 * Columns: Wind, PV (utility solar), CSP (concentrated solar thermal),
 * Other_RE. Each is hourly MW of generation; the split output emits wind
 * and PV+CSP children and applies one curtailment rate to each emitted fuel
 * independently.
 *
 * The rate is what the grid company (NTCSA) counted as excess energy, over the
 * output: 2,580 GWh from January to September 2026 (Medium-Term System Adequacy
 * Outlook 2027-2036, p. 66), against nine twelfths of the 18,405 GWh of wind and
 * solar in Eskom's year to March 2026 (performance report, p. 8). "Renewable
 * energy that cannot be absorbed is recorded as excess energy" (outlook, p. 18).
 * It has no split by fuel. In all of 2024 it was 307 GWh, so the rate needs a
 * new look with every outlook.
 *
 * The 12% used until 2026-12-25 cited 4,363 GWh of curtailment in 2024, which the
 * outlook it named does not contain.
 *
 * Per-fuel split (Pattern-PF, PR #19): the CSV has separate Wind and
 * PV+CSP columns. These are tracked independently so south-africa-solar
 * (PV + CSP) and south-africa-wind (Wind) appear at distinct centroids
 * and in the correct hotspot columns. CSP is grouped with PV as solar
 * (both are solar thermal technologies). The rate is applied to each
 * fuel's generation before summing into the curtailment proxy, preserving
 * the correct proportional split between solar and wind curtailment.
 */

const ESKOM_PAGE_URL = "https://www.eskom.co.za/dataportal/renewables-performance/total-hourly-renewable-generation/";
/** 18.7% of the output. */
const CURTAILMENT_RATE = 2580 / (0.75 * 18_405);

export interface EskomPageMeta {
  title: string;
  /** URL scraped from the portal page, or "" if no CSV link was found. */
  csvUrl: string;
}

function absoluteUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  return new URL(url, ESKOM_PAGE_URL).toString();
}

export function parseEskomDataPortal(html: string): EskomPageMeta {
  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  if (!titleMatch) throw new Error("Eskom data portal missing <title>");
  const csvMatch = html.match(/https?:\/\/[^"'<> ]+Total_Hourly_Generation\.csv|\/dataportal\/wp-content\/uploads\/[^"'<> ]+Total_Hourly_Generation\.csv/i);
  return {
    title: titleMatch[1].trim(),
    csvUrl: csvMatch ? absoluteUrl(csvMatch[0].replace(/&amp;/g, "&")) : "",
  };
}

/**
 * The Eskom data portal page's own link to the current CSV goes stale
 * (observed 2026-08-19: portal linked .../2026/07/... which 404s while the
 * live file had already rolled to .../2026/08/...). Build an ordered,
 * deduplicated list of candidates: the scraped URL first (if any), then the
 * predictable `uploads/YYYY/MM/Total_Hourly_Generation.csv` path for the
 * current UTC month and the preceding `monthsBack` months, so a stale portal
 * link or an early-month rollover doesn't take the loader down.
 */
export function buildEskomCsvCandidates(
  scrapedUrl: string,
  now: Date = new Date(),
  monthsBack = 3,
): string[] {
  const candidates: string[] = [];
  if (scrapedUrl) candidates.push(scrapedUrl);

  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  for (let back = 0; back <= monthsBack; back++) {
    const d = new Date(Date.UTC(year, month - back, 1));
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    candidates.push(
      `https://www.eskom.co.za/dataportal/wp-content/uploads/${d.getUTCFullYear()}/${mm}/Total_Hourly_Generation.csv`,
    );
  }

  return Array.from(new Set(candidates));
}

function parseNumber(value: string | undefined): number {
  const n = Number((value ?? "").replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
}

export interface EskomParsed {
  windPoints: CurtailmentPoint[];
  solarPoints: CurtailmentPoint[];
  windMwhTotal: number;
  solarMwhTotal: number;
}

export function parseEskomTotalHourlyGeneration(csv: string): EskomParsed {
  const rows = parseDelimitedRows(csv);
  const windByTs = new Map<string, number>();
  const solarByTs = new Map<string, number>();
  let windMwhTotal = 0;
  let solarMwhTotal = 0;

  for (const row of rows) {
    const timestamp = row["Date Time Hour Beginning"];
    if (!timestamp) continue;
    const utcTimestamp = new Date(`${timestamp.replace(" ", "T")}+02:00`).toISOString();

    const windMw = Math.max(0, parseNumber(row.Wind));
    const pvMw = Math.max(0, parseNumber(row.PV));
    const cspMw = Math.max(0, parseNumber(row.CSP));

    if (windMw <= 0 && pvMw <= 0 && cspMw <= 0) continue;

    const windCurtMw = windMw * CURTAILMENT_RATE;
    const solarCurtMw = (pvMw + cspMw) * CURTAILMENT_RATE;

    windByTs.set(utcTimestamp, (windByTs.get(utcTimestamp) ?? 0) + windCurtMw);
    solarByTs.set(utcTimestamp, (solarByTs.get(utcTimestamp) ?? 0) + solarCurtMw);
    windMwhTotal += windCurtMw;
    solarMwhTotal += solarCurtMw;
  }

  const windPoints: CurtailmentPoint[] = Array.from(windByTs.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([utcTimestamp, mw]) => ({ utcTimestamp, mw, intervalHours: 1 }));

  const solarPoints: CurtailmentPoint[] = Array.from(solarByTs.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([utcTimestamp, mw]) => ({ utcTimestamp, mw, intervalHours: 1 }));

  return { windPoints, solarPoints, windMwhTotal, solarMwhTotal };
}

/**
 * A candidate is "current" once its newest non-zero point is within this
 * many days of "now" — the short-circuit accepts it immediately instead of
 * fetching the rest. Eskom's CSV is hourly and pre-filled to month end with
 * zero rows (see parseEskomTotalHourlyGeneration's zero-row skip), so a
 * genuinely up-to-date file's newest real point is normally at most a few
 * hours old. 3 days covers ordinary publish lag plus one missed daily
 * refresh, while still being tight enough that a month-old stale portal
 * link (the entire premise of this loader) cannot pass as current.
 */
const FRESHNESS_SHORT_CIRCUIT_DAYS = 3;

function newestPointTimestamp(parsed: EskomParsed): string | undefined {
  let newest: string | undefined;
  for (const p of [...parsed.windPoints, ...parsed.solarPoints]) {
    if (!newest || p.utcTimestamp > newest) newest = p.utcTimestamp;
  }
  return newest;
}

export interface EskomResolution {
  url: string;
  parsed: EskomParsed;
  /** ISO timestamp of the newest non-zero point across wind + solar. */
  newestTimestamp: string;
}

/**
 * Evaluate candidate CSV URLs and pick the one whose data is freshest,
 * rather than the first that merely parses. A stale-but-reachable portal
 * link that still resolves to a real (older) file must not beat a fresher
 * computed-month candidate — see the module-level PR discussion: a
 * partially-working upstream is worse than a dead one, because the failure
 * path never runs and the loader would silently serve month-old data as
 * "live" (mirrors the Colombia XM-vs-relay fix, PR #622).
 *
 * Cost control: candidates are tried in order and a candidate whose newest
 * point is within FRESHNESS_SHORT_CIRCUIT_DAYS of `now` is accepted
 * immediately, without fetching the remaining candidates — the common case
 * (first/scraped candidate is current) costs exactly one fetch. Only when
 * no candidate is "current enough" do we fall through the whole list and
 * take the freshest of whatever parsed successfully.
 *
 * `fetchFn` is injectable so this is testable without live network access;
 * it defaults to the real `fetchText`. Throws (does not silently succeed)
 * if every candidate fails to parse to at least one usable point, so
 * `withFallback` still degrades honestly.
 */
export async function resolveEskomCsv(
  candidates: string[],
  fetchFn: (url: string) => Promise<string> = (url) => fetchText(url, { timeoutMs: 45000, retries: 1 }),
  now: Date = new Date(),
): Promise<EskomResolution> {
  const errors: string[] = [];
  let best: EskomResolution | undefined;

  for (const url of candidates) {
    let csv: string;
    try {
      csv = await fetchFn(url);
    } catch (err) {
      errors.push(`${url}: ${err instanceof Error ? err.message : String(err)}`);
      continue;
    }

    const parsed = parseEskomTotalHourlyGeneration(csv);
    const newestTimestamp = newestPointTimestamp(parsed);
    if (!newestTimestamp) {
      errors.push(`${url}: parsed but no usable (non-zero) points`);
      continue;
    }

    if (!best || newestTimestamp > best.newestTimestamp) {
      best = { url, parsed, newestTimestamp };
    }

    const ageMs = now.getTime() - new Date(newestTimestamp).getTime();
    if (ageMs <= FRESHNESS_SHORT_CIRCUIT_DAYS * 24 * 60 * 60 * 1000) {
      console.warn(
        `south-africa loader: candidate ${url} is current (newest point ${newestTimestamp}, within ${FRESHNESS_SHORT_CIRCUIT_DAYS}d) — accepting without trying remaining candidates`,
      );
      return best;
    }
  }

  if (best) {
    console.warn(
      `south-africa loader: no candidate within the ${FRESHNESS_SHORT_CIRCUIT_DAYS}d freshness short-circuit; used freshest of ${candidates.length} candidate(s): ${best.url} (newest point ${best.newestTimestamp})`,
    );
    return best;
  }

  throw new Error(
    `Eskom CSV unresolved after ${candidates.length} candidate(s): ${errors.join("; ")}`,
  );
}

/**
 * Fetch the Eskom portal page and scrape its CSV link. The portal page
 * itself is not load-bearing for this loader — if it's unreachable, times
 * out, or comes back reskinned without a <title> (parseEskomDataPortal
 * throws), we still have four perfectly good computed candidates from
 * buildEskomCsvCandidates("") for resolveEskomCsv to try. So this never
 * throws: on any failure it logs the reason to stderr and resolves to "",
 * letting the caller fall through to computed-only candidates.
 * `fetchPageFn` is injectable so this is testable without live network
 * access; it defaults to the real portal fetch.
 */
export async function scrapeEskomCsvUrl(
  fetchPageFn: () => Promise<string> = () => fetchText(ESKOM_PAGE_URL, { timeoutMs: 45000, retries: 1 }),
): Promise<string> {
  try {
    const html = await fetchPageFn();
    return parseEskomDataPortal(html).csvUrl;
  } catch (err) {
    console.warn(
      `south-africa loader: portal page fetch/parse failed, falling back to computed candidates only: ${err instanceof Error ? err.message : String(err)}`,
    );
    return "";
  }
}

function trailingPoints(points: CurtailmentPoint[], days = 30): CurtailmentPoint[] {
  const sorted = [...points].sort((a, b) => a.utcTimestamp.localeCompare(b.utcTimestamp));
  const latest = sorted.at(-1);
  if (!latest) return [];
  const cutoff = new Date(new Date(latest.utcTimestamp).getTime() - days * 24 * 3600 * 1000);
  return sorted.filter((point) => new Date(point.utcTimestamp) >= cutoff);
}

function buildRegion(
  regionId: "south-africa-solar" | "south-africa-wind",
  points: CurtailmentPoint[],
  fuel: "solar" | "wind",
  lastUpdated: string,
): RegionData {
  const base: RegionData = {
    regionId,
    profile: timeOfDayAverageGW(points),
    latestProfile: latestCompleteUtcDayProfileGW(points),
    totalTWh: totalTWh30d(points),
    peakGW: peakGW(points),
    lastUpdated,
    lastSuccessAt: lastUpdated,
    sourceNote:
      `Eskom Data Portal: hourly ${fuel === "solar" ? "PV and CSP" : "wind"} output × ${(CURTAILMENT_RATE * 100).toFixed(1)}%, ` +
      "the excess energy of January to September 2026 over the output (NTCSA, Medium-Term System Adequacy Outlook 2027-2036: 2,580 GWh of wind and solar together)",
    fuelShare: { [fuel]: 1 },
  };
  return applyUncertainty(base, { regionTier: "live" });
}

function isRegionData(value: unknown): value is RegionData {
  return typeof value === "object" && value !== null
    && typeof (value as RegionData).regionId === "string"
    && Array.isArray((value as RegionData).profile);
}

function forceFuel(data: RegionData, fuel: "solar" | "wind"): RegionData {
  return { ...data, fuelShare: { [fuel]: 1 } };
}

function normalizeCachedSouthAfrica(cached: unknown): Record<string, RegionData> {
  if (isRegionData(cached)) {
    const solar = cached.fuelShare?.solar ?? 0.45;
    const wind = cached.fuelShare?.wind ?? 0.55;
    return {
      "south-africa-solar": forceFuel(splitRegion(cached, "south-africa-solar", solar, "Legacy South Africa aggregate cache split by prior solar share"), "solar"),
      "south-africa-wind": forceFuel(splitRegion(cached, "south-africa-wind", wind, "Legacy South Africa aggregate cache split by prior wind share"), "wind"),
    };
  }
  return cached as Record<string, RegionData>;
}

const run = async (): Promise<Record<string, RegionData>> => {
  const scrapedUrl = await scrapeEskomCsvUrl();
  const candidates = buildEskomCsvCandidates(scrapedUrl);
  const { url: resolvedUrl, parsed, newestTimestamp } = await resolveEskomCsv(candidates);
  console.warn(`south-africa loader: resolved CSV at ${resolvedUrl} (newest point ${newestTimestamp}; ${candidates.length} candidate(s) considered)`);
  const { windPoints, solarPoints } = parsed;

  const wind30d = trailingPoints(windPoints);
  const solar30d = trailingPoints(solarPoints);

  if (wind30d.length === 0 && solar30d.length === 0) {
    throw new Error("Eskom Total_Hourly_Generation CSV contained no renewable points");
  }

  const lastUpdated = [...wind30d, ...solar30d].at(-1)?.utcTimestamp ?? new Date().toISOString();

  const out: Record<string, RegionData> = {};
  if (wind30d.length > 0) {
    out["south-africa-wind"] = buildRegion("south-africa-wind", wind30d, "wind", lastUpdated);
  }
  if (solar30d.length > 0) {
    out["south-africa-solar"] = buildRegion("south-africa-solar", solar30d, "solar", lastUpdated);
  }
  return out;
};

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  withFallback<Record<string, RegionData>>("south-africa", run, {
    tagLive: (r) => {
      const tagged: Record<string, RegionData> = {};
      for (const [k, v] of Object.entries(r)) tagged[k] = { ...v, sourceStatus: "live" as const };
      return tagged;
    },
    tagCached: (c) => {
      const tagged: Record<string, RegionData> = {};
      for (const [k, v] of Object.entries(normalizeCachedSouthAfrica(c))) tagged[k] = { ...v, sourceStatus: "cached" as const };
      return tagged;
    },
  })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("south-africa loader failed", err);
      process.exit(1);
    });
}
