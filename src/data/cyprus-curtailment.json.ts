/**
 * Renewable output that Cyprus turned down, day by day, from the monthly reports
 * of its distribution system operator (EAC).
 *
 * A report has a block for every day with a cut. It gives the hours of the cut and
 * the energy that the metered plants lost: the output expected of them less what
 * the meters showed, in 15-minute steps. On most days the operator also switches
 * off rooftop systems by remote control, area by area. For those the block has
 * hours of their own, and the operator's estimate of their energy. The report comes
 * out in the first two weeks of the next month.
 *
 * It covers the distribution grid, mostly solar. Cuts at the wind farms on the
 * transmission grid are not in it (cyprus-wind, in statics.json.ts).
 *
 * Replaces ENTSO-E's solar output scaled to an assumed 0.15 TWh a year. The
 * reports have 0.34 TWh for January to November 2026.
 */

import { pathToFileURL } from "node:url";
import { fetchBytes, fetchText } from "../lib/fetch.js";
import { pdfToText } from "../lib/pdf-text.js";
import { zeroFilledPoints } from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import { sunStrength } from "../lib/solar-mask.js";
import type { RegionData } from "../lib/types.js";
import { measuredWasteRegion } from "../lib/waste-status.js";
import { addDays, zonedDay, zonedDayStartMs } from "../lib/zoned-days.js";

const LIST_URL =
  "https://www.eac.com.cy/EL/RegulatedActivities/Distribution/DistributionSystemOperation/Pages/res-e_curtailments.aspx";
const CYPRUS = "Asia/Nicosia";
const NICOSIA = { lat: 35.2, lon: 33.4 };
const WINDOW_DAYS = 30;
const QUARTER_MS = 15 * 60_000;
const DAY_MINUTES = 24 * 60;
/** The last day of a month is up to 45 days old before the next month is out. */
const STALE_AFTER_DAYS = 50;

/** Energy lost between two times of a day. */
export interface Cut {
  mwh: number;
  /** Minutes after midnight, local time. */
  from: number;
  to: number;
}

export interface CutDay {
  /** YYYY-MM-DD in Cyprus. */
  day: string;
  /** What the metered plants lost. */
  plants: Cut;
  /** What the operator estimates for the rooftop systems that it switched off. */
  rooftops?: Cut;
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

/** "μέσω ΣΤΗΦΟΡ (RIPPLE): 355.5MWh" and "μέσω IoT: 373MWh", the two ways to switch off rooftop systems. */
const ROOFTOP_AMOUNT = /(?:RIPPLE\)?|IoT):\s*([\d.]+)\s*MWh/g;

/** The time after a label, in minutes. */
function timeAfter(label: RegExp, block: string): number | undefined {
  const time = new RegExp(`${label.source}\\s*:\\s*(\\d{1,2}):(\\d{2})`).exec(block);
  return time ? Number(time[1]) * 60 + Number(time[2]) : undefined;
}

/**
 * The days in a report's text. The labels wrap around their values, except those
 * of the rooftop systems. Without these a block has two amounts, the output
 * expected on the day and the energy lost, and the percentage tells which is which.
 * The hours of the plants' cut are the ones in the title of the block's chart,
 * "(ώρα περικοπής: 08:45 - 13:45)".
 */
