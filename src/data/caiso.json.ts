import { fetchText } from "../lib/fetch.js";
import { mapWithConcurrency } from "../lib/concurrency.js";
import { relayFreshness } from "../lib/freshness.js";
import { notOlderThan, readLastGood } from "../lib/last-good.js";
import { timeOfDayAverageGW, totalTWh30d, peakGW, latestCompleteUtcDayProfileGW } from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import { fetchEiaOutput, measuredWithOutput } from "../lib/eia-iso.js";
import type { RegionData, CurtailmentPoint } from "../lib/types.js";
import { pathToFileURL } from "url";

// Not "caiso": the live site's copy of that name can be output × an assumed rate, and a failed fetch would bring it back.
const CACHE_NAME = "caiso-daily-reports";
const DAILY_REPORT_BASE = "https://www.caiso.com/documents/daily-renewable-report";
/** A day's report appears the morning after, so the newest hour is at most two days old. */
const STALE_AFTER_DAYS = 4;

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** Curtailment categories in the report: economic, self-schedule, operator instruction; local and system. */
const CURTAILMENT_CATEGORIES = ["econ_local", "econ_system", "ss_local", "ss_system", "oi_local", "oi_system"] as const;

/** A calendar day in California (the report's operating day). */
export interface CaisoDay { year: number; month: number; day: number }

/** `https://www.caiso.com/documents/daily-renewable-report-nov-19-2026.html` for 2026-11-19. */
export function caisoDailyReportUrl({ year, month, day }: CaisoDay): string {
  return `${DAILY_REPORT_BASE}-${MONTHS[month - 1]}-${String(day).padStart(2, "0")}-${year}.html`;
}

/** UTC offset of America/Los_Angeles, in hours, at a given instant (-8 or -7). */
function pacificOffsetHours(at: Date): number {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", timeZoneName: "shortOffset" })
    .formatToParts(at)
    .find((p) => p.type === "timeZoneName")?.value ?? "GMT-8";
  const m = name.match(/GMT([+-]\d+)/);
  return m ? Number(m[1]) : -8;
}

/**
 * The UTC instant of a California day's local midnight. 08:00Z is local 00:00
 * PST or 01:00 PDT, before either DST switch (02:00 local), so its offset is
 * midnight's offset.
 */
function pacificMidnightUtcMs({ year, month, day }: CaisoDay): number {
  const offset = pacificOffsetHours(new Date(Date.UTC(year, month - 1, day, 8)));
  return Date.UTC(year, month - 1, day) - offset * 3_600_000;
}

