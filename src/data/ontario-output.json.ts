/**
 * Output of Ontario's wind and solar plants, from the grid operator's hourly report on
 * every plant of 20 MW or more. What it turns down is not published, so both rows carry
 * output and no waste.
 *
 * The report has no column for cuts, and its forecast does not show them: it follows the
 * output by an hour, and in the 30 days to 25 December 2026 it was 0.8% under it. The only
 * volume that was found is for wind: 1.3 TWh a year, the average of 2020 to 2023. The
 * surplus that caused those cuts has shrunk since (docs/data-source-log.md, "Ontario").
 *
 * Replaces output × 4% for wind and × 2% for solar, shares that no document has
 * (December 2026).
 */
import { pathToFileURL } from "node:url";
import { XMLParser } from "fast-xml-parser";
import { fetchText } from "../lib/fetch.js";
import { relayFreshness } from "../lib/freshness.js";
import { thirtyDayWindow } from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import type { CurtailmentPoint, RegionData } from "../lib/types.js";
import { unpublishedGenerationRegion } from "../lib/waste-status.js";

const REPORTS_URL = "https://reports-public.ieso.ca/public/GenOutputCapability";
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** The report of the day is renewed every hour. */
const STALE_AFTER_DAYS = 2;

const FUELS = ["wind", "solar"] as const;
type Fuel = (typeof FUELS)[number];

interface Generator {
  FuelType?: string;
  Outputs?: { Output?: Array<{ Hour?: number; EnergyMW?: number }> };
}

const parser = new XMLParser({
  removeNSPrefix: true,
  isArray: (name) => name === "Generator" || name === "Output",
});

/** The output of all wind plants, and of all solar plants, in each hour of one day's report. */
export function parseOntarioXml(xml: string): Record<Fuel, CurtailmentPoint[]> {
  const body = parser.parse(xml).IMODocument?.IMODocBody;
  // Hour 1 starts at midnight, Eastern Standard Time. The IESO keeps it all year, so the offset is UTC-5 in summer too.
  const midnight = Date.parse(`${body?.Date}T00:00:00-05:00`);
  const generators: Generator[] = body?.Generators?.Generator ?? [];
  const output = (fuel: Fuel): CurtailmentPoint[] => {
    const mwByHour = new Map<number, number>();
    for (const generator of generators) {
      if (generator.FuelType !== fuel.toUpperCase()) continue;
      for (const { Hour, EnergyMW } of generator.Outputs?.Output ?? []) {
        // An hour that the plant has not reported is there without a value.
        if (typeof Hour !== "number" || typeof EnergyMW !== "number") continue;
        mwByHour.set(Hour, (mwByHour.get(Hour) ?? 0) + Math.max(0, EnergyMW));
      }
    }
    return [...mwByHour].map(([hour, mw]) => ({ utcTimestamp: new Date(midnight + (hour - 1) * HOUR_MS).toISOString(), mw }));
  };
  return { wind: output("wind"), solar: output("solar") };
}

const NOTES: Record<Fuel, string> = {
  wind:
    "IESO, the grid operator: hourly output of Ontario's wind plants of 20 MW or more. Waste unpublished: the operator gives no count of what it " +
    "turns down. The Macdonald-Laurier Institute puts it at 1.3 TWh a year for 2020 to 2023, when there was more surplus power.",
  solar:
    "IESO, the grid operator: hourly output of Ontario's solar plants of 20 MW or more. Waste unpublished: the operator gives no count of what it turns down.",
};

/** Both rows from the reports, oldest first. Two reports can have the same hour, and the later one counts. */
export function buildOntarioOutput(reports: readonly Record<Fuel, CurtailmentPoint[]>[], now: Date): Record<string, RegionData> {
  return Object.fromEntries(FUELS.map((fuel) => {
    const regionId = `ontario-${fuel}`;
    const byHour = new Map(reports.flatMap((report) => report[fuel]).map((point) => [point.utcTimestamp, point]));
    const points = [...byHour.values()].sort((a, b) => a.utcTimestamp.localeCompare(b.utcTimestamp));
    const window = thirtyDayWindow(points, `IESO ${fuel}`);
    const stopped = relayFreshness(window.at(-1)!.utcTimestamp, now, STALE_AFTER_DAYS) === "degraded";
    return [regionId, {
      ...unpublishedGenerationRegion(regionId, fuel, window, NOTES[fuel]),
      ...(stopped && { sourceStatus: "degraded" as const }),
    }];
  }));
}

/** The report of each of the last 30 days, and the one of today up to the last full hour. */
const run = async (): Promise<Record<string, RegionData>> => {
  const now = new Date();
  const names = Array.from({ length: 30 }, (_, i) => {
    const day = new Date(now.getTime() - 5 * HOUR_MS - (30 - i) * DAY_MS).toISOString().slice(0, 10);
    return `PUB_GenOutputCapability_${day.replaceAll("-", "")}`;
  });
  const reports = await Promise.all([...names, "PUB_GenOutputCapability"].map(async (name) => {
    try {
      return parseOntarioXml(await fetchText(`${REPORTS_URL}/${name}.xml`, { timeoutMs: 45_000, retries: 1 }));
    } catch (err) {
      console.warn(`IESO: ${name} skipped: ${(err as Error).message}`);
      return { wind: [], solar: [] };
    }
  }));
  return buildOntarioOutput(reports, now);
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback<Record<string, RegionData>>("ontario-output", run, { regionTier: "estimated" })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("ontario-output loader failed", err);
      process.exit(1);
    });
}
