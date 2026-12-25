/**
 * Renewable output that Cyprus turned down, day by day, from the monthly reports
 * of its distribution system operator (EAC).
 *
 * A report has a block for every day with a cut: the hours of the cut, and the
 * energy that the plants lost (the output expected of them less what the meters
 * showed, in 15-minute steps). It comes out in the first two weeks of the next
 * month.
 *
 * It covers the plants on the distribution grid, mostly solar. Cuts at plants on
 * the transmission grid are not in it.
 *
 * Replaces ENTSO-E's solar output scaled to an assumed 0.15 TWh a year. The
 * reports have 0.34 TWh for January to November 2026.
 */

import { pathToFileURL } from "node:url";
import { fetchBytes, fetchText } from "../lib/fetch.js";
import { pdfToText } from "../lib/pdf-text.js";
import { zeroFilledPoints } from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import type { RegionData } from "../lib/types.js";
import { measuredWasteRegion } from "../lib/waste-status.js";
import { addDays, zonedDay, zonedDayStartMs } from "../lib/zoned-days.js";

const LIST_URL =
  "https://www.eac.com.cy/EL/RegulatedActivities/Distribution/DistributionSystemOperation/Pages/res-e_curtailments.aspx";
const CYPRUS = "Asia/Nicosia";
const WINDOW_DAYS = 30;
const QUARTER_MS = 15 * 60_000;
/** The last day of a month is up to 45 days old before the next month is out. */
const STALE_AFTER_DAYS = 50;

export interface CutDay {
  /** YYYY-MM-DD in Cyprus. */
  day: string;
  mwh: number;
  /** Minutes after midnight, local time. */
  from: number;
  to: number;
}

export interface Report {
  url: string;
  /** YYYY-MM. */
  month: string;
}

/**
 * The monthly reports, newest first. One whose month is not over is left out,
 * because the days that it does not have yet would read as days without a cut.
 * So are the yearly ones, which repeat the months of earlier years. A file that
 * was uploaded again can have a suffix after the year.
 */
export function reportsOn(html: string, today: string): Report[] {
  return [...html.matchAll(/href="([^"]+\.pdf)"/gi)]
    .flatMap(([, href]) => {
      const name = decodeURI(href).split("/").at(-1)!;
      const period = /ΠΕΡ\S*ΚΟΠΕΣ[_\s-]+(\d{2})[_\s-]+(\d{4})(?!\d)/.exec(name);
      if (period) return [{ url: new URL(href, LIST_URL).href, month: `${period[2]}-${period[1]}` }];
      if (/ΠΕΡ\S*ΚΟΠΕΣ(?![_\s-]+\d{4}(?!\d))/.test(name)) console.warn(`EAC Cyprus: no month in the name of the report ${name}`);
      return [];
    })
    .filter(({ month }) => month < today.slice(0, 7))
    .sort((a, b) => b.month.localeCompare(a.month));
}

/**
 * The days in a report's text. The labels wrap around their values, so the lost
 * energy is told from the block's other amounts by the percentage: it is that
 * share of the largest, the output expected on the day. The hours are the ones in
 * the title of the block's chart, "(ώρα περικοπής: 08:45 - 13:45)".
 */
export function parseCutDays(text: string): CutDay[] {
  const [head, ...blocks] = text.split(/Ημερομηνία\s+Περικοπής|Date\s+of\s+Curtailment/);
  const unreadable = (part: string) => new Error(`EAC Cyprus: unreadable report: ${part.replace(/\s+/g, " ").slice(0, 1200)}`);
  if (blocks.length === 0) throw unreadable(head);
  return blocks.map((block) => {
    const date = /^\s*:?\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(block);
    const amounts = [...block.matchAll(/([\d.]+)\s*MWh/g)].map(([, mwh]) => Number(mwh));
    const percent = Number(/([\d.]+)\s*%/.exec(block)?.[1]);
    const mwh = amounts.find((cut) => Math.abs((100 * cut) / Math.max(...amounts) - percent) < 0.5);
    const hours = /(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/.exec(block)?.slice(1).map(Number);
    if (!date || mwh === undefined || !hours) throw unreadable(block);
    return {
      day: `${date[3]}-${date[2].padStart(2, "0")}-${date[1].padStart(2, "0")}`,
      mwh,
      from: hours[0] * 60 + hours[1],
      to: hours[2] * 60 + hours[3],
    };
  });
}

/**
 * The 30 days up to `last`, the last day that the newest report covers. A day
 * without a block had no cut. A day can have two, one for each cut; the same start
 * twice is the same cut.
 */
export function buildCyprusRegion(cutDays: CutDay[], last: string, now: Date): RegionData {
  const first = addDays(last, 1 - WINDOW_DAYS);
  const byStart = new Map(cutDays.map((d) => [`${d.day} ${d.from}`, d]));
  const window = [...byStart.values()].filter(({ day }) => day >= first && day <= last);
  const daysWithCut = new Set(window.map(({ day }) => day)).size;

  const mwByStart = new Map<number, number>();
  for (const { day, mwh, from, to } of window) {
    const start = Math.floor(from / 15);
    const end = Math.ceil(to / 15);
    // Counted back from the next midnight, which is right on the days the clocks change too: they change at 3 am.
    const nextMidnight = zonedDayStartMs(addDays(day, 1), CYPRUS);
    for (let quarter = start; quarter < end; quarter++) {
      const at = nextMidnight - (96 - quarter) * QUARTER_MS;
      mwByStart.set(at, (mwByStart.get(at) ?? 0) + (mwh * 4) / (end - start));
    }
  }
  return measuredWasteRegion(
    "cyprus",
    zeroFilledPoints(mwByStart, zonedDayStartMs(first, CYPRUS), zonedDayStartMs(addDays(last, 1), CYPRUS), 0.25),
    `EAC, the distribution system operator: energy cut each day from ${first} to ${last}, ${daysWithCut} ${daysWithCut === 1 ? "day" : "days"} with a cut. ` +
      "Each day's energy is spread evenly from the start to the end of its cut. " +
      "It covers the plants on the distribution grid, mostly solar.",
    { now, staleAfterDays: STALE_AFTER_DAYS },
  );
}

/** The newest report holds the 30 days, except in February, which needs January's too. */
export async function loadCyprus(now = new Date()): Promise<RegionData> {
  const reports = reportsOn(await fetchText(LIST_URL), zonedDay(now.getTime(), CYPRUS));
  if (reports.length === 0) throw new Error("EAC Cyprus: no monthly report on the page");
  const [year, month] = reports[0].month.split("-").map(Number);
  const last = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  const months = new Set([last, addDays(last, 1 - WINDOW_DAYS)].map((day) => day.slice(0, 7)));
  const needed = [...months].map((wanted) => {
    const report = reports.find((r) => r.month === wanted);
    if (!report) throw new Error(`EAC Cyprus: the 30 days to ${last} need the report of ${wanted}, which is not on the page`);
    return report;
  });
  const cutDays = await Promise.all(needed.map(async ({ url }) => parseCutDays(await pdfToText(await fetchBytes(url)))));
  return buildCyprusRegion(cutDays.flat(), last, now);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Not "cyprus": the live site's copy of that name is the old estimate, and a failed fetch would bring it back.
  withFallback("cyprus-curtailment", () => loadCyprus(), { regionTier: "live" })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("cyprus-curtailment loader failed", err);
      process.exit(1);
    });
}
