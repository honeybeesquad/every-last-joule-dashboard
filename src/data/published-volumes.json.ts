/**
 * Waste that a regulator, a grid operator or a plant owner counts by the month,
 * quarter or half-year and reports months later. None of these has a feed, so the
 * volumes are typed in here. docs/data-source-log.md has the reports.
 *
 * A region's last 30 days are therefore an estimate: each day has an even share
 * of the latest volume for its month, quarter or half-year. This December reads
 * as last December did until its own volume is out.
 */

import { pathToFileURL } from "node:url";
import { withFallback } from "../lib/resilient.js";
import { hydroProfile, overnightProfile, solarProfile } from "../lib/typical-profiles.js";
import type { RegionData } from "../lib/types.js";

const DAY_MS = 86_400_000;
const WINDOW_DAYS = 30;

/** GWh by month ("2025-12"), quarter ("2025-Q4") or half-year ("2025-H2"). */
type Volumes = Readonly<Record<string, number>>;

export interface PublishedWaste {
  /** The latest volume for every part of the year. A new one takes the place of the same part a year older. */
  gwh: Volumes;
  /** A day's loss in GW by UTC hour, for so many TWh a year. Even, unless given. */
  shape?: (annualTWh: number) => number[];
  note: string;
}

const ALBERTA_NOTE =
  "Alberta's Market Surveillance Administrator, quarterly reports: constrained intermittent generation, " +
  "output that the system operator limited because the grid could not carry it.";

const KOREA_NOTE = "Korea Power Exchange (KPX) and the energy ministry, in answers to members of the National Assembly:";

/** Geothermal is 392.36 of the 403.94 GWh that Kenya lost in the year to June 2026. The months are not split by source. */
const KENYA_GEOTHERMAL = 392.36 / 403.94;

export const PUBLISHED: Readonly<Record<string, PublishedWaste>> = {
  "alberta-wind": {
    gwh: { "2025-Q4": 715.4, "2026-Q1": 558.7, "2026-Q2": 604.9, "2026-Q3": 233.5 },
    note: ALBERTA_NOTE,
  },
  "alberta-solar": {
    gwh: { "2025-Q4": 13.6, "2026-Q1": 3.3, "2026-Q2": 37.1, "2026-Q3": 9.5 },
    shape: (annualTWh) => solarProfile(19.5, annualTWh),
    note: `${ALBERTA_NOTE} The hours follow a typical solar day.`,
  },
  kenya: {
    gwh: Object.fromEntries(
      Object.entries({
        "2025-07": 63.7, "2025-08": 48.8, "2025-09": 38.2, "2025-10": 41.9, "2025-11": 37.3, "2025-12": 15.3,
        "2026-01": 23.9, "2026-02": 9.1, "2026-03": 11.6, "2026-04": 28.7, "2026-05": 36.8, "2026-06": 48.6,
      }).map(([month, total]) => [month, total * KENYA_GEOTHERMAL]),
    ),
    // "Especially between midnight and 5 am": 21:00 to 02:00 UTC.
    shape: (annualTWh) => overnightProfile(23.5, 2.5, annualTWh),
    note:
      "EPRA, Energy and Petroleum Statistics Report for the year to June 2026: geothermal steam vented when demand is low, " +
      "mostly between midnight and 5 am.",
  },
  "ontario-hydro": {
    gwh: {
      "2025-04": 131, "2025-05": 398, "2025-06": 84, "2025-07": 33, "2025-08": 12, "2025-09": 20,
      "2025-Q4": 20, "2026-Q1": 0,
    },
    note:
      "Ontario Power Generation, rate case EB-2025-0297 and quarterly reports: water spilled at its regulated hydro stations " +
      "because Ontario had more baseload supply than demand.",
  },
  "south-korea-solar": {
    // The first half of 2025 had 64.06 of the year's 65 GWh.
    gwh: { "2025-H2": 1, "2026-H1": 77.664 },
    shape: (annualTWh) => solarProfile(3.5, annualTWh),
    note:
      `${KOREA_NOTE} solar output that the operator cut on the mainland, 65 GWh in 2025 and 77.7 in the first half of 2026. ` +
      "The hours follow a typical solar day.",
  },
  "south-korea-wind": {
    // No newer count was found. The second half is held at the whole of 2024.
    gwh: { "2024-H2": 0.157, "2025-H1": 8.249 },
    note: `${KOREA_NOTE} wind output that the operator cut on the mainland, 0.2 GWh in 2024 and 8.2 in the first half of 2025.`,
  },
  jeju: {
    gwh: { "2025-Q4": 0, "2026-Q1": 0, "2026-Q2": 0, "2026-Q3": 0 },
    note:
      "Korea Power Exchange (KPX), open list of output cuts on Jeju to 30 September 2026: none since June 2024. " +
      "What owners turn down by themselves in the island's real-time market is not in it.",
  },
  "pakistan-wind": {
    gwh: { "2024-Q3": 184, "2024-Q4": 89, "2025-Q1": 84, "2025-Q2": 162 },
    note:
      "NEPRA, Performance Evaluation Report of power plants for the year to June 2025, p. 9: wind output that the grid could not " +
      "take, 519 GWh.",
  },
};

