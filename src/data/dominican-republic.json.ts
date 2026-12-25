/**
 * Dominican Republic: the wind and solar output that the grid did not take, and
 * the whole system's output by the hour (OC SENI GetGeneracionReprogramadaJSon:
 * PROGRAMADO / GENERACION / DESVIACION).
 *
 * The system's coordinator (OC) counts the lost energy in its monthly reports but
 * has no feed of it, so the volume is typed in here as the press quotes it. A
 * window of 30 days has an even share, in the shape of a typical solar day: the
 * cuts come when wind and solar output is highest, and most of the plants are
 * solar.
 *
 * OC splits neither figure by fuel. Both are on dominican-republic, where the
 * lost energy is divided by capacity, and dominican-republic-wind stays a grid
 * marker.
 */

import { pathToFileURL } from "url";
import { mapWithConcurrency } from "../lib/concurrency.js";
import { fetchJSON } from "../lib/fetch.js";
import { withFallback } from "../lib/resilient.js";
import { solarProfile } from "../lib/typical-profiles.js";
import type { CurtailmentPoint, RegionData } from "../lib/types.js";
import { applyUncertainty } from "../lib/uncertainty.js";
import { unpublishedEmptyRegion, unpublishedGenerationRegion, withEstimatedWaste } from "../lib/waste-status.js";

const SYSTEM_ID = "dominican-republic";
const WIND_ID = "dominican-republic-wind";
const AST_OFFSET_HOURS = 4;
const DAYS = 14;
const OC_URL =
  "https://apps.oc.org.do/wsOCWebsiteChart/Service.asmx/GetGeneracionReprogramadaJSon";
/** January to September 2026: 319.5 GWh to May, then 58.4, 85, 60.6 and 22.5 a month (docs/data-source-log.md). */
const LOST_GWH = 546;
const LOST_DAYS = 273;
const SOLAR_NOON_UTC = 16.7;
/** Capacity in June 2026 (docs/data-source-log.md). */
const SOLAR_MW = 1700;
const WIND_MW = 482;
const NOTE =
  "OC's monthly reports, as the press quotes them: 546 GWh of wind and solar output lost in January to September 2026. " +
  "An estimate for the last 30 days, at that rate and in the shape of a typical solar day, divided between wind and solar by capacity. " +
  "Generation is OC's hourly output of the whole system, not only wind and solar.";

export interface OcGenerationRow {
  FECHA: string;
  PERIODO: number;
  PROGRAMADO: number;
  /** null for hours of the current day that OC has not measured yet. */
  GENERACION: number | null;
  DESVIACION: number | null;
}

export function parseOcGeneration(payload: { GetGeneracionReprogramada?: OcGenerationRow[] }): CurtailmentPoint[] {
  const rows = payload.GetGeneracionReprogramada ?? [];
  const byTs = new Map<string, number>();
  for (const row of rows) {
    const m = String(row.FECHA).match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2})/);
    if (!m) continue;
    const utc = Date.UTC(
      Number(m[1]),
      Number(m[2]) - 1,
      Number(m[3]),
      Number(m[4]) + AST_OFFSET_HOURS,
      0,
      0,
    );
    // Number(null) is 0, which would publish an unmeasured hour as zero output.
    if (row.GENERACION == null) continue;
    const mw = Number(row.GENERACION);
    if (!Number.isFinite(mw) || mw < 0) continue;
    byTs.set(new Date(utc).toISOString(), mw);
  }
  return Array.from(byTs.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([utcTimestamp, mw]) => ({ utcTimestamp, mw }));
}

export function buildDominicanFromOcJson(
  payloads: { GetGeneracionReprogramada?: OcGenerationRow[] }[],
): Record<string, RegionData> {
  const points = mergeHourly(payloads.flatMap((p) => parseOcGeneration(p)));
  if (points.length < 24) {
    throw new Error(`OC SENI returned ${points.length} hourly rows, need 24`);
  }
  const system = withEstimatedWaste(
    unpublishedGenerationRegion(SYSTEM_ID, "mixed", points, NOTE),
    solarProfile(SOLAR_NOON_UTC, ((LOST_GWH / LOST_DAYS) * 365) / 1000),
    "anchor-implied",
  );
  const wind = applyUncertainty(
    unpublishedEmptyRegion(
      WIND_ID,
      "OC does not split its figures by fuel. The wind output that is lost is counted in dominican-republic.",
      points.at(-1)?.utcTimestamp,
    ),
    { regionTier: "estimated", profileKind: "wind" },
  );
  const fuelShare = { solar: SOLAR_MW / (SOLAR_MW + WIND_MW), wind: WIND_MW / (SOLAR_MW + WIND_MW) };
  return { [SYSTEM_ID]: { ...system, fuelShare }, [WIND_ID]: { ...wind, sourceProvenance: "official-lead" } };
}

function mergeHourly(points: CurtailmentPoint[]): CurtailmentPoint[] {
  const map = new Map<string, number>();
  for (const p of points) map.set(p.utcTimestamp, p.mw);
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([utcTimestamp, mw]) => ({ utcTimestamp, mw }));
}

function ocFechaParams(now = new Date()): string[] {
  const ast = new Date(now.getTime() - AST_OFFSET_HOURS * 3_600_000);
  const out: string[] = [];
  for (let back = 0; back < DAYS; back++) {
    const d = new Date(Date.UTC(ast.getUTCFullYear(), ast.getUTCMonth(), ast.getUTCDate() - back));
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(d.getUTCDate()).padStart(2, "0");
    out.push(`${mm}/${dd}/${d.getUTCFullYear()}`);
  }
  return out;
}

async function fetchOneDay(fecha: string): Promise<{ GetGeneracionReprogramada?: OcGenerationRow[] } | null> {
  const url = `${OC_URL}?Fecha=${encodeURIComponent(fecha)}`;
  try {
    return await fetchJSON(url, {
      timeoutMs: 10000,
      retries: 1,
      headers: { "user-agent": "Mozilla/5.0", accept: "application/json" },
    });
  } catch {
    return null;
  }
}

async function run(): Promise<Record<string, RegionData>> {
  const payloads = (await mapWithConcurrency(ocFechaParams(), 4, fetchOneDay)).filter(
    (p): p is { GetGeneracionReprogramada?: OcGenerationRow[] } => p != null,
  );
  if (payloads.length < 1) throw new Error("OC SENI: no daily JSON fetched");
  return buildDominicanFromOcJson(payloads);
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  // Not "dominican": the live site's copy of that name has no lost energy, and a failed fetch would bring it back.
  withFallback<Record<string, RegionData>>("dominican-republic", () => run(), {
    regionTier: "estimated" as const,
    tagLive: (r) => r,
    tagCached: (c) => c as Record<string, RegionData>,
  })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("dominican-republic loader failed", err);
      process.exit(1);
    });
}

export const buildDominicanData = run;