function inlineArrays(html: string): Map<string, string[]> {
  // The report declares every chart series inline, as one comma-separated
  // `var a = [...],\n b = [...]` statement, so match `name = [ ... ]` anywhere.
  const out = new Map<string, string[]>();
  for (const m of html.matchAll(/\b(curt_hr_tot_(?:solar|wind)_[a-z_]+_mwh)\s*=\s*\[([^\]]*)\]/g)) {
    out.set(m[1], m[2].split(",").map((v) => v.trim().replace(/^["']|["']$/g, "")));
  }
  return out;
}

/**
 * One operating day's hourly curtailment by fuel, from CAISO's Daily Renewable
 * Report HTML. CAISO has published 5-minute and hourly curtailment only there
 * since mid-2025 (its last Production and Curtailments workbook, for
 * June–December 2025, says so), and OASIS `SLD_REN_CURTAIL` answers
 * "Invalid Parameters" (probed 2026-11-21). The hourly MWh per fuel is the sum
 * of the six `curt_hr_tot_<fuel>_<category>_mwh` series; index 0 is the hour
 * starting at local midnight. "NA" reads as 0. Throws when a series is missing.
 */
export function parseCaisoDailyRenewableReport(
  html: string,
  date: CaisoDay,
): { solar: CurtailmentPoint[]; wind: CurtailmentPoint[] } {
  const arrays = inlineArrays(html);
  const sumFuel = (fuel: "solar" | "wind"): number[] => {
    const series = CURTAILMENT_CATEGORIES.map((cat) => {
      const name = `curt_hr_tot_${fuel}_${cat}_mwh`;
      const values = arrays.get(name);
      if (!values) throw new Error(`CAISO daily report ${caisoDailyReportUrl(date)} has no ${name}`);
      return values;
    });
    const hours = series[0].length;
    if (series.some((v) => v.length !== hours)) {
      throw new Error(`CAISO daily report ${caisoDailyReportUrl(date)}: ${fuel} series differ in length`);
    }
    if (hours < 23 || hours > 25) throw new Error(`CAISO daily report ${caisoDailyReportUrl(date)}: ${hours} hourly values`);
    return Array.from({ length: hours }, (_, h) =>
      series.reduce((sum, values) => {
        const v = Number(values[h]);
        return sum + (Number.isFinite(v) && v > 0 ? v : 0);
      }, 0),
    );
  };
  // Elapsed hours from local midnight, so a 23- or 25-hour DST day maps one to one.
  const midnight = pacificMidnightUtcMs(date);
  const toPoints = (mwh: number[]): CurtailmentPoint[] =>
    // An hour's MWh is its average MW.
    mwh.map((mw, hour) => ({ utcTimestamp: new Date(midnight + hour * 3_600_000).toISOString(), mw }));
  return { solar: toPoints(sumFuel("solar")), wind: toPoints(sumFuel("wind")) };
}

function pacificToday(now: Date): CaisoDay {
  const local = new Date(now.getTime() + pacificOffsetHours(now) * 3_600_000);
  return { year: local.getUTCFullYear(), month: local.getUTCMonth() + 1, day: local.getUTCDate() };
}

function daysBefore(d: CaisoDay, n: number): CaisoDay {
  const t = new Date(Date.UTC(d.year, d.month - 1, d.day - n));
  return { year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate() };
}

/** Fewer report days than this and the last measured snapshot is served. */
const MIN_REPORT_DAYS = 20;

export function buildCaisoMeasuredRegions(
  days: { date: CaisoDay; solar: CurtailmentPoint[]; wind: CurtailmentPoint[] }[],
  now = new Date(),
): { wind: RegionData; solar: RegionData } {
  const solarPoints = days.flatMap((d) => d.solar).sort((a, b) => a.utcTimestamp.localeCompare(b.utcTimestamp));
  const windPoints = days.flatMap((d) => d.wind).sort((a, b) => a.utcTimestamp.localeCompare(b.utcTimestamp));
  const solarMwh = solarPoints.reduce((s, p) => s + p.mw, 0);
  const windMwh = windPoints.reduce((s, p) => s + p.mw, 0);
  const denom = solarMwh + windMwh;
  const split = denom > 0
    ? `solar ${((solarMwh / denom) * 100).toFixed(0)}% / wind ${((windMwh / denom) * 100).toFixed(0)}%`
    : "no curtailment";
  const ymd = (d: CaisoDay) => `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`;
  const sorted = [...days].sort((a, b) => ymd(a.date).localeCompare(ymd(b.date)));
  const note =
    `CAISO Daily Renewable Report hourly curtailment, measured (economic, self-schedule and operator-instruction; local and system), ` +
    `${days.length} days ${ymd(sorted[0].date)} to ${ymd(sorted.at(-1)!.date)}` +
    (days.length < 30 ? ` (30-day total scaled up from ${days.length} days)` : "") +
    `; observed split ${split}`;
  const build = (regionId: string, points: CurtailmentPoint[]): RegionData => {
    const last = points.at(-1)?.utcTimestamp ?? new Date().toISOString();
    return {
      regionId,
      profile: timeOfDayAverageGW(points),
      latestProfile: latestCompleteUtcDayProfileGW(points),
      // A day CAISO skipped is missing, not zero: scale the days held to 30.
      totalTWh: totalTWh30d(points) * (30 / days.length),
      peakGW: peakGW(points),
      lastUpdated: last,
      lastSuccessAt: last,
      sourceStatus: relayFreshness(last, now, STALE_AFTER_DAYS),
      sourceNote: note,
    };
  };
  return { solar: build("caiso-solar", solarPoints), wind: build("caiso-wind", windPoints) };
}

/**
 * The 30 most recent operating days with a published report, looking back up
 * to 33 days from yesterday (the report for a day appears the morning after;
 * a day CAISO skipped is left out, not zero-filled).
 */
export async function fetchCaisoDailyReports(
  now = new Date(),
  lastGood = readLastGood(CACHE_NAME),
): Promise<{ wind: RegionData; solar: RegionData }> {
  const today = pacificToday(now);
  const candidates = Array.from({ length: 33 }, (_, i) => daysBefore(today, i + 1));
  // caiso.com often refuses the first connections of eight, so each request gets
  // a second try, but not after a timeout: an unreachable site then costs about
  // five timeouts, well inside withFallback's deadline.
  const results = await mapWithConcurrency(candidates, 8, async (date) => {
    try {
      const html = await fetchText(caisoDailyReportUrl(date), { retries: 1, retryTimeouts: false });
      return { date, ...parseCaisoDailyRenewableReport(html, date) };
    } catch (err) {
      console.warn(`CAISO daily report ${caisoDailyReportUrl(date)} skipped: ${(err as Error).message}`);
      return null;
    }
  });
  const days = results.filter((r): r is NonNullable<typeof r> => r !== null).slice(0, 30);
  if (days.length < MIN_REPORT_DAYS) {
    throw new Error(`CAISO Daily Renewable Report: only ${days.length} of the last 33 days parsed (need ${MIN_REPORT_DAYS})`);
  }
  const { wind, solar } = buildCaisoMeasuredRegions(days, now);
  return { wind: notOlderThan(lastGood.wind, wind), solar: notOlderThan(lastGood.solar, solar) };
}

/**
 * Measured curtailment from the daily reports, with the output of EIA-930
 * respondent CISO beside it. The EIA's window runs to the latest hour, the
 * reports' to the end of the day before yesterday or so.
 */
const run = () => measuredWithOutput("CAISO", fetchCaisoDailyReports(), fetchEiaOutput("CISO", true));

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback<{ wind: RegionData; solar: RegionData }>(CACHE_NAME, run, {
    regionTier: "live" as const,
    tagLive: (r) => r,
    tagCached: (c) => c,
  })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("caiso loader failed", err);
      process.exit(1);
    });
}