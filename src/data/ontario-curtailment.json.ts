/**
 * Wind and solar output that Ontario's grid operator (IESO) turned down, from its
 * hourly Generators Output and Capability Report.
 *
 * For every wind and solar plant of 20 MW or more the report has the output, and
 * the operator's forecast of it from the wind or sun and the plant's outages. The
 * report has no column for cuts, and the operator no longer publishes a count of
 * them. Studies of Ontario take the forecast less the output, and so does this row
 * (docs/data-source-log.md, "Ontario").
 *
 * In a single hour the forecast can be as wrong as a cut is large: when the wind
 * drops, it follows late. Over 30 days those errors cancel out. So the total is
 * the sum of all the differences, the negative ones too, and it is spread over the
 * hours in which the output was below the forecast.
 *
 * Replaces an assumed 4% of the wind output and 2% of the solar output.
 */

import { XMLParser } from "fast-xml-parser";
import { pathToFileURL } from "node:url";
import { fetchText } from "../lib/fetch.js";
import { thirtyDayWindow } from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import type { RegionData } from "../lib/types.js";
import { measuredWasteRegion } from "../lib/waste-status.js";

const REPORTS_URL = "https://reports-public.ieso.ca/public/GenOutputCapability";
const DAY_MS = 86_400_000;
/** The report of the day is renewed every hour. */
const STALE_AFTER_DAYS = 2;

const FUELS = ["wind", "solar"] as const;
type Fuel = (typeof FUELS)[number];

/** One hour of all the plants of a fuel that have both figures, in MW. */
export interface FuelHour {
  utcTimestamp: string;
  forecast: number;
  output: number;
}

interface HourMW {
  Hour?: number;
  EnergyMW?: number;
}

interface Generator {
  FuelType?: string;
  Outputs?: { Output?: HourMW[] };
  Capabilities?: { Capability?: HourMW[] };
}

const parser = new XMLParser({
  removeNSPrefix: true,
  isArray: (name) => ["Generator", "Output", "Capability"].includes(name),
});

/** Hour 1 is 00:00 to 01:00 Eastern Standard Time. The IESO keeps it all year, so the offset is UTC-5 in summer too. */
const hourStart = (day: string, hour: number) => new Date(Date.parse(`${day}T00:00:00-05:00`) + (hour - 1) * 3_600_000).toISOString();

function byHour(series: HourMW[] = []): Map<number, number> {
  return new Map(
    series.flatMap(({ Hour, EnergyMW }) =>
      typeof Hour === "number" && Hour >= 1 && Hour <= 24 && typeof EnergyMW === "number" ? [[Hour, EnergyMW] as const] : []),
  );
}

/** The wind and the solar plants in the report of one day. */
export function parseOntarioXml(xml: string): Record<Fuel, FuelHour[]> {
  const body = parser.parse(xml).IMODocument?.IMODocBody;
  const generators: Generator[] = body?.Generators?.Generator ?? [];
  const fuelHours = (fuel: Fuel): FuelHour[] => {
    const hours = new Map<number, FuelHour>();
    for (const generator of generators) {
      if (generator.FuelType !== fuel.toUpperCase()) continue;
      const forecast = byHour(generator.Capabilities?.Capability);
      for (const [hour, output] of byHour(generator.Outputs?.Output)) {
        if (!forecast.has(hour)) continue;
        const sum = hours.get(hour) ?? { utcTimestamp: hourStart(body.Date, hour), forecast: 0, output: 0 };
        sum.forecast += forecast.get(hour)!;
        sum.output += Math.max(0, output);
        hours.set(hour, sum);
      }
    }
    return [...hours.values()];
  };
  return { wind: fuelHours("wind"), solar: fuelHours("solar") };
}

/** The 30 days up to the newest hour. An hour can come twice: just after midnight the report of today is still yesterday's. */
export function buildOntarioRegion(fuel: Fuel, hours: FuelHour[], now: Date): RegionData {
  const once = [...new Map(hours.map((hour) => [hour.utcTimestamp, hour])).values()];
  const window = thirtyDayWindow(once.sort((a, b) => a.utcTimestamp.localeCompare(b.utcTimestamp)), `IESO ${fuel}`);
  const sum = (of: (hour: FuelHour) => number) => window.reduce((total, hour) => total + of(hour), 0);
  const [forecast, output] = [sum((hour) => hour.forecast), sum((hour) => hour.output)];
  const below = sum((hour) => Math.max(0, hour.forecast - hour.output));
  const share = below > 0 ? Math.max(0, forecast - output) / below : 0;
  const gwh = (mwh: number) => (mwh / 1000).toLocaleString("en", { maximumFractionDigits: mwh < 100_000 ? 1 : 0 });
  return measuredWasteRegion(
    `ontario-${fuel}`,
    window.map((hour) => ({ utcTimestamp: hour.utcTimestamp, mw: Math.max(0, hour.forecast - hour.output) * share })),
    `IESO, the grid operator: what it forecast for each ${fuel} plant from the weather and the plant's outages, less what the plant made. ` +
      `In the 30 days to ${window.at(-1)!.utcTimestamp.slice(0, 10)} that was ${gwh(forecast)} less ${gwh(output)} GWh. ` +
      "An estimate: the operator publishes no count of the cuts, and its forecast is not exact. " +
      "The total is spread over the hours with less output than forecast.",
    {
      now,
      staleAfterDays: STALE_AFTER_DAYS,
      generation: window.map((hour) => ({ utcTimestamp: hour.utcTimestamp, mw: hour.output })),
    },
  );
}

/** The report of each of the last 30 days, and the one of today up to the last hour. */
export async function loadOntario(now = new Date()): Promise<Record<string, RegionData>> {
  const names = ["PUB_GenOutputCapability"];
  for (let daysAgo = 1; daysAgo <= 30; daysAgo++) {
    // The day in Ontario's standard time, UTC-5.
    const day = new Date(now.getTime() - 5 * 3_600_000 - daysAgo * DAY_MS).toISOString().slice(0, 10);
    names.push(`PUB_GenOutputCapability_${day.replaceAll("-", "")}`);
  }
  const reports = await Promise.all(names.map(async (name) => {
    try {
      return parseOntarioXml(await fetchText(`${REPORTS_URL}/${name}.xml`));
    } catch (err) {
      console.warn(`IESO: ${name} skipped: ${(err as Error).message}`);
      return { wind: [], solar: [] };
    }
  }));
  return Object.fromEntries(FUELS.map((fuel) => {
    const region = buildOntarioRegion(fuel, reports.flatMap((report) => report[fuel]), now);
    return [region.regionId, region];
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Not "ontario": the live site's copy of that name has the assumed rates, and a failed fetch would bring them back.
  withFallback("ontario-curtailment", () => loadOntario(), { regionTier: "live" })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("ontario-curtailment loader failed", err);
      process.exit(1);
    });
}