/** How many months "Q4" and "H2" cover. */
const MONTHS_IN = { Q: 3, H: 6 } as const;

/** The start of a period's first day and the end of its last, in UTC. */
function span(period: string): { firstMs: number; endMs: number } {
  const year = Number(period.slice(0, 4));
  const [, letter, number] = /-([QH]?)(\d+)$/.exec(period)!;
  const months = MONTHS_IN[letter as keyof typeof MONTHS_IN] ?? 1;
  const first = months * (Number(number) - 1);
  return { firstMs: Date.UTC(year, first, 1), endMs: Date.UTC(year, first + months, 1) };
}

/** The latest period with a volume for the time of year that a day is in. */
function latestPeriod(gwh: Volumes, dayMs: number): string {
  const month = new Date(dayMs).getUTCMonth() + 1;
  const partsOfYear = [String(month).padStart(2, "0"), `Q${Math.ceil(month / 3)}`, `H${Math.ceil(month / 6)}`];
  const period = Object.keys(gwh).filter((p) => partsOfYear.includes(p.slice(5))).sort().at(-1);
  if (!period) throw new Error(`no published volume for month ${month}`);
  return period;
}

/** An even share of a period's volume for one of its days. */
function dailyGWh(gwh: Volumes, period: string): number {
  const { firstMs, endMs } = span(period);
  return (gwh[period] * DAY_MS) / (endMs - firstMs);
}

/** A whole year at the latest volumes, summed over a year of 365 days. */
function yearGWh(gwh: Volumes): number {
  return Array.from({ length: 365 }, (_, day) => Date.UTC(2025, 0, 1 + day))
    .reduce((sum, dayMs) => sum + dailyGWh(gwh, latestPeriod(gwh, dayMs)), 0);
}

export function buildPublishedRegion(id: string, { gwh, shape = hydroProfile, note }: PublishedWaste, now: Date): RegionData {
  const today = Math.floor(now.getTime() / DAY_MS) * DAY_MS;
  const periods = Array.from({ length: WINDOW_DAYS }, (_, i) => latestPeriod(gwh, today - (WINDOW_DAYS - i) * DAY_MS));
  const totalGWh = periods.reduce((sum, p) => sum + dailyGWh(gwh, p), 0);
  const profile = shape((totalGWh / 1000) * (365 / WINDOW_DAYS));
  const lastUpdated = new Date(Math.max(...periods.map((p) => span(p).endMs)) - DAY_MS).toISOString();
  return {
    regionId: id,
    profile,
    latestProfile: null,
    totalTWh: totalGWh / 1000,
    annualWasteTWh: yearGWh(gwh) / 1000,
    peakGW: Math.max(...profile),
    lastUpdated,
    lastSuccessAt: lastUpdated,
    sourceNote: `${note} An estimate for the last 30 days, at the rate of ${[...new Set(periods)].join(" and ")}.`,
  };
}

export function buildPublishedVolumes(now = new Date()): Record<string, RegionData> {
  return Object.fromEntries(Object.entries(PUBLISHED).map(([id, waste]) => [id, buildPublishedRegion(id, waste, now)]));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback("published-volumes", async () => buildPublishedVolumes(), { regionTier: "estimated" })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("published-volumes loader failed", err);
      process.exit(1);
    });
}