export function parseCutDays(text: string): CutDay[] {
  const [head, ...blocks] = text.split(/Ημερομηνία\s+Περικοπής|Date\s+of\s+Curtailment/);
  const unreadable = (part: string) => new Error(`EAC Cyprus: unreadable report: ${part.replace(/\s+/g, " ").slice(0, 1200)}`);
  if (blocks.length === 0) throw unreadable(head);
  return blocks.map((block) => {
    const date = /^\s*:?\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(block);
    const rooftopMwh = [...block.matchAll(ROOFTOP_AMOUNT)].reduce((sum, [, mwh]) => sum + Number(mwh), 0);
    const amounts = [...block.replace(ROOFTOP_AMOUNT, " ").matchAll(/([\d.]+)\s*MWh/g)].map(([, mwh]) => Number(mwh));
    const percent = Number(/([\d.]+)\s*%/.exec(block)?.[1]);
    const mwh = amounts.find((cut) => Math.abs((100 * cut) / Math.max(...amounts) - percent) < 0.5);
    const hours = /(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/.exec(block)?.slice(1).map(Number);
    // A third amount is one that this file does not know, such as a new way to switch off rooftop systems.
    if (!date || mwh === undefined || amounts.length !== 2 || !hours) throw unreadable(block);
    return {
      day: `${date[3]}-${date[2].padStart(2, "0")}-${date[1].padStart(2, "0")}`,
      plants: { mwh, from: hours[0] * 60 + hours[1], to: hours[2] * 60 + hours[3] },
      ...(rooftopMwh > 0 && {
        rooftops: {
          mwh: rooftopMwh,
          from: timeAfter(/(?:Έναρξης\s+Αποκοπής|Start\s+of\s+cut-off)/, block) ?? 0,
          to: timeAfter(/(?:Λήξης\s+Αποκοπής|End\s+of\s+cut-off)/, block) ?? DAY_MINUTES,
        },
      }),
    };
  });
}

/**
 * Adds a cut to the series, in MW by the start of each quarter of an hour. The
 * energy follows the height of the sun between the start and the end of the cut:
 * rooftop systems are often switched off from before sunrise until after sunset. An
 * end that is not after the start, such as 00:00, is on the next day: the cut then
 * lasts until midnight.
 */
function addCut(mwByStart: Map<number, number>, day: string, { mwh, from, to }: Cut): void {
  // Counted back from the next midnight, which is right on the days the clocks change too: they change at 3 am.
  const nextMidnight = zonedDayStartMs(addDays(day, 1), CYPRUS);
  const end = to > from ? to : DAY_MINUTES;
  const quarters: { at: number; sun: number }[] = [];
  for (let minute = Math.floor(from / 15) * 15; minute < end; minute += 15) {
    const at = nextMidnight - (DAY_MINUTES - minute) * 60_000;
    quarters.push({ at, sun: sunStrength(new Date(at + QUARTER_MS / 2), NICOSIA) });
  }
  const sunOfAll = quarters.reduce((sum, { sun }) => sum + sun, 0);
  for (const { at, sun } of quarters) {
    const share = sunOfAll > 0 ? sun / sunOfAll : 1 / quarters.length;
    mwByStart.set(at, (mwByStart.get(at) ?? 0) + mwh * 4 * share);
  }
}

/**
 * One cut for each day and start: a day can have two, and a block can be printed
 * twice. Two that start together and differ could be a correction or two cuts, which
 * the report does not say, so they are refused.
 */
function distinct(cuts: { day: string; cut: Cut }[]): { day: string; cut: Cut }[] {
  const byStart = new Map<string, { day: string; cut: Cut }>();
  for (const { day, cut } of cuts) {
    const start = `${day} ${cut.from}`;
    const printed = byStart.get(start)?.cut;
    if (printed && (printed.to !== cut.to || printed.mwh !== cut.mwh)) {
      throw new Error(`EAC Cyprus: two different cuts with the same start on ${day}: ${printed.mwh} and ${cut.mwh} MWh`);
    }
    byStart.set(start, { day, cut });
  }
  return [...byStart.values()];
}

const gwh = (cuts: { cut: Cut }[]) => (cuts.reduce((sum, { cut }) => sum + cut.mwh, 0) / 1000).toFixed(1);

/**
 * The 30 days up to `last`, the last day that the newest report covers. A day
 * without a block had no cut.
 */
export function buildCyprusRegion(cutDays: CutDay[], last: string, now: Date): RegionData {
  const first = addDays(last, 1 - WINDOW_DAYS);
  const window = cutDays.filter(({ day }) => day >= first && day <= last);
  const daysWithCut = new Set(window.map(({ day }) => day)).size;
  const plants = distinct(window.map(({ day, plants: cut }) => ({ day, cut })));
  const rooftops = distinct(window.flatMap(({ day, rooftops: cut }) => (cut ? [{ day, cut }] : [])));

  const mwByStart = new Map<number, number>();
  for (const { day, cut } of [...plants, ...rooftops]) addCut(mwByStart, day, cut);
  return measuredWasteRegion(
    "cyprus",
    zeroFilledPoints(mwByStart, zonedDayStartMs(first, CYPRUS), zonedDayStartMs(addDays(last, 1), CYPRUS), 0.25),
    `EAC, the distribution system operator: energy cut each day from ${first} to ${last}, ${daysWithCut} ${daysWithCut === 1 ? "day" : "days"} with a cut. ` +
      `The plants that it meters, mostly solar parks, lost ${gwh(plants)} GWh. ` +
      (rooftops.length > 0 ? `The rooftop systems that it switched off by remote control lost ${gwh(rooftops)} GWh, by its estimate. ` : "") +
      "Between the start and the end of a cut the energy follows the height of the sun.",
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
  // Not "cyprus" or "cyprus-curtailment": the live site's copies of those names leave out the rooftop systems,
  // and a failed fetch would bring them back.
  withFallback("cyprus-with-rooftops", () => loadCyprus(), { regionTier: "live" })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("cyprus-curtailment loader failed", err);
      process.exit(1);
    });
}
